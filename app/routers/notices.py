"""Thông báo được tính trực tiếp từ dữ liệu hiện có, không lưu bảng riêng nên không bao giờ lệch."""

from datetime import timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session, contains_eager, joinedload, lazyload, selectinload

from app.api import Page, whole
from app.database import get_db
from app.grading import details_visible, published_at, score10, state_of
from app.listing import WAITING, exam_totals, student_scores
from app.models import Answer, Appeal, Assignment, Attempt, ClassMember, Classroom, TeacherRequest, User
from app.schemas import Notice
from app.security import get_current_user
from app.timeutil import aware, now

router = APIRouter(tags=["Thông báo"])
KEEP = timedelta(days=30)
LIMIT = 20


def number(value) -> str:
    return f"{value:.2f}".rstrip("0").rstrip(".").replace(".", ",")


def for_teacher(db: Session, user: User) -> list[Notice]:
    assignments = db.scalars(
        select(Assignment)
        .join(Classroom)
        .options(contains_eager(Assignment.classroom))
        .where(Classroom.teacher_id == user.id, Classroom.archived_at.is_(None))
    ).all()
    if not assignments:
        return []
    ids = [assignment.id for assignment in assignments]
    submitted = {
        row[0]: row[1:]
        for row in db.execute(
            select(Attempt.assignment_id, func.count())
            .where(Attempt.assignment_id.in_(ids), Attempt.submitted_at.is_not(None))
            .group_by(Attempt.assignment_id)
        )
    }
    waiting = {
        row[0]: row[1:]
        for row in db.execute(
            select(Attempt.assignment_id, func.count(), func.max(Attempt.submitted_at))
            .join(Answer, Answer.attempt_id == Attempt.id)
            .where(Attempt.assignment_id.in_(ids), Attempt.submitted_at.is_not(None), Answer.grade_status.in_(WAITING))
            .group_by(Attempt.assignment_id)
        )
    }
    appeals = {
        row[0]: row[1:]
        for row in db.execute(
            select(Attempt.assignment_id, func.count(), func.max(Appeal.created_at))
            .join(Appeal, Appeal.attempt_id == Attempt.id)
            .where(Attempt.assignment_id.in_(ids), Appeal.status == "open")
            .group_by(Attempt.assignment_id)
        )
    }
    notices = []
    for assignment in assignments:
        where = f"{assignment.title}, lớp {assignment.classroom.name}"
        if assignment.id in appeals:
            count, newest = appeals[assignment.id]
            notices.append(
                Notice(
                    id=f"appeal-{assignment.id}",
                    kind="appeal",
                    title=f"{count} yêu cầu phúc khảo chưa trả lời",
                    detail=where,
                    to=f"/phuc-khao?bai={assignment.id}",
                    at=newest,
                )
            )
        if assignment.id in waiting:
            count, newest = waiting[assignment.id]
            notices.append(
                Notice(
                    id=f"review-{assignment.id}",
                    kind="review",
                    title=f"{count} câu tự luận chờ duyệt",
                    detail=where,
                    to=f"/bai-giao/{assignment.id}",
                    at=newest,
                )
            )
        if state_of(assignment) == "closed" and assignment.id in submitted:
            notices.append(
                Notice(
                    id=f"closed-{assignment.id}",
                    kind="closed",
                    title=f"Bài đã đóng với {submitted[assignment.id][0]} bài nộp",
                    detail=where,
                    to=f"/bai-giao/{assignment.id}/phan-tich",
                    at=assignment.closes_at,
                )
            )
    return notices


