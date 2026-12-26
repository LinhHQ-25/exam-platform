"""Người dạy chưa có mã giảng viên gửi minh chứng; quản trị viên xem rồi duyệt hoặc từ chối."""

from datetime import timedelta
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, aliased, joinedload, selectinload, undefer

from app import audit, mailer, ratelimit
from app.access import not_found
from app.api import FieldError, Id, InvalidInput, Page, Paging, paginate
from app.database import get_db
from app.models import TeacherProof, TeacherRequest, User
from app.schemas import MyTeacherRequest, ProofOut, RejectIn, RequestStatus, TeacherRequestOut, TeacherRequestRow
from app.security import require_role
from app.timeutil import now
from app.uploads import read_limited

router = APIRouter(prefix="/teacher-requests", tags=["Xác nhận giảng viên"])
tutor_only = require_role("tutor")
admin_only = require_role("admin")
MAX_FILES = 3
MAX_BYTES = 5 * 1024 * 1024
KEEP_PROOFS = timedelta(days=30)


def media_type_of(raw: bytes) -> str | None:
    """Loại tệp theo những byte đầu, không tin tên tệp hay loại do trình duyệt khai."""
    if raw.startswith(b"%PDF-"):
        return "application/pdf"
    if raw.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if raw.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return "image/webp"
    return None


def fields(request: TeacherRequest) -> dict:
    return dict(
        id=request.id,
        status=request.status,
        workplace=request.workplace,
        note=request.note,
        created_at=request.created_at,
        decided_at=request.decided_at,
        reason=request.reason,
        proofs=[ProofOut.model_validate(proof) for proof in request.proofs],
    )


@router.get("/mine", response_model=MyTeacherRequest)
def my_request(user: User = Depends(tutor_only), db: Session = Depends(get_db)):
    request = db.scalar(
        select(TeacherRequest).where(TeacherRequest.user_id == user.id).order_by(TeacherRequest.id.desc()).limit(1)
    )
    return MyTeacherRequest(request=TeacherRequestOut(**fields(request)) if request else None)


@router.post("", response_model=TeacherRequestOut, status_code=status.HTTP_201_CREATED)
def send_request(
    workplace: str = Form(min_length=3, max_length=200),
    note: str = Form(default="", max_length=1000),
    files: list[UploadFile] = File(...),
    user: User = Depends(tutor_only),
    db: Session = Depends(get_db),
):
    ratelimit.teacher_requests.check(db, str(user.id))
    if len(files) > MAX_FILES:
        raise InvalidInput(f"Gửi nhiều nhất {MAX_FILES} tệp.", [FieldError(field="files", message=f"Nhiều nhất {MAX_FILES} tệp.")])
    if "\x00" in workplace + note or len(workplace.strip()) < 3:
        raise InvalidInput("Nhập nơi công tác.", [FieldError(field="workplace", message="Nhập nơi công tác.")])
    proofs = []
    for file in files:
        raw = read_limited(file, MAX_BYTES)
        media_type = media_type_of(raw)
        filename = Path((file.filename or "minh-chung").replace("\\", "/")).name.replace("\x00", "")[:255] or "minh-chung"
        if media_type is None:
            message = f"{filename} không phải ảnh JPG, PNG, WebP hoặc PDF."
            raise InvalidInput(message, [FieldError(field="files", message=message)])
        proofs.append(TeacherProof(filename=filename, media_type=media_type, size=len(raw), content=raw))
    request = TeacherRequest(
        user_id=user.id, status="open", workplace=" ".join(workplace.split()), note=note.strip(), created_at=now(), proofs=proofs
    )
    db.add(request)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Bạn đã có một yêu cầu đang chờ duyệt.") from None
    audit.record(db, user, "teacher_requested", "user", user.id, workplace=request.workplace, files=len(proofs))
    db.commit()
    ratelimit.teacher_requests.hit(db, str(user.id))
    return fields(request)


# ---------- Quản trị viên ----------


def find(request_id: int, db: Session, lock: bool = False) -> TeacherRequest:
    query = select(TeacherRequest).where(TeacherRequest.id == request_id)
    request = db.scalar(query.with_for_update() if lock else query)
    if request is None:
        raise not_found("Không tìm thấy yêu cầu")
    return request


