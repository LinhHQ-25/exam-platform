"""Thông tin của yêu cầu đang xử lý, đặt một lần ở middleware để mọi nơi đọc được."""

from contextvars import ContextVar

client_ip: ContextVar[str] = ContextVar("client_ip", default="")
user_agent: ContextVar[str] = ContextVar("user_agent", default="")
request_id: ContextVar[str] = ContextVar("request_id", default="")
