"""Nạp đề mẫu vào database lần đầu. Sau đó database là nguồn duy nhất: sửa đề trong database, không sửa tệp này."""

import json
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import SampleSet

FILE = Path(__file__).resolve().parent / "data" / "de-mau.json"


def seed(db: Session) -> int:
    if db.scalar(select(func.count()).select_from(SampleSet)):
        return 0
    sets = json.loads(FILE.read_text(encoding="utf-8"))
    db.add_all(SampleSet(position=position, **item) for position, item in enumerate(sets))
    db.commit()
    return len(sets)