def for_student(db: Session, user: User) -> list[Notice]:
    assignments = db.scalars(
        select(Assignment)
        .join(ClassMember, ClassMember.class_id == Assignment.class_id)
        .options(joinedload(Assignment.classroom))
        .where(ClassMember.student_id == user.id)
    ).all()
    attempts = {
        attempt.assignment_id: attempt
        for attempt in db.scalars(
            select(Attempt)
            .options(lazyload(Attempt.answers), lazyload(Attempt.events), selectinload(Attempt.appeals))
            .where(Attempt.student_id == user.id)
        ).all()
    }
    totals = exam_totals(db, {assignment.exam_id for assignment in assignments})
    scores = student_scores(db, {attempt.id for attempt in attempts.values() if attempt.submitted_at})
    notices = []
    for assignment in assignments:
        attempt = attempts.get(assignment.id)
        state = state_of(assignment)
        detail = f"{assignment.title}, lớp {assignment.classroom.name}"
        if attempt is None or attempt.submitted_at is None:
            if state == "closed":
                continue
            opened = state == "open"
            notices.append(
                Notice(
                    id=f"assignment-{assignment.id}-{state}",
                    kind="assignment",
                    title="Bài đang mở, bạn chưa nộp" if opened else "Có bài mới sắp mở",
                    detail=detail,
                    to=f"/bai-tap/{assignment.id}",
                    at=assignment.opens_at if opened else assignment.created_at,
                )
            )
            continue
        if not details_visible(assignment):
            continue
        score = scores.get(attempt.id)
        if score is not None and score.pending == 0:
            published = published_at(attempt) or aware(attempt.submitted_at)
            notices.append(
                Notice(
                    id=f"score-{assignment.id}",
                    kind="score",
                    title=f"Đã có điểm: {number(score10(score.points, totals[assignment.exam_id].points) or 0)}",
                    detail=detail,
                    to=f"/ket-qua/{attempt.id}",
                    at=published,
                )
            )
        for appeal in attempt.appeals:
            if appeal.status == "resolved":
                changed = appeal.new_points != appeal.old_points
                notices.append(
                    Notice(
                        id=f"appeal-{appeal.id}",
                        kind="appeal",
                        title="Phúc khảo: điểm đã được điều chỉnh" if changed else "Phúc khảo: giữ nguyên điểm",
                        detail=detail,
                        to=f"/ket-qua/{attempt.id}#kq-{attempt.question_order.index(appeal.question_id) + 1}",
                        at=appeal.resolved_at,
                    )
                )
    return notices


def for_admin(db: Session, user: User) -> list[Notice]:
    count, latest = db.execute(
        select(func.count(), func.max(TeacherRequest.created_at)).where(TeacherRequest.status == "open")
    ).one()
    if not count:
        return []
    return [
        Notice(
            id=f"requests-{aware(latest).timestamp():.0f}",
            kind="request",
            title=f"{count} yêu cầu xác nhận giảng viên đang chờ",
            detail="Xem minh chứng rồi duyệt hoặc từ chối.",
            to="/duyet-giang-vien",
            at=now() - KEEP / 2 if now() - aware(latest) > KEEP else latest,  # yêu cầu cũ chưa xử lý vẫn phải hiện
        )
    ]


def decision(db: Session, user: User) -> list[Notice]:
    """Kết quả duyệt gần nhất của chính người dùng."""
    request = db.scalar(
        select(TeacherRequest)
        .where(TeacherRequest.user_id == user.id, TeacherRequest.status != "open")
        .order_by(TeacherRequest.id.desc())
        .limit(1)
    )
    if request is None:
        return []
    approved = request.status == "approved"
    return [
        Notice(
            id=f"request-{request.id}",
            kind="request",
            title="Bạn đã được xác nhận là giảng viên" if approved else "Yêu cầu xác nhận giảng viên chưa được duyệt",
            detail="Bắt đầu bằng cách tạo học phần đầu tiên." if approved else request.reason,
            to="/hoc-phan" if approved else "/tai-khoan",
            at=request.decided_at,
        )
    ]


SOURCES = {
    "teacher": lambda db, user: for_teacher(db, user) + decision(db, user),
    "student": for_student,
    "tutor": decision,
    "admin": for_admin,
}


@router.get("/notices", response_model=Page[Notice])
def list_notices(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    notices = SOURCES[user.role](db, user)
    oldest = now() - KEEP
    recent = [notice for notice in notices if aware(notice.at) >= oldest]
    return whole(sorted(recent, key=lambda notice: aware(notice.at), reverse=True)[:LIMIT])
