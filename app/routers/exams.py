import random

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, lazyload

from app.api import Id, Page, Paging, paginate
from app.access import owned_course, owned_exam
from app import audit
from app.database import get_db
from app.listing import ExamTotals, count_by, exam_totals
from app.models import Assignment, Attempt, Exam, ExamQuestion, Question, User
from app.routers.questions import DIFFICULTY_LABELS, KIND_LABELS, to_out
from app.schemas import ExamDetail, ExamIn, ExamItemOut, ExamSummary, PickRequest, PickResult
from app.security import require_role

router = APIRouter(tags=["Đề thi"])
teacher_only = require_role("teacher")


def assignment_count(db: Session, exam_id: Id) -> int:
    return db.scalar(select(func.count()).select_from(Assignment).where(Assignment.exam_id == exam_id)) or 0


def is_locked(db: Session, exam_id: Id) -> bool:
    """Đề đã có sinh viên làm thì không sửa câu hỏi hay điểm nữa, để điểm cũ không bị thay đổi."""
    started = db.scalar(
        select(func.count()).select_from(Attempt).join(Assignment).where(Assignment.exam_id == exam_id)
    )
    return bool(started)


def summaries(db: Session, exams: list[Exam]) -> list[ExamSummary]:
    ids = {exam.id for exam in exams}
    totals = exam_totals(db, ids)
    used = count_by(db, Assignment.exam_id, Assignment.exam_id.in_(ids)) if ids else {}
    result = []
    for exam in exams:
        figures = totals.get(exam.id, ExamTotals())
        result.append(
            ExamSummary(
                id=exam.id,
                course_id=exam.course_id,
                course_name=exam.course.name,
                title=exam.title,
                description=exam.description,
                question_count=figures.questions,
                essay_count=figures.essays,
                total_points=figures.points,
                assignment_count=used.get(exam.id, 0),
                updated_at=exam.updated_at,
            )
        )
    return result


def summary(db: Session, exam: Exam) -> ExamSummary:
    return summaries(db, [exam])[0]


def detail(db: Session, exam: Exam) -> ExamDetail:
    return ExamDetail(
        **summary(db, exam).model_dump(),
        items=[ExamItemOut(question=to_out(item.question), points=item.points) for item in exam.items],
        locked=is_locked(db, exam.id),
    )


def set_items(db: Session, exam: Exam, data: ExamIn, user: User) -> None:
    ids = [item.question_id for item in data.items]
    if len(set(ids)) != len(ids):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Một câu hỏi bị chọn hai lần trong đề.")
    found = db.scalars(select(Question).where(Question.id.in_(ids))).all()
    valid = {q.id for q in found if q.teacher_id == user.id and q.course_id == exam.course_id and not q.archived}
    if valid != set(ids):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "Có câu hỏi không thuộc ngân hàng của học phần này."
        )
    exam.title = data.title
    exam.description = data.description
    exam.items.clear()
    db.flush()
    exam.items.extend(
        ExamQuestion(question_id=item.question_id, position=index, points=item.points)
        for index, item in enumerate(data.items)
    )


@router.get("/exams", response_model=Page[ExamSummary])
def list_exams(
    course_id: Id | None = None,
    paging: Paging = Depends(),
    user: User = Depends(teacher_only),
    db: Session = Depends(get_db),
):
    query = select(Exam).where(Exam.teacher_id == user.id)
    if course_id is not None:
        query = query.where(Exam.course_id == course_id)
    query = query.options(joinedload(Exam.course), lazyload(Exam.items))
    exams, total = paginate(db, query.order_by(Exam.updated_at.desc(), Exam.id.desc()), paging)
    return {"items": summaries(db, exams), "total": total}


