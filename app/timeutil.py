from datetime import datetime, timezone


def now() -> datetime:
    return datetime.now(timezone.utc)


def aware(value: datetime) -> datetime:
    """SQLite trả về thời gian không kèm múi giờ; mọi thời gian trong hệ thống đều là UTC."""
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)
