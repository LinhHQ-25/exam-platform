"""Hình và công thức trong câu hỏi, kể cả khi đọc từ tệp Word."""

import struct
import zlib
from datetime import timedelta
from io import BytesIO

from docx import Document
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import qn

from app import pictures, wordfile
from app.models import Picture
from app.omml import to_latex
from app.timeutil import now
from tests.test_exam_flow import assign, setup  # noqa: F401
from tests.test_quick import host, word  # noqa: F401

MATH = 'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"'


def png(width=40, height=30, shade=0) -> bytes:
    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    header = struct.pack(">IIBBBBB", width, height, 8, 0, 0, 0, 0)
    rows = b"".join(b"\0" + bytes([shade]) * width for _ in range(height))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")


def upload(client, headers, raw=None, name="hinh.png"):
    return client.post("/api/pictures", files={"file": (name, raw or png())}, headers=headers)


def test_only_real_pictures_are_kept_and_served(client, host, make_user):  # noqa: F811
    made = upload(client, host).json()
    assert (made["width"], made["height"]) == (40, 30) and len(made["id"]) == 32
    assert upload(client, host).json()["id"] == made["id"]  # gửi lại đúng tệp cũ thì dùng lại
    shown = client.get(f"/api/pictures/{made['id']}")
    assert shown.content == png() and shown.headers["content-type"] == "image/png"
    assert "sandbox" in shown.headers["content-security-policy"] and "immutable" in shown.headers["cache-control"]
    assert client.get(f"/api/pictures/{made['id']}", headers={"If-None-Match": shown.headers["etag"]}).status_code == 304
    for bad in (b"<svg onload=alert(1)>", b"\x89PNG\r\n\x1a\nhong", png(7000, 10), b"GIF89a" + b"0" * 40):
        assert upload(client, host, bad).status_code == 422, bad[:20]
    assert upload(client, make_user("sv@example.com")).status_code == 403
    assert client.get(f"/api/pictures/{'0' * 32}").status_code == 404 and client.get("/api/pictures/..%2f").status_code in (404, 422)


def test_sizes_are_read_from_every_format():
    jpeg = b"\xff\xd8\xff\xe0\x00\x04ab\xff\xc2\x00\x0b\x08\x01\x2c\x02\x58\x01\x01\x11\x00"
    webp = b"RIFF\x00\x00\x00\x00WEBPVP8X\x0a\x00\x00\x00\x00\x00\x00\x00" + (799).to_bytes(3, "little") + (449).to_bytes(3, "little")
    lossless = b"RIFF\x00\x00\x00\x00WEBPVP8L\x00\x00\x00\x00\x2f" + (99 | (49 << 14)).to_bytes(4, "little")
    assert [(s.width, s.height) for s in map(pictures.shape_of, (jpeg, webp, lossless))] == [(600, 300), (800, 450), (100, 50)]


def test_students_see_the_picture_and_owners_are_checked(client, setup, make_user):  # noqa: F811
    s = setup
    mine = upload(client, s["teacher"]).json()["id"]
    other = make_user("gv2@example.com", "teacher")
    body = {"kind": "single", "content": "Hình vẽ gì?", "images": [mine], "choices": [{"content": "A", "is_correct": True}, {"content": "B"}]}
    course = client.post("/api/courses", json={"name": "Học phần khác"}, headers=other).json()
    assert client.post(f"/api/courses/{course['id']}/questions", json=body, headers=other).status_code == 422
    changed = client.put(f"/api/questions/{s['single']['id']}", json=body | {"choices": s["single"]["choices"]}, headers=s["teacher"])
    assert changed.json()["images"] == [mine]
    attempt = client.post(f"/api/assignments/{assign(client, s)['id']}/start", headers=s["student"]).json()
    assert [q["images"] for q in attempt["questions"] if q["id"] == s["single"]["id"]] == [[mine]]


def test_pictures_nobody_uses_are_removed(client, host):  # noqa: F811
    used, unused, fresh = (upload(client, host, png(shade=shade)).json()["id"] for shade in (1, 2, 3))
    test = {"title": "Bài có hình", "questions": [{"kind": "short", "text": "Hình gì?", "images": [used], "accepts": ["vuông"]}]}
    assert client.post("/api/quick-tests", json=test, headers=host).json()["questions"][0]["images"] == [used]
    with client.session_factory() as db:
        for key in (used, unused):
            db.get(Picture, key).created_at = now() - timedelta(days=3)
        db.commit()
        assert pictures.purge_unused(db) == 1
        assert db.get(Picture, unused) is None and db.get(Picture, used) and db.get(Picture, fresh)


def formula(inner: str) -> str:
    return to_latex(parse_xml(f"<m:oMath {MATH}>{inner}</m:oMath>"))