@router.get("", response_model=Page[TeacherRequestRow])
def list_requests(
    status: RequestStatus | None = None,
    paging: Paging = Depends(),
    user: User = Depends(admin_only),
    db: Session = Depends(get_db),
):
    query = select(TeacherRequest).options(joinedload(TeacherRequest.user), selectinload(TeacherRequest.proofs))
    if status is not None:
        query = query.where(TeacherRequest.status == status)
    # Đang chờ thì ai gửi trước xem trước; đã xử lý thì mới nhất lên đầu.
    query = query.order_by(
        TeacherRequest.created_at if status == "open" else TeacherRequest.created_at.desc(), TeacherRequest.id.desc()
    )
    requests, total = paginate(db, query, paging)
    ids = [request.id for request in requests]
    other = aliased(TeacherRequest)
    earlier = dict(
        db.execute(
            select(TeacherRequest.id, func.count(other.id))
            .join(other, (other.user_id == TeacherRequest.user_id) & (other.id < TeacherRequest.id))
            .where(TeacherRequest.id.in_(ids))
            .group_by(TeacherRequest.id)
        ).all()
    )
    reviewers = dict(
        db.execute(
            select(User.id, User.full_name).where(User.id.in_({request.reviewer_id for request in requests} - {None}))
        ).all()
    )
    return {
        "items": [
            TeacherRequestRow(
                **fields(request),
                user_id=request.user_id,
                full_name=request.user.full_name,
                email=request.user.email,
                registered_at=request.user.created_at,
                reviewer=reviewers.get(request.reviewer_id),
                earlier=earlier.get(request.id, 0),
            )
            for request in requests
        ],
        "total": total,
    }


@router.get("/{request_id}/proofs/{proof_id}", response_class=Response)
def get_proof(request_id: Id, proof_id: Id, user: User = Depends(admin_only), db: Session = Depends(get_db)):
    """Trả tệp minh chứng. Ghi nhật ký mỗi lần mở vì đây là giấy tờ cá nhân."""
    proof = db.get(TeacherProof, proof_id, options=[undefer(TeacherProof.content)])
    if proof is None or proof.request_id != request_id:
        raise not_found("Không tìm thấy tệp")
    audit.record(db, user, "proof_viewed", "user", find(request_id, db).user_id, file=proof.filename)
    content, media_type, filename = proof.content, proof.media_type, proof.filename
    db.commit()
    return Response(
        content,
        media_type=media_type,
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(filename)}",
            # Tệp do người lạ gửi: dù bị mở thẳng trong trình duyệt cũng không chạy được mã nào.
            "Content-Security-Policy": "default-src 'none'; sandbox",
        },
    )


def decide(db: Session, request_id: int, admin: User, outcome: str, reason: str = "") -> TeacherRequest:
    request = find(request_id, db, lock=True)
    if request.status != "open":
        raise HTTPException(status.HTTP_409_CONFLICT, "Yêu cầu này đã được xử lý.")
    request.status, request.reason = outcome, reason
    request.decided_at, request.reviewer_id = now(), admin.id
    return request


def notify(request: TeacherRequest, subject: str, body: str) -> None:
    if mailer.enabled():
        mailer.send(request.user.email, subject, f"Chào {request.user.full_name},\n\n{body}\n\n{mailer.public_url()}\n")


@router.post("/{request_id}/approve", status_code=status.HTTP_204_NO_CONTENT)
def approve(request_id: Id, admin: User = Depends(admin_only), db: Session = Depends(get_db)):
    request = decide(db, request_id, admin, "approved")
    request.user.role = "teacher"
    audit.record(db, admin, "teacher_approved", "user", request.user_id, workplace=request.workplace)
    db.commit()
    notify(
        request,
        "Tài khoản giảng viên đã được duyệt",
        "Bạn đã được xác nhận là giảng viên. Từ lần mở trang tiếp theo, bạn dùng được học phần, ngân hàng câu hỏi, lớp học phần và giao đề.",
    )


@router.post("/{request_id}/reject", status_code=status.HTTP_204_NO_CONTENT)
def reject(request_id: Id, data: RejectIn, admin: User = Depends(admin_only), db: Session = Depends(get_db)):
    request = decide(db, request_id, admin, "rejected", data.reason)
    audit.record(db, admin, "teacher_rejected", "user", request.user_id, reason=request.reason)
    db.commit()
    notify(
        request,
        "Yêu cầu xác nhận giảng viên chưa được duyệt",
        f"Lý do: {request.reason}\n\nBạn có thể bổ sung minh chứng rồi gửi lại trong trang Tài khoản.",
    )


def purge_proofs(db: Session) -> None:
    """Xoá tệp minh chứng của những yêu cầu đã xử lý xong quá 30 ngày; kết quả duyệt vẫn được giữ."""
    old = select(TeacherRequest.id).where(TeacherRequest.decided_at < now() - KEEP_PROOFS)
    db.execute(delete(TeacherProof).where(TeacherProof.request_id.in_(old)))
    db.commit()
