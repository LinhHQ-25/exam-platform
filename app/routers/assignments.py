from datetime import timedelta, timezone
from io import BytesIO

from fastapi import APIRouter, Depends, HTTPException, Response, status
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, lazyload

from app import audit
from app.api import Id, Page, Paging, paginate, whole
from app.access import ASSIGNMENT_ONLY, owned_assignment, owned_exam, student_assignment
from app.database import get_db
from app.grading import (
    details_visible,
    expire_if_needed,
    finalize,
    is_overdue,
    lengthen,
    new_attempt,
    open_attempts,
    pending_count,
    score10,
    state_of,
    total_points,
)
from app.listing import ExamTotals, MyScore, Progress, TeacherFigures, exam_totals, student_scores, teacher_figures
from app.models import Assignment, Attempt, ClassMember, Classroom, Exam, User, UserSession
from app.realtime import hub
from app.schemas import AssignmentIn, AssignmentOut, AssignmentStats, AssignmentUpdate, AttemptOut, CloseIn, RosterRow
from app.routers.attempts import NEUTRAL_EVENTS, attempt_payload
from app.security import get_current_session, get_current_user, require_role
from app.stats import assignment_stats
from app.timeutil import aware, now

router = APIRouter(prefix="/assignments", tags=["Bài giao"])
teacher_only = require_role("teacher")
VIETNAM = timezone(timedelta(hours=7))


def base(assignment: Assignment, totals: ExamTotals) -> dict:
    return dict(
        id=assignment.id,
        exam_id=assignment.exam_id,
        class_id=assignment.class_id,
        class_name=assignment.classroom.name,
        course_id=assignment.exam.course_id,
        course_name=assignment.exam.course.name,
        title=assignment.title,
        description=assignment.exam.description,
        opens_at=assignment.opens_at,
        closes_at=assignment.closes_at,
        duration_minutes=assignment.duration_minutes,
        shuffle_questions=assignment.shuffle_questions,
        shuffle_choices=assignment.shuffle_choices,
        show_result=assignment.show_result,
        proctoring=assignment.proctoring,
        open_book=assignment.open_book,
        allow_review=assignment.allow_review,
        allow_photos=assignment.allow_photos,
        appeal_days=assignment.appeal_days,
        question_count=totals.questions,
        essay_count=totals.essays,
        total_points=totals.points,
        state=state_of(assignment),
    )


def teacher_out(assignment: Assignment, figures: TeacherFigures) -> AssignmentOut:
    totals = figures.exams.get(assignment.exam_id, ExamTotals())
    progress = figures.progress.get(assignment.id, Progress())
    return AssignmentOut(
        **base(assignment, totals),
        student_count=figures.members.get(assignment.class_id, 0),
        started_count=progress.started,
        submitted_count=progress.submitted,
        pending_review=progress.pending,
        average_score=score10(progress.average, totals.points),
        open_appeals=progress.appeals,
    )


def teacher_view(db: Session, assignment: Assignment) -> AssignmentOut:
    return teacher_out(assignment, teacher_figures(db, [assignment]))


def student_out(
    assignment: Assignment, totals: ExamTotals, attempt: Attempt | None, score: MyScore | None
) -> AssignmentOut:
    if attempt is None:
        my_status = "missed" if state_of(assignment) == "closed" else "not_started"
    else:
        my_status = "submitted" if attempt.submitted_at else "in_progress"
    my_score = None
    if attempt is not None and attempt.submitted_at and score is not None and details_visible(assignment):
        my_score = score10(score.points, totals.points) if score.pending == 0 else None
    return AssignmentOut(
        **base(assignment, totals),
        my_status=my_status,
        my_attempt_id=attempt.id if attempt else None,
        my_score=my_score,
    )


def my_attempts(db: Session, assignment_ids: list[int], student: User) -> dict[int, Attempt]:
    attempts = db.scalars(
        select(Attempt)
        .options(lazyload(Attempt.answers), lazyload(Attempt.events))
        .where(Attempt.student_id == student.id, Attempt.assignment_id.in_(assignment_ids))
    ).all()
    for attempt in attempts:
        if is_overdue(attempt):
            expire_if_needed(db, attempt)
    return {attempt.assignment_id: attempt for attempt in attempts}


def student_views(db: Session, assignments: list[Assignment], student: User) -> list[AssignmentOut]:
    ids = [assignment.id for assignment in assignments]
    attempts = my_attempts(db, ids, student)
    totals = exam_totals(db, {assignment.exam_id for assignment in assignments})
    scores = student_scores(db, {attempt.id for attempt in attempts.values() if attempt.submitted_at})
    return [
        student_out(
            assignment,
            totals[assignment.exam_id],
            attempts.get(assignment.id),
            scores.get(attempts[assignment.id].id) if assignment.id in attempts else None,
        )
        for assignment in assignments
    ]