def test_word_formulas_become_latex():
    def run(text: str) -> str:
        return f"<m:r><m:t>{text}</m:t></m:r>"

    fraction = f"<m:f><m:num>{run('a+b')}</m:num><m:den>{run('2')}</m:den></m:f>"
    assert formula(fraction) == r"\frac{a+b}{2}"
    power = f"<m:sSup><m:e>{run('x')}</m:e><m:sup>{run('2')}</m:sup></m:sSup>"
    assert formula(f"{power}{run('−5≥α')}") == r"{x}^{2}-5\ge \alpha"
    root = f"<m:rad><m:radPr><m:degHide m:val='1'/></m:radPr><m:deg/><m:e>{run('x+1')}</m:e></m:rad>"
    assert formula(root) == r"\sqrt{x+1}"
    cube = f"<m:rad><m:deg>{run('3')}</m:deg><m:e>{run('x')}</m:e></m:rad>"
    assert formula(cube) == r"\sqrt[3]{x}"
    total = f"<m:nary><m:naryPr><m:chr m:val='∑'/></m:naryPr><m:sub>{run('i=1')}</m:sub><m:sup>{run('n')}</m:sup><m:e>{run('i')}</m:e></m:nary>"
    assert formula(total) == r"\sum_{i=1}^{n} i"
    limit = f"<m:func><m:fName><m:limLow><m:e>{run('lim')}</m:e><m:lim>{run('x→0')}</m:lim></m:limLow></m:fName><m:e>{run('x')}</m:e></m:func>"
    assert formula(limit) == r"\lim_{x\to 0} {x}"
    brackets = f"<m:d><m:dPr><m:begChr m:val='['/><m:endChr m:val=')'/></m:dPr><m:e>{run('1;2')}</m:e></m:d>"
    assert formula(brackets) == r"\left[ 1;2 \right)"
    matrix = f"<m:m><m:mr><m:e>{run('1')}</m:e><m:e>{run('0')}</m:e></m:mr><m:mr><m:e>{run('0')}</m:e><m:e>{run('1')}</m:e></m:mr></m:m>"
    assert formula(matrix) == r"\begin{matrix}1 & 0 \\ 0 & 1\end{matrix}"
    assert formula(run("sin") + run("x")) == r"\sin x" and formula(run("vận tốc")) == r"\text{vận tốc}"


def numbered(document, paragraph, number_id: int) -> None:
    properties = paragraph._p.get_or_add_pPr()
    place = OxmlElement("w:numPr")
    for name, value in (("w:ilvl", "0"), ("w:numId", str(number_id))):
        child = OxmlElement(name)
        child.set(qn("w:val"), value)
        place.append(child)
    properties.append(place)


def add_list(document, abstract_id: int, number_id: int, style: str, pattern: str, restart=False) -> None:
    root = document.part.numbering_part.element
    if not restart:
        root.insert(0, parse_xml(
            f'<w:abstractNum xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" w:abstractNumId="{abstract_id}">'
            f'<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="{style}"/><w:lvlText w:val="{pattern}"/></w:lvl></w:abstractNum>'
        ))  # fmt: skip
    again = '<w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride>' if restart else ""
    root.append(parse_xml(
        f'<w:num xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" w:numId="{number_id}">'
        f'<w:abstractNumId w:val="{abstract_id}"/>{again}</w:num>'
    ))  # fmt: skip


def test_word_file_with_automatic_numbers_formula_and_picture(client, host):  # noqa: F811
    """Tệp hay gặp nhất ở trường: "Câu 1." và "A." đều do Word tự đánh số, đáp án đúng tô đỏ."""

    def build(document):
        add_list(document, 90, 90, "decimal", "Câu %1.")
        add_list(document, 91, 91, "upperLetter", "%1.")
        add_list(document, 91, 92, "upperLetter", "%1.", restart=True)
        first = document.add_paragraph("Nghiệm của ")
        first._p.append(parse_xml(f"<m:oMath {MATH}><m:sSup><m:e><m:r><m:t>x</m:t></m:r></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup><m:r><m:t>=4</m:t></m:r></m:oMath>"))
        first.add_run(" là")
        numbered(document, first, 90)
        for text, right in (("0", False), ("2 và −2", True), ("4", False)):
            option = document.add_paragraph()
            run = option.add_run(text)
            run.underline = right
            numbered(document, option, 91)
        second = document.add_paragraph("Hình bên là ")
        second.add_run().add_picture(BytesIO(png()))
        numbered(document, second, 90)
        for text in ("hình chữ nhật", "hình tròn"):
            option = document.add_paragraph(text)
            numbered(document, option, 92)

    sent = client.post("/api/quick-tests/read-file", files={"file": ("de.docx", word(build))}, headers=host).json()
    key = sent["text"].split("[[hinh:")[1].split("]]")[0]
    assert [line.strip() for line in sent["text"].split("\n")] == [
        "Câu 1. Nghiệm của ${x}^{2}=4$ là", "A. 0", "*B. 2 và −2", "C. 4",
        f"Câu 2. Hình bên là  [[hinh:{key}]]", "A. hình chữ nhật", "B. hình tròn",
    ]  # fmt: skip
    assert (sent["pictures"], sent["formulas"], sent["unread"]) == (1, 1, 0)
    assert client.get(f"/api/pictures/{key}").content == png()


def test_unreadable_pictures_are_counted_not_lost_silently():
    document = Document()
    document.add_paragraph("Câu 1. Hình ").add_run().add_picture(BytesIO(png()))
    raw = BytesIO()
    document.save(raw)
    found = wordfile.read_exam(raw.getvalue(), lambda picture: None)
    assert found.unread == 1 and "[[hinh" not in found.text


def test_hostile_formulas_do_not_exhaust_the_stack():
    nested = f"<m:oMath {MATH}>" + "<m:rad><m:e>" * 120 + "<m:r><m:t>x</m:t></m:r>" + "</m:e></m:rad>" * 120 + "</m:oMath>"
    assert to_latex(parse_xml(nested)).count(r"\sqrt") <= 40