@router.post("/courses/{course_id}/exams", response_model=ExamDetail, status_code=status.HTTP_201_CREATED)
def create_exam(course_id: Id, data: ExamIn, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    owned_course(course_id, user, db)
    exam = Exam(course_id=course_id, teacher_id=user.id, title="", description="")
    db.add(exam)
    db.flush()
    set_items(db, exam, data, user)
    db.commit()
    db.refresh(exam)
    return detail(db, exam)


@router.get("/exams/{exam_id}", response_model=ExamDetail)
def get_exam(exam_id: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    return detail(db, owned_exam(exam_id, user, db))


@router.put("/exams/{exam_id}", response_model=ExamDetail)
def update_exam(exam_id: Id, data: ExamIn, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    # Khoá dòng đề: không cho sinh viên đầu tiên bắt đầu làm đúng lúc danh sách câu đang đổi.
    db.execute(select(Exam.id).where(Exam.id == exam_id).with_for_update())
    exam = owned_exam(exam_id, user, db)
    if is_locked(db, exam.id):
        current = [(item.question_id, item.points) for item in exam.items]
        wanted = [(item.question_id, item.points) for item in data.items]
        if current != wanted:
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                "Đề đã có sinh viên làm nên không đổi câu hỏi hay điểm được. Hãy nhân bản đề để sửa.",
            )
        exam.title = data.title
        exam.description = data.description
    else:
        set_items(db, exam, data, user)
    db.commit()
    db.refresh(exam)
    return detail(db, exam)


@router.post("/exams/{exam_id}/copy", response_model=ExamDetail, status_code=status.HTTP_201_CREATED)
def copy_exam(exam_id: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    source = owned_exam(exam_id, user, db)
    exam = Exam(
        course_id=source.course_id,
        teacher_id=user.id,
        title=f"{source.title} (bản sao)"[:200],
        description=source.description,
    )
    exam.items = [
        ExamQuestion(question_id=item.question_id, position=position, points=item.points)
        for position, item in enumerate(item for item in source.items if not item.question.archived)
    ]
    if not exam.items:
        raise HTTPException(status.HTTP_409_CONFLICT, "Mọi câu trong đề đã được cất vào lưu trữ nên không nhân bản được.")
    db.add(exam)
    db.commit()
    db.refresh(exam)
    return detail(db, exam)


@router.delete("/exams/{exam_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_exam(exam_id: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    exam = owned_exam(exam_id, user, db)
    if assignment_count(db, exam.id):
        raise HTTPException(status.HTTP_409_CONFLICT, "Đề đã được giao cho lớp. Xoá các bài giao trước khi xoá đề.")
    audit.record(db, user, "exam_deleted", "exam", exam.id, title=exam.title)
    db.delete(exam)
    db.commit()


@router.post("/courses/{course_id}/exams/pick", response_model=PickResult)
def pick_questions(
    course_id: Id, data: PickRequest, user: User = Depends(teacher_only), db: Session = Depends(get_db)
):
    """Bốc ngẫu nhiên câu hỏi theo ma trận (chương, độ khó, loại câu). Giảng viên xem lại rồi mới lưu đề."""
    owned_course(course_id, user, db)
    taken: set[int] = set(data.exclude)
    picked: list[int] = []
    shortages: list[str] = []
    for rule in data.rules:
        conditions = [Question.course_id == course_id, Question.archived.is_(False)]
        if not data.with_practice:
            conditions.append(Question.practice.is_(False))
        if rule.chapter:
            conditions.append(Question.chapter == rule.chapter)
        if rule.difficulty:
            conditions.append(Question.difficulty == rule.difficulty)
        if rule.kind:
            conditions.append(Question.kind == rule.kind)
        pool = [qid for qid in db.scalars(select(Question.id).where(*conditions)).all() if qid not in taken]
        chosen = random.sample(pool, min(rule.count, len(pool)))
        if len(chosen) < rule.count:
            label = ", ".join(
                part
                for part in (
                    rule.chapter or "mọi chương",
                    DIFFICULTY_LABELS[rule.difficulty].lower() if rule.difficulty else "",
                    KIND_LABELS[rule.kind].lower() if rule.kind else "",
                )
                if part
            )
            shortages.append(f"{label}: cần {rule.count}, ngân hàng chỉ còn {len(chosen)} câu")
        taken.update(chosen)
        picked.extend(chosen)
    return PickResult(question_ids=picked, shortages=shortages)
