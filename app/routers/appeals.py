"""Phúc khảo: sinh viên gửi yêu cầu cho từng câu, giảng viên xem lại điểm và trả lời."""

from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, lazyload

from app import audit
from app.api import Id, Page, Paging, paginate
from app.access import own_appeal, own_attempt, teacher_appeal
from app.database import get_db
from app.grading import REVIEWED, appeal_until, details_visible, details_visible_sql, exam_items, lock_attempt, recompute
from app.models import Answer, Appeal, Assignment, Attempt, Classroom, User
from app.realtime import hub
from app.schemas import AppealBrief, AppealIn, AppealOut, AppealResolve
from app.security import get_current_user, require_role
from app.timeutil import now

router = APIRouter(tags=["Phúc khảo"])
student_only = require_role("student")
teacher_only = require_role("teacher")


def position_of(appeal: Appeal, for_teacher: bool) -> int:
    """Giảng viên xem theo thứ tự trong đề, sinh viên xem theo thứ tự đã xáo của riêng mình."""
    if for_teacher:
        order = [item.question_id for item in appeal.attempt.assignment.exam.items]
    else:
        order = appeal.attempt.question_order
    return order.index(appeal.question_id) + 1 if appeal.question_id in order else 0


def appeal_out(appeal: Appeal, for_teacher: bool) -> AppealOut:
    attempt = appeal.attempt
    item = exam_items(attempt)[appeal.question_id]
    return AppealOut(
        **AppealBrief.model_validate(appeal).model_dump(),
        attempt_id=attempt.id,
        assignment_id=attempt.assignment_id,
        assignment_title=attempt.assignment.title,
        class_name=attempt.assignment.classroom.name,
        student_name=attempt.student.full_name,
        position=position_of(appeal, for_teacher),
        question_content=item.question.content,
        kind=item.question.kind,
        max_points=item.points,
    )


@router.get("/appeals", response_model=Page[AppealOut])
def list_appeals(
    assignment_id: Id | None = None,
    paging: Paging = Depends(),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = select(Appeal).join(Attempt)
    if user.role == "teacher":
        query = query.join(Assignment).join(Classroom).where(Classroom.teacher_id == user.id)
    else:
        # Giảng viên có thể ẩn kết quả về sau; khi đó điểm trong yêu cầu cũng không được lộ.
        query = query.join(Assignment).where(Attempt.student_id == user.id, details_visible_sql())
    if assignment_id is not None:
        query = query.where(Attempt.assignment_id == assignment_id)
    query = query.options(
        joinedload(Appeal.attempt).options(
            joinedload(Attempt.student),
            joinedload(Attempt.assignment).joinedload(Assignment.classroom),
            lazyload(Attempt.answers),
            lazyload(Attempt.events),
        )
    )
    appeals, total = paginate(db, query.order_by(Appeal.created_at.desc(), Appeal.id.desc()), paging)
    return {"items": [appeal_out(appeal, user.role == "teacher") for appeal in appeals], "total": total}


@router.post("/attempts/{attempt_id}/appeals", response_model=AppealOut, status_code=status.HTTP_201_CREATED)
def create_appeal(
    attempt_id: Id, data: AppealIn, user: User = Depends(student_only), db: Session = Depends(get_db)
):
    attempt = own_attempt(attempt_id, user, db)
    if attempt.submitted_at is None or not details_visible(attempt.assignment):
        raise HTTPException(status.HTTP_409_CONFLICT, "Chỉ gửi phúc khảo được sau khi điểm được công bố.")
    answer = db.get(Answer, (attempt.id, data.question_id))
    if answer is None or data.question_id not in exam_items(attempt):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Câu hỏi không có trong bài")
    if answer.grade_status not in REVIEWED or answer.points is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Câu này đang được chấm, chưa có điểm để phúc khảo.")
    until = appeal_until(attempt)
    if attempt.assignment.appeal_days == 0:
        raise HTTPException(status.HTTP_409_CONFLICT, "Bài này không nhận phúc khảo.")
    if until is not None and now() > until:
        raise HTTPException(status.HTTP_409_CONFLICT, "Đã hết hạn gửi phúc khảo cho bài này.")
    appeal = Appeal(
        attempt_id=attempt.id,
        question_id=data.question_id,
        reason=data.reason,
        old_points=answer.points,
        created_at=now(),
    )
    db.add(appeal)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Bạn đã gửi phúc khảo cho câu này.") from None
    db.refresh(appeal)
    hub.publish(attempt.assignment_id, {"type": "appeal", "student_id": user.id})
    return appeal_out(appeal, for_teacher=False)


@router.delete("/appeals/{appeal_id}", status_code=status.HTTP_204_NO_CONTENT)
def withdraw_appeal(appeal_id: Id, user: User = Depends(student_only), db: Session = Depends(get_db)):
    appeal = own_appeal(appeal_id, user, db)
    if appeal.status != "open":
        raise HTTPException(status.HTTP_409_CONFLICT, "Yêu cầu đã được trả lời nên không rút lại được.")
    assignment_id = appeal.attempt.assignment_id
    db.delete(appeal)
    db.commit()
    hub.publish(assignment_id, {"type": "appeal", "student_id": user.id})


@router.post("/appeals/{appeal_id}/resolve", response_model=AppealOut)
def resolve_appeal(
    appeal_id: Id, data: AppealResolve, user: User = Depends(teacher_only), db: Session = Depends(get_db)
):
    appeal = teacher_appeal(appeal_id, user, db)
    lock_attempt(db, appeal.attempt)
    db.refresh(appeal)
    if appeal.status != "open":
        raise HTTPException(status.HTTP_409_CONFLICT, "Yêu cầu này đã được trả lời.")
    attempt = appeal.attempt
    item = exam_items(attempt)[appeal.question_id]
    if data.points > item.points:
        maximum = f"{item.points.normalize():f}".replace(".", ",")
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"Câu này tối đa {maximum} điểm.")
    answer = db.get(Answer, (attempt.id, appeal.question_id))
    points = data.points.quantize(Decimal("0.01"))
    if item.question.kind == "essay" or answer.points != points:
        answer.grade_status = "reviewed"
    audit.record(
        db,
        user,
        "appeal_resolved",
        "attempt",
        attempt.id,
        position=position_of(appeal, for_teacher=True),
        old=answer.points,
        new=points,
    )
    answer.points = points
    appeal.new_points = points
    appeal.reply = data.reply
    appeal.status = "resolved"
    appeal.resolved_at = now()
    recompute(attempt)
    db.commit()
    db.refresh(appeal)
    hub.publish(attempt.assignment_id, {"type": "appeal", "student_id": attempt.student_id})
    return appeal_out(appeal, for_teacher=True)
