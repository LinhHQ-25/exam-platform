"""Đọc tệp tải lên một cách an toàn."""

import zipfile
from io import BytesIO

from fastapi import HTTPException, UploadFile, status

MAX_UNPACKED = 120 * 1024 * 1024
MAX_ENTRIES = 5000


def read_limited(file: UploadFile, limit: int) -> bytes:
    """Đọc tối đa `limit` byte; tệp lớn hơn bị từ chối mà không nạp hết vào bộ nhớ."""
    raw = file.file.read(limit + 1)
    if len(raw) > limit:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, f"Tệp lớn hơn {limit // (1024 * 1024)} MB.")
    return raw


def check_zip(raw: bytes) -> None:
    """.docx và .xlsx là tệp nén: chặn loại nén rất nhỏ nhưng bung ra hàng GB."""
    try:
        with zipfile.ZipFile(BytesIO(raw)) as archive:
            entries = archive.infolist()
    except zipfile.BadZipFile as error:
        raise ValueError("Tệp bị hỏng hoặc không đúng định dạng.") from error
    if len(entries) > MAX_ENTRIES or sum(entry.file_size for entry in entries) > MAX_UNPACKED:
        raise ValueError("Tệp có nội dung bung ra quá lớn.")
