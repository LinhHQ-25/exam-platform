"""Ghi nhật ký thao tác quan trọng trong cùng giao dịch với thao tác đó."""

from decimal import Decimal

from sqlalchemy.orm import Session

from app.context import client_ip
from app.models import AuditLog, User
from app.timeutil import now


def plain(value):
    return str(value) if isinstance(value, Decimal) else value


def record(db: Session, actor: User | None, action: str, entity: str = "", entity_id: int | None = None, **detail) -> None:
    db.add(
        AuditLog(
            at=now(),
            actor_id=actor.id if actor else None,
            action=action,
            entity=entity,
            entity_id=entity_id,
            detail={key: plain(value) for key, value in detail.items()},
            ip=client_ip.get(),
        )
    )
