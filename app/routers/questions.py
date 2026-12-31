from io import BytesIO

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile, status
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app import audit, pictures
from app.api import FieldError, Id, InvalidInput, Page, Paging, paginate, whole
from app.access import owned_course, owned_question
from app.database import get_db
from app.grading import regrade_question
from app.models import Answer, Choice, ExamQuestion, Question, User
from app.schemas import ChapterCount, ChoiceIn, ImportResult, QuestionFigures, QuestionIn, QuestionKind, QuestionOut, QuestionsIn
from app.security import require_role
from app.uploads import check_zip, read_limited

router = APIRouter(tags=["Ngân hàng câu hỏi"])
teacher_only = require_role("teacher")

KIND_LABELS = {"single": "Một đáp án", "multiple": "Nhiều đáp án", "essay": "Tự luận"}
DIFFICULTY_LABELS = {1: "Dễ", 2: "Trung bình", 3: "Khó"}
LETTERS = "ABCDEFGH"


def validate(data: QuestionIn) -> list[ChoiceIn]:
    """Trả về danh sách phương án đã làm sạch, hoặc báo lỗi rõ ràng cho giảng viên sửa."""
    choices = [ChoiceIn(id=c.id, content=c.content.strip(), is_correct=c.is_correct) for c in data.choices]
    choices = [c for c in choices if c.content]
    if data.kind == "essay":
        return []
    if len(choices) < 2:
        raise ValueError("Câu trắc nghiệm cần ít nhất 2 phương án.")
    correct = sum(c.is_correct for c in choices)
    if data.kind == "single" and correct != 1:
        raise ValueError("Câu một đáp án phải có đúng 1 đáp án đúng.")
    if data.kind == "multiple" and correct < 1:
        raise ValueError("Câu nhiều đáp án cần ít nhất 1 đáp án đúng.")
    if len({c.content.lower() for c in choices}) != len(choices):
        raise ValueError("Có hai phương án trùng nội dung.")
    return choices


def checked(data: QuestionIn) -> list[ChoiceIn]:
    try:
        return validate(data)
    except ValueError as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(error))


def apply(question: Question, data: QuestionIn, choices: list[ChoiceIn]) -> None:
    question.kind = data.kind
    question.chapter = data.chapter
    question.difficulty = data.difficulty
    question.content = data.content
    question.explanation = data.explanation
    question.rubric = data.rubric if data.kind == "essay" else ""
    question.images = list(dict.fromkeys(data.images))
    if data.practice is not None:
        question.practice = data.practice
    if data.kind == "essay":
        question.practice = False  # tự luận không tự chấm được nên không vào kho ôn tập
    merge_choices(question, choices)


def merge_choices(question: Question, choices: list[ChoiceIn]) -> None:
    """Sửa tại chỗ các phương án đã có để giữ nguyên id, vì bài làm lưu lựa chọn theo id."""
    old = list(question.choices)
    by_id = {choice.id: choice for choice in old}
    by_content = {choice.content.strip().lower(): choice for choice in old}
    used: set[int] = set()
    rows: list[Choice | None] = []
    for choice in choices:
        match = by_id.get(choice.id) if choice.id is not None else by_content.get(choice.content.lower())
        if match is not None and match.id in used:
            match = None
        if match is not None:
            used.add(match.id)
        rows.append(match)
    if all(choice.id is None for choice in choices):
        # Bên gọi không gửi id: phương án đổi nội dung được ghép theo thứ tự còn lại.
        spare = [choice for choice in old if choice.id not in used]
        rows = [row if row is not None else (spare.pop(0) if spare else None) for row in rows]
    merged = []
    for index, (row, choice) in enumerate(zip(rows, choices)):
        row = row or Choice()
        row.position, row.content, row.is_correct = index, choice.content, choice.is_correct
        merged.append(row)
    question.choices = merged


def usage(db: Session, question_ids: list[int]) -> dict[int, int]:
    if not question_ids:
        return {}
    rows = db.execute(
        select(ExamQuestion.question_id, func.count())
        .where(ExamQuestion.question_id.in_(question_ids))
        .group_by(ExamQuestion.question_id)
    ).all()
    return dict(rows)


def to_out(question: Question, used: int = 0) -> QuestionOut:
    out = QuestionOut.model_validate(question)
    out.used_in_exams = used
    return out


