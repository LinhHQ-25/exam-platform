"""Nộp ảnh bài viết tay cho câu tự luận, trên máy đang làm bài hoặc qua đường dẫn mở bằng điện thoại."""

from fastapi import APIRouter, Depends, File, Request, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, lazyload

from app import photos, ratelimit
from app.access import not_found, own_attempt_locked, teacher_attempt
from app.api import Id, Page, whole
from app.database import get_db
from app.models import Attempt, User, UserSession
from app.routers.attempts import follow_device, writable
from app.schemas import AnswerPhotoOut, PhotoLinkIn, PhotoLinkOut, PhotoPageOut, PictureId
from app.security import get_current_session, get_current_user, is_https, require_role
from app.timeutil import now
from app.uploads import read_limited

router = APIRouter(tags=["Ảnh bài viết tay"])
student_only = require_role("student")
COOKIE = "exam_photos"


def receive(db: Session, attempt: Attempt, question_id: int, photo_id: str, file: UploadFile) -> AnswerPhotoOut:
    writable(db, attempt)
    photo = photos.add(db, attempt, question_id, photo_id, read_limited(file, photos.MAX_BYTES))
    return AnswerPhotoOut.model_validate(photo)


def check_mine(db: Session, user: User, attempt_id: int) -> None:
    """Chỉ hỏi bài có phải của người này không, không nạp cả bài làm."""
    if db.scalar(select(Attempt.id).where(Attempt.id == attempt_id, Attempt.student_id == user.id)) is None:
        raise not_found("Không tìm thấy bài làm")


def count_upload(db: Session, attempt_id: int) -> None:
    ratelimit.photos_sent.check(db, str(attempt_id))
    ratelimit.photos_sent.hit(db, str(attempt_id))


# ---------- Trên máy đang làm bài ----------


@router.get("/attempts/{attempt_id}/photos", response_model=Page[AnswerPhotoOut])
def list_photos(attempt_id: Id, user: User = Depends(student_only), db: Session = Depends(get_db)):
    """Trang làm bài hỏi lại trong lúc sinh viên đang chụp bằng điện thoại."""
    check_mine(db, user, attempt_id)
    return whole(photos.listed(db, attempt_id))


@router.put("/attempts/{attempt_id}/answers/{question_id}/photos/{photo_id}", response_model=AnswerPhotoOut)
def add_photo(
    attempt_id: Id,
    question_id: Id,
    photo_id: PictureId,
    file: UploadFile = File(...),
    user: User = Depends(student_only),
    session: UserSession = Depends(get_current_session),
    db: Session = Depends(get_db),
):
    """Mã ảnh do trình duyệt đặt; gửi lại cùng mã thì vẫn là một ảnh."""
    check_mine(db, user, attempt_id)
    count_upload(db, attempt_id)
    attempt = own_attempt_locked(attempt_id, user, db)
    if follow_device(db, attempt, session):
        attempt = own_attempt_locked(attempt_id, user, db)
    return receive(db, attempt, question_id, photo_id, file)


