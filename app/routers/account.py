"""Phần tự quản của chủ tài khoản: xác nhận và đổi email, xác thực hai lớp, tải dữ liệu, đóng tài khoản."""

import json
import os
import secrets

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, lazyload

from app import audit, email_codes, mailer, ratelimit, second_factor, totp
from app.context import client_ip
from app.database import get_db
from app.grading import details_visible, score10, total_points
from app.models import (
    Attempt,
    ClassMember,
    Classroom,
    Course,
    EmailCode,
    PasswordReset,
    PracticeRecord,
    Question,
    QuickTest,
    SecondFactor,
    TeacherRequest,
    User,
    UserSession,
)
from app.routers.attempts import NEUTRAL_EVENTS
from app.schemas import (
    CloseAccountIn,
    ConfirmCodeIn,
    EmailChangeIn,
    PasswordOnly,
    RecoveryCodes,
    SecondFactorCode,
    SecondFactorOff,
    SecondFactorSetup,
    SecondFactorStatus,
    TeacherCodeIn,
    UserResponse,
)
from app.security import (
    clear_cookie,
    close_other_sessions,
    get_current_session,
    get_current_user,
    hash_password,
    hash_token,
    require_role,
    verify_password,
)
from app.timeutil import aware, now

router = APIRouter(prefix="/account", tags=["Tài khoản"])


def check_password(db: Session, user: User, password: str) -> None:
    """Thao tác nhạy cảm phải nhập lại mật khẩu, để người mượn máy không làm thay được."""
    key = f"nhap-lai|{user.id}"
    ratelimit.login_failures.check(db, key)
    if not verify_password(password, user.password_hash):
        ratelimit.login_failures.hit(db, key)
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Mật khẩu không đúng")


# ---------- Email ----------


