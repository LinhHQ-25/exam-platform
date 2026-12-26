"""Đọc đề trắc nghiệm từ tệp Word: chữ, số thứ tự tự động, công thức, hình, và đáp án đúng qua cách đánh dấu quen thuộc.

Giáo viên thường gạch chân, tô đỏ hoặc tô nền chữ cái của đáp án đúng. Những phương án như vậy được
thêm dấu * ở đầu, cùng cách đánh dấu với ô dán đề trên trang web.

Công thức Equation trở thành LaTeX giữa hai dấu $. Hình trở thành [[hinh:khoá]] ngay tại chỗ nó đứng.
"""

import re
from collections.abc import Callable
from dataclasses import dataclass, field
from io import BytesIO

from docx import Document
from docx.table import Table
from docx.text.paragraph import Paragraph
from docx.text.run import Run

from app.omml import M, W, to_latex
from app.uploads import check_zip

A = "{http://schemas.openxmlformats.org/drawingml/2006/main}"
R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
V = "{urn:schemas-microsoft-com:vml}"
O = "{urn:schemas-microsoft-com:office:office}"  # noqa: E741
LABEL = re.compile(r"(?:(?<=\s)|^)([A-H])\s*[.)]\s*")
MAX_CHARS = 200_000
MAX_PICTURES = 120
MAX_PICTURE_BYTES = 3 * 1024 * 1024
ROMAN = ((1000, "m"), (900, "cm"), (500, "d"), (400, "cd"), (100, "c"), (90, "xc"), (50, "l"), (40, "xl"), (10, "x"), (9, "ix"), (5, "v"), (4, "iv"), (1, "i"))


@dataclass
class Reading:
    text: str = ""
    pictures: int = 0
    formulas: int = 0
    unread: int = 0  # hình hoặc công thức kiểu cũ (MathType, EMF) không chuyển được


@dataclass
class Piece:
    text: str
    marked: bool = False


# ---------- Số thứ tự tự động ----------


def roman(number: int) -> str:
    out = ""
    for value, letters in ROMAN:
        while number >= value:
            out += letters
            number -= value
    return out


def shown_number(number: int, style: str) -> str:
    if style in ("upperLetter", "lowerLetter"):
        letter = chr(ord("A") + (number - 1) % 26)
        return letter if style == "upperLetter" else letter.lower()
    if style in ("upperRoman", "lowerRoman"):
        return roman(number).upper() if style == "upperRoman" else roman(number)
    return str(number)


@dataclass
class Level:
    style: str
    pattern: str
    start: int


@dataclass
class Numbering:
    """Word không lưu "Câu 1." hay "A." của danh sách tự đánh số trong chữ, nên phải đếm lại như Word."""

    levels: dict[str, dict[int, Level]] = field(default_factory=dict)  # numId -> cấp -> cách đánh số
    lists: dict[str, str] = field(default_factory=dict)  # numId -> danh sách gốc
    counts: dict[tuple[str, int], int] = field(default_factory=dict)
    seen: set[str] = field(default_factory=set)

    @classmethod
    def of(cls, document) -> "Numbering":
        found = cls()
        try:
            root = document.part.numbering_part.element
        except (KeyError, NotImplementedError, AttributeError):
            return found
        abstracts = {}
        for abstract in root.findall(f"{W}abstractNum"):
            abstracts[abstract.get(f"{W}abstractNumId")] = {
                int(level.get(f"{W}ilvl", "0")): cls.level(level) for level in abstract.findall(f"{W}lvl")
            }
        for number in root.findall(f"{W}num"):
            number_id, link = number.get(f"{W}numId"), number.find(f"{W}abstractNumId")
            if link is None:
                continue
            base = link.get(f"{W}val")
            levels = dict(abstracts.get(base, {}))
            restarts = False
            for override in number.findall(f"{W}lvlOverride"):
                at, own, start = int(override.get(f"{W}ilvl", "0")), override.find(f"{W}lvl"), override.find(f"{W}startOverride")
                if own is not None:
                    levels[at] = cls.level(own)
                if start is not None and at in levels:
                    levels[at] = Level(levels[at].style, levels[at].pattern, int(start.get(f"{W}val", "1")))
                    restarts = True
            found.levels[number_id] = levels
            found.lists[number_id] = f"{base}/{number_id}" if restarts else base
        return found

    @staticmethod
    def level(node) -> Level:
        def read(name: str, default: str) -> str:
            child = node.find(f"{W}{name}")
            return default if child is None else child.get(f"{W}val", default)

        return Level(read("numFmt", "decimal"), read("lvlText", ""), int(read("start", "1")))

    def label(self, paragraph: Paragraph) -> str:
        properties = paragraph._p.pPr
        place = properties.numPr if properties is not None else None
        style = paragraph.style
        while place is None and style is not None:
            own = style.element.pPr
            place = own.numPr if own is not None else None
            style = style.base_style
        if place is None or place.numId is None:
            return ""
        number_id, at = str(place.numId.val), place.ilvl.val if place.ilvl is not None else 0
        level = self.levels.get(number_id, {}).get(at)
        if level is None or level.style in ("bullet", "none"):
            return ""
        family = self.lists[number_id]
        self.counts[(family, at)] = self.counts.get((family, at), level.start - 1) + 1
        for key in [key for key in self.counts if key[0] == family and key[1] > at]:
            del self.counts[key]  # sang mục mới thì các cấp con đếm lại từ đầu

        def number(match: re.Match) -> str:
            other = int(match[1]) - 1
            known = self.levels[number_id].get(other, level)
            return shown_number(self.counts.get((family, other), known.start), known.style)

        return re.sub(r"%(\d)", number, level.pattern).strip()


# ---------- Đọc từng đoạn ----------


