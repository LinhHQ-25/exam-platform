from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: Literal["teacher", "student"] = "student"
    teacher_code: str | None = None


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str
    role: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


SUBJECT_IDS = Literal["toan", "ngu-van", "tieng-anh", "vat-li", "hoa-hoc", "sinh-hoc", "lich-su", "tin-hoc"]


class ClassCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    subject_id: SUBJECT_IDS
    grade: int = Field(ge=1, le=12)
    school_year: str = Field(pattern=r"^\d{4}-\d{4}$")


class ClassUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    subject_id: SUBJECT_IDS | None = None
    grade: int | None = Field(default=None, ge=1, le=12)
    school_year: str | None = Field(default=None, pattern=r"^\d{4}-\d{4}$")


class JoinRequest(BaseModel):
    code: str = Field(min_length=4, max_length=10)


class MemberResponse(BaseModel):
    id: int
    full_name: str
    email: str | None = None
    joined_at: datetime


class ClassSummary(BaseModel):
    id: int
    name: str
    subject_id: str
    grade: int
    school_year: str
    teacher_name: str
    student_count: int
    code: str | None = None
    created_at: datetime


class ClassDetail(ClassSummary):
    members: list[MemberResponse]