@router.get("/courses/{course_id}/questions", response_model=Page[QuestionOut])
def list_questions(
    course_id: Id,
    q: str = "",
    chapter: str | None = None,
    difficulty: int | None = Query(default=None, ge=1, le=3),
    kind: QuestionKind | None = None,
    archived: bool = False,
    practice: bool | None = Query(default=None, description="Chỉ lấy câu đang (hoặc không) cho ôn"),
    paging: Paging = Depends(),
    user: User = Depends(teacher_only),
    db: Session = Depends(get_db),
):
    owned_course(course_id, user, db)
    conditions = [Question.course_id == course_id, Question.archived.is_(archived)]
    if practice is not None:
        conditions.append(Question.practice.is_(practice))
    if q.strip():
        text = q.strip()[:200]
        conditions.append(
            or_(Question.content.icontains(text, autoescape=True), Question.chapter.icontains(text, autoescape=True))
        )
    if chapter is not None:
        conditions.append(Question.chapter == chapter)
    if difficulty is not None:
        conditions.append(Question.difficulty == difficulty)
    if kind:
        conditions.append(Question.kind == kind)
    questions, total = paginate(db, select(Question).where(*conditions).order_by(Question.id.desc()), paging)
    used = usage(db, [question.id for question in questions])
    return {"items": [to_out(question, used.get(question.id, 0)) for question in questions], "total": total}


