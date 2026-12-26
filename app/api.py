"""Quy ước chung cho mọi đường dẫn API: danh sách, phân trang, dữ liệu vào và lỗi.

- Danh sách luôn là {"items": [...], "total": n}. Danh sách có thể dài thì nhận offset và limit.
- Lỗi luôn theo RFC 9457 (application/problem+json), cùng một hình dạng từ lỗi nhập sai tới lỗi máy chủ.
- Dữ liệu vào có trường lạ hoặc ký tự không lưu được thì bị từ chối, không lặng lẽ bỏ qua.
"""

import logging
import random
from datetime import datetime
from typing import Annotated, Any, Generic, TypeVar

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import AfterValidator, AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints, field_validator
from sqlalchemy import Select, func, select
from sqlalchemy.exc import DataError, OperationalError
from sqlalchemy.exc import TimeoutError as PoolTimeout
from sqlalchemy.orm import Session

from app.context import request_id

log = logging.getLogger("exam.api")
Item = TypeVar("Item")
MAX_ID = 2**31 - 1

# Khoá chính của PostgreSQL là số nguyên 32 bit; số lớn hơn phải là lỗi nhập sai, không phải lỗi máy chủ.
Id = Annotated[int, Field(ge=1, le=MAX_ID)]


def sensible(value: datetime) -> datetime:
    if not 2000 <= value.year <= 2100:
        raise ValueError("Năm phải từ 2000 đến 2100.")
    return value


# Thời điểm phải kèm múi giờ; thiếu thì không biết là giờ Việt Nam hay giờ quốc tế nên từ chối, không đoán.
Moment = Annotated[AwareDatetime, AfterValidator(sensible)]


def Words(shortest: int, longest: int):  # noqa: N802  (dùng như một kiểu)
    """Chữ do người dùng nhập, bỏ khoảng trắng hai đầu trước khi đếm, nên ô chỉ gõ dấu cách bị coi là trống."""
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=shortest, max_length=longest)]


class Input(BaseModel):
    """Lớp cha của mọi dữ liệu do bên gọi gửi lên."""

    model_config = ConfigDict(extra="forbid")

    @field_validator("*", mode="before")
    @classmethod
    def storable(cls, value: Any) -> Any:
        if isinstance(value, str) and "\x00" in value:
            raise ValueError("Có ký tự không hợp lệ.")
        return value


# ---------- Danh sách ----------


class Page(BaseModel, Generic[Item]):
    items: list[Item]
    total: int


class Paging:
    def __init__(
        self,
        offset: int = Query(default=0, ge=0, le=MAX_ID, description="Bỏ qua bao nhiêu mục đầu"),
        limit: int = Query(default=50, ge=1, le=500, description="Số mục nhiều nhất trong một lần"),
    ) -> None:
        self.offset, self.limit = offset, limit


def whole(items: list) -> dict:
    """Danh sách ngắn, trả hết trong một lần."""
    return {"items": items, "total": len(items)}


def paginate(db: Session, query: Select, paging: Paging) -> tuple[list, int]:
    total = db.scalar(select(func.count()).select_from(query.order_by(None).subquery())) or 0
    return list(db.scalars(query.offset(paging.offset).limit(paging.limit)).all()), total


# ---------- Lỗi ----------


class FieldError(BaseModel):
    field: str = Field(description="Đường dẫn tới ô sai, ví dụ items.0.points")
    message: str


class Problem(BaseModel):
    """Lỗi theo RFC 9457."""

    type: str = "about:blank"
    title: str
    status: int
    detail: str = Field(description="Câu giải thích để hiện cho người dùng")
    code: str = Field(description="Mã cố định để chương trình xử lý")
    errors: list[FieldError] = []
    request_id: str = Field(description="Mã để tra trong nhật ký máy chủ")


KINDS = {
    400: ("bad_request", "Yêu cầu không hợp lệ"),
    401: ("unauthenticated", "Chưa đăng nhập"),
    403: ("forbidden", "Không có quyền"),
    404: ("not_found", "Không tìm thấy"),
    405: ("method_not_allowed", "Không hỗ trợ thao tác này"),
    408: ("too_slow", "Gửi nội dung quá chậm"),
    409: ("conflict", "Không thực hiện được ở trạng thái hiện tại"),
    413: ("too_large", "Nội dung quá lớn"),
    422: ("invalid_input", "Dữ liệu chưa hợp lệ"),
    429: ("too_many_requests", "Thao tác quá nhanh"),
    500: ("server_error", "Lỗi máy chủ"),
    502: ("upstream_error", "Dịch vụ bên ngoài lỗi"),
    503: ("overloaded", "Máy chủ đang bận"),
}
TITLES_ONLY = {404: "Không tìm thấy đường dẫn này.", 405: "Đường dẫn này không hỗ trợ thao tác vừa gọi."}


