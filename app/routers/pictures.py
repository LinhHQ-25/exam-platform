"""Hình minh hoạ của câu hỏi."""

from fastapi import APIRouter, Depends, File, Request, Response, UploadFile, status
from sqlalchemy.orm import Session

from app import pictures, ratelimit
from app.access import not_found
from app.database import get_db
from app.models import User
from app.schemas import PictureId, PictureOut
from app.security import require_role
from app.uploads import read_limited

router = APIRouter(prefix="/pictures", tags=["Hình trong câu hỏi"])
author = require_role("teacher", "tutor")


@router.post("", response_model=PictureOut, status_code=status.HTTP_201_CREATED)
def upload(file: UploadFile = File(...), user: User = Depends(author), db: Session = Depends(get_db)):
    ratelimit.pictures.check(db, str(user.id))
    ratelimit.pictures.hit(db, str(user.id))
    picture = pictures.store(db, user, read_limited(file, pictures.MAX_BYTES))
    db.commit()
    return picture


@router.get("/{picture_id}", response_class=Response)
def show(picture_id: PictureId, request: Request, db: Session = Depends(get_db)):
    """Không hỏi đăng nhập vì học sinh vào thi bằng mã cũng phải xem được. Địa chỉ là chuỗi ngẫu nhiên 128 bit,
    chỉ có trong đề đã phát, nên không đoán ra được."""
    found = pictures.load(db, picture_id)
    if found is None:
        raise not_found("Không tìm thấy hình")
    media_type, content = found
    headers = {
        "Cache-Control": "private, max-age=2592000, immutable",
        "ETag": f'"{picture_id}"',
        "Content-Security-Policy": "default-src 'none'; sandbox",
    }
    if request.headers.get("if-none-match") == headers["ETag"]:
        return Response(status_code=status.HTTP_304_NOT_MODIFIED, headers=headers)
    return Response(content, media_type=media_type, headers=headers)