@router.get("/courses/{course_id}/chapters", response_model=Page[str])
def list_chapters(course_id: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    owned_course(course_id, user, db)
    rows = db.scalars(
        select(Question.chapter)
        .where(Question.course_id == course_id, Question.archived.is_(False), Question.chapter != "")
        .distinct()
        .order_by(Question.chapter)
    ).all()
    return whole(list(rows))


@router.get("/courses/{course_id}/question-figures", response_model=QuestionFigures)
def question_figures(course_id: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    """Ngân hàng có bao nhiêu câu theo từng loại, độ khó và chương, đếm trong database nên bao nhiêu câu cũng nhanh."""
    owned_course(course_id, user, db)

    def grouped(column) -> dict:
        query = select(column, func.count()).where(Question.course_id == course_id, Question.archived.is_(False)).group_by(column)
        return dict(db.execute(query).all())

    kinds, levels = grouped(Question.kind), grouped(Question.difficulty)
    return QuestionFigures(
        total=sum(kinds.values()),
        kinds=[kinds.get(kind, 0) for kind in KIND_LABELS],
        difficulties=[levels.get(level, 0) for level in DIFFICULTY_LABELS],
        chapters=[ChapterCount(chapter=name, count=number) for name, number in sorted(grouped(Question.chapter).items())],
    )


@router.post("/courses/{course_id}/questions", response_model=QuestionOut, status_code=status.HTTP_201_CREATED)
def create_question(
    course_id: Id, data: QuestionIn, user: User = Depends(teacher_only), db: Session = Depends(get_db)
):
    owned_course(course_id, user, db)
    choices = checked(data)
    pictures.check(db, user, data.images)
    question = Question(course_id=course_id, teacher_id=user.id)
    apply(question, data, choices)
    db.add(question)
    db.commit()
    db.refresh(question)
    return to_out(question)


@router.post("/courses/{course_id}/questions/batch", response_model=ImportResult, status_code=status.HTTP_201_CREATED)
def create_questions(
    course_id: Id, data: QuestionsIn, user: User = Depends(teacher_only), db: Session = Depends(get_db)
):
    """Thêm nhiều câu một lần, dùng khi nhập từ Word. Có một câu sai thì không câu nào được lưu."""
    owned_course(course_id, user, db)
    errors, ready = [], []
    for index, question in enumerate(data.questions):
        try:
            ready.append((question, validate(question)))
        except ValueError as error:
            errors.append(FieldError(field=f"questions.{index}", message=f"Câu {index + 1}: {error}"))
    if errors:
        raise InvalidInput(f"Còn {len(errors)} câu chưa hợp lệ. {errors[0].message}", errors)
    pictures.check(db, user, [image for question in data.questions for image in question.images])
    for question, choices in ready:
        row = Question(course_id=course_id, teacher_id=user.id)
        apply(row, question, choices)
        db.add(row)
    audit.record(db, user, "questions_imported", "course", course_id, count=len(ready))
    db.commit()
    return ImportResult(created=len(ready))


@router.get("/questions/import-template", response_class=Response)
def import_template(user: User = Depends(teacher_only)):
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Câu hỏi"
    sheet.append(TEMPLATE_HEADERS)
    for row in TEMPLATE_ROWS:
        sheet.append(row)
    for cell in sheet[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="1D7466")
    widths = [24, 12, 15, 60, 24, 24, 24, 24, 16, 16, 14, 50, 50]
    for index, width in enumerate(widths):
        sheet.column_dimensions[chr(65 + index)].width = width
    for row in sheet.iter_rows(min_row=2):
        for cell in row:
            cell.alignment = Alignment(wrap_text=True, vertical="top")
    sheet.freeze_panes = "A2"
    buffer = BytesIO()
    workbook.save(buffer)
    return Response(
        buffer.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="mau-nhap-cau-hoi.xlsx"'},
    )


@router.get("/questions/{question_id}", response_model=QuestionOut)
def get_question(question_id: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    question = owned_question(question_id, user, db)
    return to_out(question, usage(db, [question.id]).get(question.id, 0))


@router.put("/questions/{question_id}", response_model=QuestionOut)
def update_question(
    question_id: Id, data: QuestionIn, user: User = Depends(teacher_only), db: Session = Depends(get_db)
):
    question = owned_question(question_id, user, db)
    used = usage(db, [question.id]).get(question.id, 0)
    if used and data.kind != question.kind:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Câu hỏi đã nằm trong đề nên không đổi được loại câu. Hãy tạo câu mới."
        )
    choices = checked(data)
    pictures.check(db, user, data.images, question.images)
    answered = used and db.scalar(select(func.count()).select_from(Answer).where(Answer.question_id == question.id))
    before = {choice.id for choice in question.choices}
    old_key = {choice.id for choice in question.choices if choice.is_correct}
    apply(question, data, choices)
    db.flush()
    if answered and before - {choice.id for choice in question.choices}:
        db.rollback()
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Câu này đã có sinh viên làm nên không xoá phương án được. Bạn vẫn sửa được nội dung và đáp án đúng.",
        )
    regraded = 0
    if answered and old_key != {choice.id for choice in question.choices if choice.is_correct}:
        regraded = regrade_question(db, question)
        audit.record(db, user, "key_changed", "question", question.id, regraded=regraded)
    db.commit()
    db.refresh(question)
    out = to_out(question, used)
    out.regraded = regraded
    return out


@router.delete("/questions/{question_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_question(question_id: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    """Câu đã dùng trong đề chỉ được cất vào lưu trữ để bài làm cũ vẫn xem lại được."""
    question = owned_question(question_id, user, db)
    if usage(db, [question.id]).get(question.id, 0):
        question.archived = True
    else:
        db.delete(question)
    db.commit()


@router.post("/questions/{question_id}/restore", response_model=QuestionOut)
def restore_question(question_id: Id, user: User = Depends(teacher_only), db: Session = Depends(get_db)):
    question = owned_question(question_id, user, db)
    question.archived = False
    db.commit()
    db.refresh(question)
    return to_out(question, usage(db, [question.id]).get(question.id, 0))


# ---------- Nhập từ Excel ----------

TEMPLATE_HEADERS = [
    "Chương",
    "Độ khó",
    "Loại câu",
    "Nội dung câu hỏi",
    "A",
    "B",
    "C",
    "D",
    "E",
    "F",
    "Đáp án đúng",
    "Lời giải",
    "Barem (câu tự luận)",
]
TEMPLATE_ROWS = [
    [
        "Chương 2. Mô hình quan hệ",
        "Dễ",
        "Một đáp án",
        "Khoá chính của một quan hệ có đặc điểm nào sau đây?",
        "Có thể nhận giá trị rỗng",
        "Xác định duy nhất mỗi bộ",
        "Luôn gồm nhiều thuộc tính",
        "Phải là kiểu số",
        "",
        "",
        "B",
        "Khoá chính xác định duy nhất mỗi bộ và không được rỗng.",
        "",
    ],
    [
        "Chương 3. SQL",
        "Trung bình",
        "Nhiều đáp án",
        "Những mệnh đề nào dùng được hàm gộp như COUNT, SUM?",
        "SELECT",
        "WHERE",
        "HAVING",
        "FROM",
        "",
        "",
        "A, C",
        "Hàm gộp không dùng trong WHERE vì WHERE lọc từng dòng trước khi gom nhóm.",
        "",
    ],
    [
        "Chương 4. Chuẩn hoá",
        "Khó",
        "Tự luận",
        "Trình bày điều kiện để một lược đồ đạt dạng chuẩn 3 (3NF) và cho một ví dụ vi phạm.",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "Lược đồ đạt 2NF và không có thuộc tính không khoá phụ thuộc bắc cầu vào khoá.",
        "Nêu đúng điều kiện 2NF: 1 điểm. Nêu đúng điều kiện bắc cầu: 1 điểm. Ví dụ đúng và giải thích: 1 điểm.",
    ],
]


def text_of(value) -> str:
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return str(value).strip()


def parse_difficulty(value: str) -> int:
    lookup = {"1": 1, "de": 1, "dễ": 1, "2": 2, "trung bình": 2, "tb": 2, "3": 3, "khó": 3, "kho": 3, "": 2}
    if value.lower() not in lookup:
        raise ValueError(f"Độ khó “{value}” không hợp lệ (dùng Dễ, Trung bình hoặc Khó).")
    return lookup[value.lower()]


def parse_kind(value: str, correct_count: int) -> str:
    lowered = value.lower()
    if lowered in ("tự luận", "tu luan", "essay"):
        return "essay"
    if lowered in ("nhiều đáp án", "nhieu dap an", "multiple"):
        return "multiple"
    if lowered in ("một đáp án", "mot dap an", "single"):
        return "single"
    if lowered == "":
        return "multiple" if correct_count > 1 else "single"
    raise ValueError(f"Loại câu “{value}” không hợp lệ (dùng Một đáp án, Nhiều đáp án hoặc Tự luận).")


def parse_row(cells: list[str]) -> QuestionIn:
    chapter, difficulty, kind, content = cells[0:4]
    options = cells[4:10]
    answer, explanation, rubric = cells[10:13]
    letters = [part.strip().upper() for part in answer.replace(";", ",").replace(" ", ",").split(",") if part.strip()]
    for letter in letters:
        index = LETTERS.find(letter)
        if index < 0 or index >= len(options) or not options[index]:
            raise ValueError(f"Đáp án đúng “{letter}” không khớp với cột phương án nào có nội dung.")
    question_kind = parse_kind(kind, len(letters))
    choices = [
        ChoiceIn(content=option, is_correct=LETTERS[index] in letters)
        for index, option in enumerate(options)
        if option
    ]
    if not content:
        raise ValueError("Thiếu nội dung câu hỏi.")
    data = QuestionIn(
        kind=question_kind,
        chapter=chapter[:150],
        difficulty=parse_difficulty(difficulty),
        content=content,
        explanation=explanation,
        rubric=rubric,
        choices=choices if question_kind != "essay" else [],
    )
    validate(data)
    return data


@router.post("/courses/{course_id}/questions/import", response_model=ImportResult)
def import_questions(
    course_id: Id,
    file: UploadFile = File(...),
    user: User = Depends(teacher_only),
    db: Session = Depends(get_db),
):
    """Nhập cả tệp hoặc không nhập câu nào, để sửa lỗi xong nhập lại không bị trùng."""
    owned_course(course_id, user, db)
    raw = read_limited(file, 5 * 1024 * 1024)
    try:
        check_zip(raw)
        sheet = load_workbook(BytesIO(raw), read_only=True, data_only=True).worksheets[0]
    except Exception:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Không đọc được tệp. Hãy dùng tệp .xlsx theo mẫu.")
    parsed: list[QuestionIn] = []
    errors: list[FieldError] = []
    for number, row in enumerate(sheet.iter_rows(min_row=2, values_only=True), start=2):
        cells = [text_of(value) for value in list(row)[:13]]
        cells += [""] * (13 - len(cells))
        if not any(cells):
            continue
        try:
            parsed.append(parse_row(cells))
        except ValueError as error:
            errors.append(FieldError(field=f"Dòng {number}", message=str(error)))
        except Exception:
            errors.append(FieldError(field=f"Dòng {number}", message="Dữ liệu dòng này không hợp lệ."))
    if errors:
        raise InvalidInput(
            f"Tệp có {len(errors)} dòng lỗi nên chưa nhập câu nào. Sửa các dòng dưới đây rồi nhập lại.", errors[:50]
        )
    if not parsed:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Tệp không có câu hỏi nào.")
    for data in parsed:
        question = Question(course_id=course_id, teacher_id=user.id)
        apply(question, data, validate(data))
        db.add(question)
    audit.record(db, user, "questions_imported", "course", course_id, count=len(parsed))
    db.commit()
    return ImportResult(created=len(parsed))
