from io import BytesIO
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import ai, audit, ratelimit
from app.api import Id, Page, whole
from app.access import owned_course
from app.database import get_db
from app.models import CourseDocument, DocumentChunk, User
from app.retrieval import chunk_text, rank
from app.routers.questions import validate
from app.schemas import AIStatus, ChoiceIn, DocumentOut, GenerateRequest, QuestionIn
from app.security import get_current_user, require_role
from app.uploads import check_zip, read_limited

router = APIRouter(tags=["Tài liệu và AI"])
teacher_only = require_role("teacher")
MAX_BYTES = 15 * 1024 * 1024
MAX_CHARS = 400_000
MAX_PAGES = 800


def extract_text(filename: str, raw: bytes) -> str:
    suffix = Path(filename).suffix.lower()
    # Phần mở rộng do người gửi đặt, nên phải khớp với những byte đầu của tệp.
    signature = {".pdf": b"%PDF-", ".docx": b"PK\x03\x04"}.get(suffix)
    if signature and signature not in raw[:1024]:
        raise ValueError("Nội dung tệp không đúng với phần mở rộng.")
    if suffix in (".txt", ".md"):
        for encoding in ("utf-8-sig", "utf-16", "cp1258"):
            try:
                return raw.decode(encoding)
            except UnicodeDecodeError:
                continue
        raise ValueError("Không đọc được bảng mã của tệp văn bản.")
    if suffix == ".pdf":
        from pypdf import PdfReader

        reader = PdfReader(BytesIO(raw))
        if len(reader.pages) > MAX_PAGES:
            raise ValueError(f"Tệp PDF dài hơn {MAX_PAGES} trang. Hãy tách thành nhiều tệp.")
        return "\n\n".join((page.extract_text() or "") for page in reader.pages)
    if suffix == ".docx":
        from docx import Document

        check_zip(raw)
        document = Document(BytesIO(raw))
        return "\n\n".join(paragraph.text for paragraph in document.paragraphs)
    raise ValueError("Chỉ nhận tệp .pdf, .docx, .txt hoặc .md.")


def to_out(db: Session, document: CourseDocument) -> DocumentOut:
    chunks = db.scalar(select(func.count()).select_from(DocumentChunk).where(DocumentChunk.document_id == document.id))
    return DocumentOut(
        id=document.id,
        filename=document.filename,
        char_count=document.char_count,
        chunk_count=chunks or 0,
        created_at=document.created_at,
    )


def course_context(db: Session, course_id: Id, query: str, top_k: int = 4) -> list[str]:
    chunks = db.scalars(
        select(DocumentChunk.content).where(DocumentChunk.course_id == course_id).order_by(DocumentChunk.id)
    ).all()
    return [chunks[index] for index in rank(query, list(chunks), top_k)]


@router.get("/ai/status", response_model=AIStatus)
def ai_status(user: User = Depends(get_current_user)):
    config = ai.settings()
    if not config.enabled:
        return AIStatus(enabled=False, provider=None, model=None)
    return AIStatus(enabled=True, provider=config.provider, model=config.model)


@router.get("/courses/{course_id}/documents", response_model=Page[DocumentOut])
def list_documents(course_id: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    owned_course(course_id, user, db)
    documents = db.scalars(
        select(CourseDocument).where(CourseDocument.course_id == course_id).order_by(CourseDocument.id.desc())
    ).all()
    return whole([to_out(db, document) for document in documents])


@router.post("/courses/{course_id}/documents", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
def upload_document(
    course_id: Id,
    file: UploadFile = File(...),
    user: User = Depends(teacher_only),
    db: Session = Depends(get_db),
):
    owned_course(course_id, user, db)
    raw = read_limited(file, MAX_BYTES)
    filename = Path(file.filename or "tai-lieu").name[:255]
    try:
        text = extract_text(filename, raw)
    except ValueError as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(error))
    except Exception:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Không đọc được nội dung tệp.")
    text = text.replace("\x00", "").strip()[:MAX_CHARS]
    if len(text) < 50:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "Tệp gần như không có chữ. Nếu là PDF chụp ảnh, hãy dùng bản có thể chọn chữ.",
        )
    document = CourseDocument(course_id=course_id, filename=filename, char_count=len(text))
    document.chunks = [
        DocumentChunk(course_id=course_id, position=index, content=chunk)
        for index, chunk in enumerate(chunk_text(text))
    ]
    db.add(document)
    db.commit()
    db.refresh(document)
    return to_out(db, document)


@router.delete("/documents/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(document_id: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    document = db.get(CourseDocument, document_id)
    if document is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy tài liệu")
    owned_course(document.course_id, user, db)
    audit.record(db, user, "document_deleted", "course", document.course_id, filename=document.filename)
    db.delete(document)
    db.commit()


@router.post("/courses/{course_id}/questions/generate", response_model=Page[QuestionIn])
def generate(course_id: Id, data: GenerateRequest, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    """AI soạn bản nháp từ tài liệu; giảng viên sửa và bấm lưu từng câu, không lưu tự động."""
    course = owned_course(course_id, user, db)
    if not ai.enabled():
        raise HTTPException(status.HTTP_409_CONFLICT, "Chưa cấu hình AI. Xem hướng dẫn trong README để bật.")
    ratelimit.ai_requests.check(db, str(user.id))
    ratelimit.ai_requests.hit(db, str(user.id))
    context = course_context(db, course_id, f"{data.chapter} {data.topic}", top_k=6)
    if not context:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Học phần chưa có tài liệu phù hợp. Hãy tải tài liệu lên trước."
        )
    course_name = course.name
    db.commit()  # trả kết nối trước khi chờ AI, có thể mất cả phút
    try:
        raw = ai.generate_questions(
            course_name, data.chapter, data.topic, data.kind, data.difficulty, data.count, context
        )
    except ai.AIError as error:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(error))
    drafts = []
    for item in raw:
        try:
            draft = QuestionIn(
                kind=data.kind,
                chapter=data.chapter,
                difficulty=data.difficulty,
                content=str(item.get("content", "")).strip(),
                explanation=str(item.get("explanation", "")).strip(),
                rubric=str(item.get("rubric", "")).strip(),
                choices=[
                    ChoiceIn(content=str(c.get("content", "")).strip(), is_correct=bool(c.get("is_correct")))
                    for c in (item.get("choices") or [])
                    if isinstance(c, dict) and str(c.get("content", "")).strip()
                ][:8],
            )
            validate(draft)
            drafts.append(draft)
        except Exception:
            continue
    if not drafts:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "AI chưa soạn được câu hợp lệ. Thử lại hoặc đổi chủ đề.")
    return whole(drafts)