class CodedError(HTTPException):
    """Lỗi mà giao diện phải xử lý riêng, nên có mã khác với mã chung của trạng thái HTTP."""

    def __init__(self, status: int, code: str, detail: str) -> None:
        super().__init__(status, detail)
        self.code = code


class InvalidInput(HTTPException):
    """Lỗi 422 kèm danh sách chỗ sai."""

    def __init__(self, detail: str, errors: list[FieldError]) -> None:
        super().__init__(422, detail)
        self.errors = errors


def problem(
    status: int,
    detail: str,
    errors: list[FieldError] | None = None,
    headers: dict[str, str] | None = None,
    code: str | None = None,
) -> JSONResponse:
    common, title = KINDS.get(status, ("error", "Lỗi"))
    body = Problem(
        title=title, status=status, detail=detail, code=code or common, errors=errors or [], request_id=request_id.get()
    )
    return JSONResponse(body.model_dump(), status, headers, media_type="application/problem+json")


def busy(detail: str = "Máy chủ đang nhận quá nhiều yêu cầu. Trang sẽ tự thử lại sau vài giây.") -> JSONResponse:
    # Số giây ngẫu nhiên để các máy không cùng quay lại một lúc.
    return problem(503, detail, headers={"Retry-After": str(random.randint(2, 6))})


MESSAGES = {
    "missing": "Chưa điền thông tin này.",
    "extra_forbidden": "Trường này không có trong API.",
    "string_too_short": "Cần ít nhất {min_length} ký tự.",
    "string_too_long": "Dài quá {max_length} ký tự.",
    "too_short": "Cần ít nhất {min_length} mục.",
    "too_long": "Nhiều nhất {max_length} mục.",
    "greater_than_equal": "Phải từ {ge} trở lên.",
    "greater_than": "Phải lớn hơn {gt}.",
    "less_than_equal": "Không được quá {le}.",
    "less_than": "Phải nhỏ hơn {lt}.",
    "decimal_max_places": "Nhiều nhất {decimal_places} chữ số thập phân.",
    "string_pattern_mismatch": "Chưa đúng định dạng.",
    "literal_error": "Giá trị không nằm trong các lựa chọn cho phép.",
    "timezone_aware": "Thời gian phải kèm múi giờ.",
    "json_invalid": "Nội dung gửi lên không phải JSON hợp lệ.",
}


def field_errors(exc: RequestValidationError) -> list[FieldError]:
    errors = []
    for item in exc.errors():
        place = [str(part) for part in item["loc"] if part not in ("body", "query", "path")]
        kind, context = item["type"], item.get("ctx") or {}
        if kind in MESSAGES:
            message = MESSAGES[kind].format(**context)
        elif kind == "value_error" and "email" in item["msg"]:
            message = "Email chưa đúng định dạng."
        elif kind == "value_error" and context.get("error"):
            message = str(context["error"])
        else:
            message = "Giá trị này chưa hợp lệ."
        errors.append(FieldError(field=".".join(place), message=message))
    return errors


async def on_http_error(request: Request, exc: HTTPException) -> JSONResponse:
    plain = not isinstance(exc.detail, str) or exc.detail in ("Not Found", "Method Not Allowed")
    detail = TITLES_ONLY.get(exc.status_code, "Yêu cầu không thực hiện được.") if plain else exc.detail
    return problem(exc.status_code, detail, getattr(exc, "errors", None), exc.headers, getattr(exc, "code", None))


async def on_invalid_input(request: Request, exc: RequestValidationError) -> JSONResponse:
    return problem(422, "Kiểm tra lại các ô được đánh dấu.", field_errors(exc))


async def on_data_error(request: Request, exc: DataError) -> JSONResponse:
    """Database từ chối giá trị, ví dụ mã số vượt quá kiểu số nguyên: lỗi của bên gọi."""
    log.warning("Database từ chối dữ liệu (%s): %s", request_id.get(), type(exc.orig).__name__)
    return problem(422, "Giá trị gửi lên nằm ngoài phạm vi cho phép.")


async def on_database_down(request: Request, exc: Exception) -> JSONResponse:
    log.error("Không dùng được database (%s): %s", request_id.get(), type(exc).__name__)
    return busy("Máy chủ tạm thời không lấy được dữ liệu. Thử lại sau vài giây.")


ERRORS: dict[int | str, dict[str, Any]] = {
    code: {
        "model": Problem,
        "description": title,
        "content": {"application/problem+json": {"schema": {"$ref": "#/components/schemas/Problem"}}},
    }
    for code, (_, title) in KINDS.items()
    if code in (401, 403, 404, 409, 422, 429, 503)
}


def install(app: FastAPI) -> None:
    app.add_exception_handler(RequestValidationError, on_invalid_input)
    app.add_exception_handler(DataError, on_data_error)
    app.add_exception_handler(OperationalError, on_database_down)
    app.add_exception_handler(PoolTimeout, on_database_down)