@router.delete("/attempts/{attempt_id}/photos/{photo_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_photo(attempt_id: Id, photo_id: PictureId, user: User = Depends(student_only), db: Session = Depends(get_db)):
    attempt = own_attempt_locked(attempt_id, user, db)
    writable(db, attempt)
    photos.remove(db, attempt, photo_id)


@router.get("/attempts/{attempt_id}/photos/{photo_id}", response_class=Response)
def show_photo(attempt_id: Id, photo_id: PictureId, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Chủ bài làm và giảng viên của lớp xem được, người khác nhận 404."""
    if user.role == "teacher":
        teacher_attempt(attempt_id, user, db)
    else:
        check_mine(db, user, attempt_id)
    return photos.show(db, attempt_id, photo_id)


@router.post("/attempts/{attempt_id}/answers/{question_id}/photo-link", response_model=PhotoLinkOut)
def open_link(attempt_id: Id, question_id: Id, user: User = Depends(student_only), db: Session = Depends(get_db)):
    """Tạo đường dẫn để quét bằng điện thoại, vì chụp giấy bằng webcam của máy tính rất khó đọc."""
    attempt = own_attempt_locked(attempt_id, user, db)
    writable(db, attempt)
    photos.essay_item(db, attempt, question_id)
    token, expires_at = photos.make_link(attempt_id, question_id)
    return PhotoLinkOut(token=token, expires_at=expires_at, server_time=now())


# ---------- Trên điện thoại, không đăng nhập ----------


def linked(request: Request, attempt_id: Id, question_id: Id, db: Session = Depends(get_db)) -> photos.Link:
    """Vé của trang chụp nằm trong cookie riêng cho đúng một câu của một bài."""
    link = photos.read_link(request.cookies.get(COOKIE, ""))
    if (link.attempt_id, link.question_id) != (attempt_id, question_id):
        raise photos.expired()
    return link


def attempt_of(db: Session, link: photos.Link, lock: bool = False) -> Attempt:
    query = (
        select(Attempt)
        .options(joinedload(Attempt.assignment), joinedload(Attempt.student), lazyload(Attempt.answers), lazyload(Attempt.events))
        .where(Attempt.id == link.attempt_id)
    )
    attempt = db.scalar(query.with_for_update(of=Attempt) if lock else query)
    if attempt is None:
        raise photos.expired()
    writable(db, attempt)
    return attempt


def page_of(db: Session, link: photos.Link) -> PhotoPageOut:
    attempt = attempt_of(db, link)
    order = attempt.question_order
    return PhotoPageOut(
        attempt_id=attempt.id,
        question_id=link.question_id,
        title=attempt.assignment.title,
        given_name=attempt.student.full_name.split()[-1],
        number=order.index(link.question_id) + 1 if link.question_id in order else 1,
        limit=photos.MAX_PER_QUESTION,
        photos=photos.listed(db, attempt.id, link.question_id),
        expires_at=link.expires_at,
        server_time=now(),
    )


@router.post("/photo-links", response_model=PhotoPageOut)
def use_link(data: PhotoLinkIn, request: Request, response: Response, db: Session = Depends(get_db)):
    """Đổi mã trong đường dẫn lấy vé. Mã nằm sau dấu # nên trình duyệt không gửi nó kèm địa chỉ trang, nhật ký máy chủ cũng
    không thấy; từ đây về sau trang chỉ dùng vé trong cookie HttpOnly."""
    link = photos.read_link(data.token)
    page = page_of(db, link)
    response.set_cookie(
        COOKIE,
        data.token,
        max_age=max(1, int((link.expires_at - now()).total_seconds())),
        httponly=True,
        secure=is_https(request),
        samesite="strict",
        path=f"/api/photo-links/{link.attempt_id}/{link.question_id}",
    )
    return page


@router.get("/photo-links/{attempt_id}/{question_id}", response_model=PhotoPageOut)
def phone_page(link: photos.Link = Depends(linked), db: Session = Depends(get_db)):
    return page_of(db, link)


@router.put("/photo-links/{attempt_id}/{question_id}/photos/{photo_id}", response_model=AnswerPhotoOut)
def add_from_phone(photo_id: PictureId, file: UploadFile = File(...), link: photos.Link = Depends(linked), db: Session = Depends(get_db)):
    count_upload(db, link.attempt_id)
    return receive(db, attempt_of(db, link, lock=True), link.question_id, photo_id, file)


@router.delete("/photo-links/{attempt_id}/{question_id}/photos/{photo_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_from_phone(photo_id: PictureId, link: photos.Link = Depends(linked), db: Session = Depends(get_db)):
    photos.remove(db, attempt_of(db, link, lock=True), photo_id, link.question_id)


@router.get("/photo-links/{attempt_id}/{question_id}/photos/{photo_id}", response_class=Response)
def show_on_phone(photo_id: PictureId, link: photos.Link = Depends(linked), db: Session = Depends(get_db)):
    return photos.show(db, attempt_of(db, link).id, photo_id, link.question_id)