def check_times(opens_at, closes_at, duration: int) -> None:
    if aware(closes_at) <= aware(opens_at):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Giờ đóng phải sau giờ mở.")
    if aware(closes_at) - aware(opens_at) < timedelta(minutes=min(duration, 5)):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Khung giờ làm bài quá ngắn so với thời lượng.")


@router.get("", response_model=Page[AssignmentOut])
def list_assignments(
    class_id: Id | None = None,
    paging: Paging = Depends(),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.role == "teacher":
        query = select(Assignment).join(Classroom).where(Classroom.teacher_id == user.id)
    else:
        query = (
            select(Assignment)
            .join(ClassMember, ClassMember.class_id == Assignment.class_id)
            .where(ClassMember.student_id == user.id)
        )
    if class_id is not None:
        query = query.where(Assignment.class_id == class_id)
    else:
        # Bài của lớp đã lưu trữ chỉ xem trong trang của lớp đó.
        archived = select(Classroom.id).where(Classroom.archived_at.is_not(None))
        query = query.where(Assignment.class_id.not_in(archived))
    query = query.options(*ASSIGNMENT_ONLY)
    assignments, total = paginate(db, query.order_by(Assignment.closes_at.desc(), Assignment.id.desc()), paging)
    if user.role == "teacher":
        figures = teacher_figures(db, assignments)
        return {"items": [teacher_out(assignment, figures) for assignment in assignments], "total": total}
    return {"items": student_views(db, assignments, user), "total": total}


@router.post("", response_model=AssignmentOut, status_code=status.HTTP_201_CREATED)
def create_assignment(data: AssignmentIn, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    exam = owned_exam(data.exam_id, user, db)
    classroom = db.get(Classroom, data.class_id)
    if classroom is None or classroom.teacher_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy lớp")
    if classroom.archived_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Lớp đã lưu trữ nên không giao bài được. Mở lại lớp trong Cài đặt lớp trước.")
    if not exam.items:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Đề chưa có câu hỏi nào.")
    check_times(data.opens_at, data.closes_at, data.duration_minutes)
    values = data.model_dump(exclude={"title"})
    assignment = Assignment(**values, title=data.title or exam.title)
    db.add(assignment)
    db.flush()
    audit.record(db, user, "assignment_created", "assignment", assignment.id, exam_id=exam.id, class_id=classroom.id)
    db.commit()
    db.refresh(assignment)
    return teacher_view(db, assignment)


@router.get("/{assignment_id}", response_model=AssignmentOut)
def get_assignment(assignment_id: Id, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role == "teacher":
        return teacher_view(db, owned_assignment(assignment_id, user, db))
    return student_views(db, [student_assignment(assignment_id, user, db)], user)[0]


@router.patch("/{assignment_id}", response_model=AssignmentOut)
def update_assignment(
    assignment_id: Id, data: AssignmentUpdate, user: User = Depends(teacher_only), db: Session = Depends(get_db)
):
    assignment = owned_assignment(assignment_id, user, db)
    values = data.model_dump(exclude_unset=True, exclude_none=True)
    if values.get("opens_at", assignment.opens_at) > max(now(), aware(assignment.opens_at)):
        started = db.scalar(select(func.count()).select_from(Attempt).where(Attempt.assignment_id == assignment.id))
        if started:
            raise HTTPException(status.HTTP_409_CONFLICT, "Đã có sinh viên làm bài nên không dời giờ mở về sau được.")
    changes = {}
    for field, value in values.items():
        before = getattr(assignment, field)
        if before != value:
            changes[field] = [str(before), str(value)]
        setattr(assignment, field, value)
    check_times(assignment.opens_at, assignment.closes_at, assignment.duration_minutes)
    if changes:
        audit.record(db, user, "assignment_changed", "assignment", assignment.id, **changes)
    if changes.keys() & {"closes_at", "duration_minutes"}:
        lengthen(db, assignment)
    db.commit()
    db.refresh(assignment)
    hub.publish(assignment.id, {"type": "assignment"})
    return teacher_view(db, assignment)


@router.post("/{assignment_id}/close", response_model=AssignmentOut)
def close_now(assignment_id: Id, data: CloseIn, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    """Đóng bài sớm. Người đang làm được làm nốt phần giờ của mình, trừ khi giảng viên chọn thu bài ngay."""
    assignment = owned_assignment(assignment_id, user, db)
    state = state_of(assignment)
    working = open_attempts(db, assignment)
    if state == "upcoming" or (state == "closed" and not (data.collect and working)):
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Bài chưa tới giờ mở." if state == "upcoming" else "Bài đã đóng rồi.")
    if state == "open":
        assignment.closes_at = now()
    if data.collect:
        for attempt in working:
            attempt.deadline_at = min(aware(attempt.deadline_at), now())
            finalize(db, attempt, automatic=True)
    audit.record(
        db, user, "assignment_closed", "assignment", assignment.id, collected=len(working) if data.collect else 0, working=len(working)
    )
    db.commit()
    db.refresh(assignment)
    hub.publish(assignment.id, {"type": "assignment"})
    return teacher_view(db, assignment)


@router.delete("/{assignment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_assignment(assignment_id: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    assignment = owned_assignment(assignment_id, user, db)
    started = db.scalar(select(func.count()).select_from(Attempt).where(Attempt.assignment_id == assignment.id))
    if started:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Đã có sinh viên làm bài nên không xoá được. Bạn có thể đóng bài sớm."
        )
    audit.record(db, user, "assignment_deleted", "assignment", assignment.id, title=assignment.title)
    db.delete(assignment)
    db.commit()


@router.post("/{assignment_id}/start", response_model=AttemptOut)
def start_attempt(
    assignment_id: Id,
    user: User = Depends(require_role("student")),
    session: UserSession = Depends(get_current_session),
    db: Session = Depends(get_db),
):
    assignment = student_assignment(assignment_id, user, db)
    attempt = db.scalar(
        select(Attempt).where(Attempt.assignment_id == assignment.id, Attempt.student_id == user.id)
    )
    if attempt is not None:
        expire_if_needed(db, attempt)
        if attempt.submitted_at is not None:
            raise HTTPException(status.HTTP_409_CONFLICT, "Bạn đã nộp bài này rồi.")
        return attempt_payload(attempt)
    state = state_of(assignment)
    if state == "upcoming":
        raise HTTPException(status.HTTP_409_CONFLICT, "Bài chưa tới giờ mở.")
    if state == "closed":
        raise HTTPException(status.HTTP_409_CONFLICT, "Bài đã đóng.")
    # Giữ đề đứng yên trong lúc chốt thứ tự câu; nhiều sinh viên vẫn bắt đầu cùng lúc được.
    db.execute(select(Exam.id).where(Exam.id == assignment.exam_id).with_for_update(read=True))
    attempt = new_attempt(assignment, user.id)
    attempt.session_id = session.id
    db.add(attempt)
    try:
        db.commit()
    except IntegrityError:
        # Bấm hai lần hoặc mở hai tab cùng lúc: dùng lại bài vừa được tạo.
        db.rollback()
        attempt = db.scalar(
            select(Attempt).where(Attempt.assignment_id == assignment_id, Attempt.student_id == user.id)
        )
    db.refresh(attempt)
    hub.publish(assignment.id, {"type": "attempt", "student_id": user.id})
    return attempt_payload(attempt)


def roster(db: Session, assignment: Assignment) -> list[RosterRow]:
    attempts = {
        attempt.student_id: attempt
        for attempt in db.scalars(select(Attempt).where(Attempt.assignment_id == assignment.id)).all()
    }
    for attempt in attempts.values():
        if is_overdue(attempt):
            expire_if_needed(db, attempt)
    enrolled = db.scalars(
        select(User).join(ClassMember, ClassMember.student_id == User.id).where(ClassMember.class_id == assignment.class_id)
    ).all()
    students = {student.id: student for student in enrolled}
    left = attempts.keys() - students.keys()  # đã rời lớp nhưng có bài làm
    if left:
        students.update({student.id: student for student in db.scalars(select(User).where(User.id.in_(left)))})
    total = total_points(assignment)
    question_total = len(assignment.exam.items)
    rows = []
    for student in students.values():
        attempt = attempts.get(student.id)
        if attempt is None:
            rows.append(
                RosterRow(
                    student_id=student.id,
                    full_name=student.full_name,
                    student_code=student.student_code,
                    email=student.email,
                    status="not_started",
                    attempt_id=None,
                    started_at=None,
                    deadline_at=None,
                    submitted_at=None,
                    extra_minutes=0,
                    answered=0,
                    total=question_total,
                    score=None,
                    score10=None,
                    pending=0,
                    event_count=0,
                    last_event=None,
                )
            )
            continue
        answered = sum(not answer.is_empty for answer in attempt.answers)
        warnings = [event.kind for event in attempt.events if event.kind not in NEUTRAL_EVENTS]
        rows.append(
            RosterRow(
                student_id=student.id,
                full_name=student.full_name,
                student_code=student.student_code,
                email=student.email,
                status="submitted" if attempt.submitted_at else "in_progress",
                attempt_id=attempt.id,
                started_at=attempt.started_at,
                deadline_at=attempt.deadline_at,
                submitted_at=attempt.submitted_at,
                extra_minutes=attempt.extra_minutes,
                answered=answered,
                total=question_total,
                score=attempt.score,
                score10=score10(attempt.score, total),
                pending=pending_count(attempt),
                event_count=len(warnings),
                last_event=warnings[-1] if warnings else None,
            )
        )
    return sorted(rows, key=lambda row: row.full_name.split()[-1:] + [row.full_name])


@router.get("/{assignment_id}/attempts", response_model=Page[RosterRow])
def list_attempts(assignment_id: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    return whole(roster(db, owned_assignment(assignment_id, user, db)))


@router.get("/{assignment_id}/stats", response_model=AssignmentStats)
def get_stats(assignment_id: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    """Phân tích đề: phổ điểm, độ khó, độ phân biệt và lựa chọn của từng câu."""
    return assignment_stats(db, owned_assignment(assignment_id, user, db))


STATUS_LABELS = {"not_started": "Chưa làm", "in_progress": "Đang làm", "submitted": "Đã nộp"}


def local(value) -> str:
    return aware(value).astimezone(VIETNAM).strftime("%d/%m/%Y %H:%M") if value else ""


KIND_LABELS = {"single": "Một đáp án", "multiple": "Nhiều đáp án", "essay": "Tự luận"}


def disarm_formulas(workbook: Workbook) -> None:
    """Tên hay nội dung bắt đầu bằng dấu = phải nằm trong tệp như chữ, không thành công thức chạy trên máy giảng viên."""
    for sheet in workbook.worksheets:
        for row in sheet.iter_rows():
            for cell in row:
                if cell.data_type == "f":
                    cell.data_type = "s"


def style_header(cells) -> None:
    for cell in cells:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="1D7466")
        cell.alignment = Alignment(vertical="center")


def add_analysis_sheet(workbook: Workbook, stats: AssignmentStats) -> None:
    sheet = workbook.create_sheet("Phân tích câu hỏi")
    sheet.append(["Câu", "Nội dung", "Chương", "Loại", "Điểm tối đa", "Tỉ lệ đạt điểm", "Độ phân biệt", "Bỏ trống", "Lưu ý"])
    for row in stats.questions:
        sheet.append(
            [
                row.position,
                row.content,
                row.chapter,
                KIND_LABELS[row.kind],
                float(row.points),
                row.ease,
                row.discrimination,
                row.blank or None,
                " ".join(flag.text for flag in row.flags),
            ]
        )
    style_header(sheet[1])
    for column, width in zip("ABCDEFGHI", [6, 60, 22, 14, 12, 15, 13, 10, 60]):
        sheet.column_dimensions[column].width = width
    for cells in sheet.iter_rows(min_row=2):
        cells[5].number_format = "0%"
        cells[6].number_format = "0.00"
        for index in (1, 8):
            cells[index].alignment = Alignment(wrap_text=True, vertical="top")
    sheet.freeze_panes = "A2"


@router.get("/{assignment_id}/export", response_class=Response)
def export_scores(assignment_id: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    assignment = owned_assignment(assignment_id, user, db)
    rows = roster(db, assignment)
    total = total_points(assignment)
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Bảng điểm"
    sheet.append([assignment.title])
    sheet.append([f"Lớp {assignment.classroom.name}, tổng điểm đề {total}, xuất lúc {local(now())}"])
    sheet.append([])
    headers = ["STT", "MSSV", "Họ và tên", "Email", "Trạng thái", "Bắt đầu", "Nộp lúc", f"Điểm (/{total})", "Thang 10", "Cảnh báo", "Ghi chú"]
    sheet.append(headers)
    for index, row in enumerate(rows, start=1):
        note = f"{row.pending} câu tự luận chưa duyệt" if row.pending else ""
        sheet.append(
            [
                index,
                row.student_code,
                row.full_name,
                row.email,
                STATUS_LABELS[row.status],
                local(row.started_at),
                local(row.submitted_at),
                float(row.score) if row.score is not None else None,
                float(row.score10) if row.score10 is not None else None,
                row.event_count or None,
                note,
            ]
        )
    sheet["A1"].font = Font(bold=True, size=14)
    style_header(sheet[4])
    for column, width in zip("ABCDEFGHIJK", [6, 13, 28, 30, 12, 17, 17, 12, 10, 10, 26]):
        sheet.column_dimensions[column].width = width
    sheet.freeze_panes = "A5"
    add_analysis_sheet(workbook, assignment_stats(db, assignment))
    disarm_formulas(workbook)
    audit.record(db, user, "scores_exported", "assignment", assignment.id, rows=len(rows))
    db.commit()
    buffer = BytesIO()
    workbook.save(buffer)
    return Response(
        buffer.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="bang-diem-{assignment.id}.xlsx"'},
    )