@router.post("/email/verify", status_code=status.HTTP_204_NO_CONTENT)
def send_code(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Gửi mã tới email đang dùng, cho tài khoản có từ trước khi máy chủ bật gửi thư."""
    if not mailer.enabled():
        raise HTTPException(status.HTTP_409_CONFLICT, "Máy chủ chưa bật gửi thư nên chưa xác nhận email được.")
    if user.email_verified_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Email này đã được xác nhận.")
    if not email_codes.send(db, user, "verify", user.email):
        raise ratelimit.refuse(ratelimit.codes_by_email.wait(db, user.email))


@router.post("/email", response_model=UserResponse)
def change_email(data: EmailChangeIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Có gửi thư thì chỉ đổi sau khi nhập mã gửi tới địa chỉ mới (/account/email/confirm); không thì đổi ngay."""
    check_password(db, user, data.password)
    email = data.email.lower()
    if email == user.email:
        raise HTTPException(status.HTTP_409_CONFLICT, "Đây là email bạn đang dùng.")
    if mailer.enabled():
        # Không nói địa chỉ mới đã có người dùng hay chưa; nếu có thì bước nhập mã sẽ từ chối.
        if not email_codes.send(db, user, "change", email):
            raise ratelimit.refuse(ratelimit.codes_by_email.wait(db, email))
        return user
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email đã được đăng ký")
    use_email(db, user, email, verified=False)
    return user


def use_email(db: Session, user: User, email: str, verified: bool) -> None:
    before = user.email
    user.email = email
    user.email_verified_at = now() if verified else None
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Email đã được đăng ký") from None
    if before != email:
        # Mã và đường dẫn đặt lại mật khẩu gắn với hộp thư cũ không còn dùng được.
        db.execute(delete(PasswordReset).where(PasswordReset.user_id == user.id))
        db.execute(delete(EmailCode).where(EmailCode.user_id == user.id))
    audit.record(db, user, "email_changed" if before != email else "email_verified", "user", user.id, old=before, new=email)
    db.commit()
    if before != email and mailer.enabled():
        mailer.send(
            before,
            "Email tài khoản Exam Platform đã đổi",
            f"Chào {user.full_name},\n\nTài khoản của bạn vừa chuyển sang một địa chỉ email khác. Nếu không phải bạn làm, hãy báo ngay cho quản trị viên.\n",
        )


@router.post("/email/confirm", response_model=UserResponse)
def confirm_email(data: ConfirmCodeIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Nhập mã để xác nhận email đang dùng, hoặc để chuyển sang địa chỉ mới."""
    use_email(db, user, email_codes.accept(db, user, data.purpose, data.code), verified=True)
    return user


# ---------- Mã giảng viên ----------


@router.post("/teacher-code", response_model=UserResponse)
def use_teacher_code(data: TeacherCodeIn, user: User = Depends(require_role("tutor")), db: Session = Depends(get_db)):
    """Người đăng ký khi chưa có mã, sau đó được khoa cấp mã thì nhập vào đây, không phải tạo tài khoản mới."""
    ip = client_ip.get()
    ratelimit.teacher_code_failures.check(db, ip)
    expected = os.environ.get("TEACHER_CODE", "")
    if not expected or not secrets.compare_digest(data.code.encode(), expected.encode()):
        ratelimit.teacher_code_failures.hit(db, ip)
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Mã giảng viên không đúng")
    user.role = "teacher"
    # Yêu cầu đang chờ duyệt không còn cần nữa; giấy tờ đã gửi xoá luôn.
    db.execute(delete(TeacherRequest).where(TeacherRequest.user_id == user.id, TeacherRequest.status == "open"))
    audit.record(db, user, "teacher_code_used", "user", user.id)
    db.commit()
    return user


# ---------- Xác thực hai lớp ----------


@router.get("/second-factor", response_model=SecondFactorStatus)
def second_factor_status(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    row = db.get(SecondFactor, user.id)
    on = row is not None and row.confirmed_at is not None
    return SecondFactorStatus(enabled=on, since=row.confirmed_at if on else None, recovery_left=len(row.recovery) if on else 0)


@router.post("/second-factor/setup", response_model=SecondFactorSetup)
def set_up(data: PasswordOnly, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Tạo khoá mới để quét. Chưa bật cho tới khi nhập đúng một mã, nên quét hỏng cũng không bị khoá ngoài."""
    check_password(db, user, data.password)
    row = db.get(SecondFactor, user.id)
    if row is not None and row.confirmed_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Xác thực hai lớp đang bật rồi.")
    salt = totp.new_salt()
    if row is None:
        db.add(SecondFactor(user_id=user.id, salt=salt, last_step=0, recovery=[]))
    else:
        row.salt, row.last_step = salt, 0
    db.commit()
    return SecondFactorSetup(secret=totp.readable(salt), link=totp.link(salt, user.email))


@router.post("/second-factor/confirm", response_model=RecoveryCodes)
def turn_on(
    data: SecondFactorCode, session: UserSession = Depends(get_current_session), db: Session = Depends(get_db)
):
    user = session.user
    row = db.scalar(select(SecondFactor).where(SecondFactor.user_id == user.id).with_for_update())
    if row is None or row.confirmed_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Bấm Bật xác thực hai lớp để lấy mã QR trước.")
    ratelimit.second_factor_failures.check(db, str(user.id))
    step = totp.match(row.salt, totp.tidy(data.code), row.last_step)
    if step is None:
        db.rollback()
        ratelimit.second_factor_failures.hit(db, str(user.id))
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Mã chưa đúng. Kiểm tra giờ trên điện thoại rồi nhập mã mới nhất.")
    codes = totp.new_recovery_codes()
    row.confirmed_at, row.last_step = now(), step
    row.recovery = [hash_token(f"khoi-phuc|{code}") for code in codes]
    closed = close_other_sessions(db, user, keep=session.id)
    audit.record(db, user, "second_factor_on", "user", user.id, sessions_closed=closed)
    db.commit()
    return RecoveryCodes(codes=codes)


@router.post("/second-factor/disable", status_code=status.HTTP_204_NO_CONTENT)
def turn_off(data: SecondFactorOff, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    check_password(db, user, data.password)
    factor = second_factor.active(db, user)
    if factor is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Xác thực hai lớp đang tắt.")
    second_factor.require(db, user, data.code or " ")
    db.execute(delete(SecondFactor).where(SecondFactor.user_id == user.id))
    audit.record(db, user, "second_factor_off", "user", user.id)
    db.commit()


# ---------- Dữ liệu cá nhân ----------


def taken_attempts(db: Session, user: User) -> list[Attempt]:
    return list(
        db.scalars(
            select(Attempt)
            .options(joinedload(Attempt.assignment), lazyload(Attempt.answers), lazyload(Attempt.events))
            .where(Attempt.student_id == user.id)
            .order_by(Attempt.id)
        )
    )


@router.get("/data", response_class=Response)
def my_data(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Bản sao những dữ liệu cá nhân hệ thống đang giữ về người dùng, dạng JSON."""

    def moment(value) -> str | None:
        return aware(value).isoformat() if value else None

    sessions = db.scalars(select(UserSession).where(UserSession.user_id == user.id).order_by(UserSession.id))
    classes = db.execute(
        select(Classroom.name, ClassMember.joined_at)
        .join(ClassMember, ClassMember.class_id == Classroom.id)
        .where(ClassMember.student_id == user.id)
    )
    attempts = []
    for attempt in taken_attempts(db, user):
        shown = details_visible(attempt.assignment) and attempt.scored_at is not None
        value = score10(attempt.score, total_points(attempt.assignment)) if shown else None
        attempts.append(
            {
                "bai": attempt.assignment.title,
                "lop": attempt.assignment.classroom.name,
                "bat_dau": moment(attempt.started_at),
                "nop_luc": moment(attempt.submitted_at),
                "diem_thang_10": str(value) if value is not None else None,
                "so_lan_canh_bao": sum(event.kind not in NEUTRAL_EVENTS for event in attempt.events),
                "so_anh_bai_viet_tay": sum(answer.photo_count for answer in attempt.answers),
            }
        )
    studied = db.execute(
        select(Course.name, func.count(), func.count().filter(PracticeRecord.last_right.is_(True)), func.sum(PracticeRecord.seen))
        .join(Question, Question.id == PracticeRecord.question_id)
        .join(Course, Course.id == Question.course_id)
        .where(PracticeRecord.student_id == user.id)
        .group_by(Course.id, Course.name)
        .order_by(Course.name)
    )
    requests = db.scalars(select(TeacherRequest).where(TeacherRequest.user_id == user.id).order_by(TeacherRequest.id))
    data = {
        "xuat_luc": moment(now()),
        "tai_khoan": {
            "ho_ten": user.full_name,
            "email": user.email,
            "email_xac_nhan_luc": moment(user.email_verified_at),
            "vai_tro": user.role,
            "ma_so_sinh_vien": user.student_code,
            "tao_luc": moment(user.created_at),
        },
        "thiet_bi_dang_nhap": [
            {"trinh_duyet": row.user_agent, "dia_chi_ip": row.ip, "dang_nhap_luc": moment(row.created_at), "dung_lan_cuoi": moment(row.last_seen_at)}
            for row in sessions
        ],
        "lop_dang_hoc": [{"ten": name, "vao_luc": moment(joined)} for name, joined in classes],
        "bai_da_lam": attempts,
        "on_tap": [{"hoc_phan": name, "so_cau": total, "lan_cuoi_dung": right, "so_luot": seen} for name, total, right, seen in studied],
        "lop_phu_trach": list(db.scalars(select(Classroom.name).where(Classroom.teacher_id == user.id))),
        "hoc_phan": list(db.scalars(select(Course.name).where(Course.teacher_id == user.id))),
        "bai_kiem_tra_nhanh": list(db.scalars(select(QuickTest.title).where(QuickTest.owner_id == user.id))),
        "yeu_cau_xac_nhan_giang_vien": [
            {"noi_cong_tac": row.workplace, "gui_luc": moment(row.created_at), "ket_qua": row.status} for row in requests
        ],
    }
    audit.record(db, user, "data_exported", "user", user.id)
    db.commit()
    return Response(
        json.dumps(data, ensure_ascii=False, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": 'attachment; filename="du-lieu-cua-toi.json"'},
    )


@router.post("/close", status_code=status.HTTP_204_NO_CONTENT)
def close_account(
    data: CloseAccountIn, request: Request, response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """Đóng tài khoản. Sinh viên đã nộp bài thì tên, mã số và điểm vẫn nằm trong sổ điểm của lớp;
    mọi thứ khác bị xoá. Người chưa có bài nộp nào thì xoá hẳn."""
    check_password(db, user, data.password)
    second_factor.require(db, user, data.code)
    if user.role == "admin":
        raise HTTPException(status.HTTP_409_CONFLICT, "Tài khoản quản trị viên chỉ khoá được từ máy chủ.")
    teaching = db.scalar(select(func.count()).select_from(Classroom).where(Classroom.teacher_id == user.id))
    if teaching:
        raise HTTPException(
            status.HTTP_409_CONFLICT, f"Bạn còn phụ trách {teaching} lớp. Xuất bảng điểm và xoá các lớp đó trước khi đóng tài khoản."
        )
    user_id = user.id
    kept = db.scalar(select(func.count()).select_from(Attempt).where(Attempt.student_id == user.id)) or 0
    audit.record(db, None, "account_closed", "user", user_id, role=user.role, attempts_kept=kept)
    if kept:
        for model in (UserSession, PasswordReset, EmailCode, SecondFactor):
            db.execute(delete(model).where(model.user_id == user_id))
        db.execute(delete(PracticeRecord).where(PracticeRecord.student_id == user_id))
        user.email = f"da-dong-{user_id}@khong-dung.invalid"
        user.email_verified_at = None
        user.password_hash = hash_password(secrets.token_urlsafe(32))
        user.locked_at = now()
    else:
        for course in db.scalars(select(Course).where(Course.teacher_id == user_id)):
            db.delete(course)
        db.flush()
        db.execute(delete(User).where(User.id == user_id))
    db.commit()
    clear_cookie(response, request)