def is_red(run: Run) -> bool:
    color = run.font.color.rgb if run.font.color is not None and run.font.color.type is not None else None
    return color is not None and color[0] >= 0xB0 and color[1] < 0x60 and color[2] < 0x60


def is_marked(run: Run) -> bool:
    return bool(run.font.underline) or run.font.highlight_color is not None or is_red(run)


class Reader:
    def __init__(self, document, keep: Callable[[bytes], str | None]) -> None:
        self.document, self.keep = document, keep
        self.numbering = Numbering.of(document)
        self.result = Reading()

    def picture(self, link: str | None) -> str:
        part = self.document.part.related_parts.get(link) if link else None
        raw = getattr(part, "blob", None)
        if raw is None or len(raw) > MAX_PICTURE_BYTES or self.result.pictures >= MAX_PICTURES:
            self.result.unread += 1
            return ""
        key = self.keep(raw)
        if key is None:
            self.result.unread += 1
            return ""
        self.result.pictures += 1
        return f" [[hinh:{key}]] "

    def run_pieces(self, run: Run, marked: bool) -> list[Piece]:
        pieces = []
        for child in run._r:
            if child.tag == f"{W}t":
                pieces.append(Piece(child.text or "", marked))
            elif child.tag == f"{W}tab":
                pieces.append(Piece("\t", marked))
            elif child.tag in (f"{W}br", f"{W}cr"):
                pieces.append(Piece("\n", marked))
            elif child.tag == f"{W}noBreakHyphen":
                pieces.append(Piece("-", marked))
            elif child.tag in (f"{W}drawing", f"{W}pict", f"{W}object") or child.tag.endswith("}AlternateContent"):
                pieces += self.drawing(child)
        return pieces

    def drawing(self, node) -> list[Piece]:
        links = [blip.get(f"{R}embed") for blip in node.iter(f"{A}blip")]
        if not links:
            if any(True for _ in node.iter(f"{O}OLEObject")):
                self.result.unread += 1  # MathType: hình kèm theo là WMF, trình duyệt không hiện được
                return []
            links = [image.get(f"{R}id") for image in node.iter(f"{V}imagedata")]
        # Word lưu cùng một hình hai lần (bản mới và bản cho Word cũ) trong AlternateContent.
        return [Piece(self.picture(link)) for link in dict.fromkeys(links)]

    def pieces(self, node, paragraph: Paragraph) -> list[Piece]:
        out: list[Piece] = []
        for child in node:
            if child.tag == f"{W}r":
                run = Run(child, paragraph)
                out += self.run_pieces(run, is_marked(run))
            elif child.tag in (f"{M}oMath", f"{M}oMathPara"):
                for formula in [child] if child.tag == f"{M}oMath" else child.findall(f"{M}oMath"):
                    latex = to_latex(formula)
                    if latex:
                        self.result.formulas += 1
                        out.append(Piece(f"${latex}$"))
            elif child.tag in (f"{W}hyperlink", f"{W}ins", f"{W}smartTag", f"{W}sdt", f"{W}sdtContent", f"{W}fldSimple"):
                out += self.pieces(child, paragraph)
        return out

    def paragraph(self, paragraph: Paragraph) -> str:
        pieces = self.pieces(paragraph._p, paragraph)
        text, marks = "".join(piece.text for piece in pieces), [piece.marked for piece in pieces for _ in piece.text]
        number = self.numbering.label(paragraph)  # Word đánh số cả đoạn trống, nên phải đếm trước khi bỏ qua
        if not text.strip():
            return ""
        if number:
            # Chữ cái tự động không có định dạng riêng: nhìn phần chữ đứng sau nó.
            body = [mark for letter, mark in zip(text, marks) if not letter.isspace()]
            whole = bool(body) and all(body)
            text, marks = f"{number} {text}", [whole] * (len(number) + 1) + marks
        return self.star(text, marks)

    @staticmethod
    def star(text: str, marks: list[bool]) -> str:
        labels = list(LABEL.finditer(text))
        if not labels:
            return text
        chosen = []
        for index, label in enumerate(labels):
            end = labels[index + 1].start() if index + 1 < len(labels) else len(text)
            body = [marks[at] for at in range(label.end(), end) if not text[at].isspace()]
            chosen.append(marks[label.start(1)] or (bool(body) and all(body)))
        if all(chosen) and len(chosen) > 1:
            return text  # cả dòng cùng kiểu chữ thì đó là trang trí, không phải đáp án
        out, last = "", 0
        for label, picked in zip(labels, chosen):
            out += text[last : label.start(1)] + ("*" if picked else "")
            last = label.start(1)
        return out + text[last:]

    def table(self, table: Table) -> list[str]:
        # Bảng thường là bảng đáp án cuối đề hoặc bốn phương án xếp thành ô.
        lines = []
        for row in table.rows:
            cells = []
            for cell in {cell._tc: cell for cell in row.cells}.values():  # ô gộp xuất hiện nhiều lần trong một hàng
                text = " ".join(filter(None, (self.paragraph(item).strip() for item in cell.paragraphs)))
                if text:
                    cells.append(text)
            lines.append("  ".join(cells))
        return lines

    def read(self) -> Reading:
        lines = []
        for block in self.document.iter_inner_content():
            lines += self.table(block) if isinstance(block, Table) else [self.paragraph(block)]
        self.result.text = "\n".join(lines).replace("\x00", "").strip()[:MAX_CHARS]
        return self.result


def read_exam(raw: bytes, keep: Callable[[bytes], str | None] = lambda _: None) -> Reading:
    """`keep` lưu một hình và trả về khoá của nó, hoặc None nếu loại hình này không dùng được trên web."""
    check_zip(raw)
    return Reader(Document(BytesIO(raw)), keep).read()
