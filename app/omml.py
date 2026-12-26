"""Đổi công thức trong tệp Word (Office Math) sang LaTeX để trang web vẽ lại được."""

import re

M = "{http://schemas.openxmlformats.org/officeDocument/2006/math}"
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

SYMBOLS = {
    "×": r"\times ", "÷": r"\div ", "±": r"\pm ", "∓": r"\mp ", "·": r"\cdot ", "⋅": r"\cdot ", "∙": r"\cdot ", "∗": "*",
    "≤": r"\le ", "≥": r"\ge ", "≠": r"\ne ", "≈": r"\approx ", "≡": r"\equiv ", "∼": r"\sim ", "≅": r"\cong ", "∝": r"\propto ",
    "→": r"\to ", "←": r"\leftarrow ", "↔": r"\leftrightarrow ", "⇒": r"\Rightarrow ", "⇐": r"\Leftarrow ", "⇔": r"\Leftrightarrow ",
    "∈": r"\in ", "∉": r"\notin ", "⊂": r"\subset ", "⊆": r"\subseteq ", "⊃": r"\supset ", "∪": r"\cup ", "∩": r"\cap ", "∅": r"\varnothing ",
    "∀": r"\forall ", "∃": r"\exists ", "∞": r"\infty ", "∂": r"\partial ", "∇": r"\nabla ", "∠": r"\angle ", "⊥": r"\perp ", "∥": r"\parallel ",
    "∧": r"\land ", "∨": r"\lor ", "¬": r"\lnot ", "…": r"\ldots ", "⋯": r"\cdots ", "°": r"^{\circ}", "′": "'", "−": "-", "∖": r"\setminus ",
    "ℝ": r"\mathbb{R}", "ℕ": r"\mathbb{N}", "ℤ": r"\mathbb{Z}", "ℚ": r"\mathbb{Q}", "ℂ": r"\mathbb{C}",
    "α": r"\alpha ", "β": r"\beta ", "γ": r"\gamma ", "δ": r"\delta ", "ε": r"\varepsilon ", "ϵ": r"\epsilon ", "ζ": r"\zeta ", "η": r"\eta ",
    "θ": r"\theta ", "ι": r"\iota ", "κ": r"\kappa ", "λ": r"\lambda ", "μ": r"\mu ", "ν": r"\nu ", "ξ": r"\xi ", "π": r"\pi ", "ρ": r"\rho ",
    "σ": r"\sigma ", "τ": r"\tau ", "υ": r"\upsilon ", "φ": r"\varphi ", "ϕ": r"\phi ", "χ": r"\chi ", "ψ": r"\psi ", "ω": r"\omega ",
    "Γ": r"\Gamma ", "Δ": r"\Delta ", "Θ": r"\Theta ", "Λ": r"\Lambda ", "Ξ": r"\Xi ", "Π": r"\Pi ", "Σ": r"\Sigma ", "Φ": r"\Phi ",
    "Ψ": r"\Psi ", "Ω": r"\Omega ",
    "{": r"\{", "}": r"\}", "%": r"\%", "#": r"\#", "&": r"\&", "$": r"\$", "_": r"\_", "\\": r"\backslash ",
}  # fmt: skip
OPERATORS = {
    "∑": r"\sum", "∏": r"\prod", "∐": r"\coprod", "∫": r"\int", "∬": r"\iint", "∭": r"\iiint", "∮": r"\oint", "⋃": r"\bigcup", "⋂": r"\bigcap",
}  # fmt: skip
ACCENTS = {
    "\u0302": r"\hat", "\u0303": r"\tilde", "\u0304": r"\bar", "\u0305": r"\overline", "\u0307": r"\dot", "\u0308": r"\ddot",
    "\u20d7": r"\overrightarrow", "\u20d6": r"\overleftarrow", "→": r"\overrightarrow", "¯": r"\overline", "̅": r"\overline",
}  # fmt: skip
FENCES = {"{": r"\{", "}": r"\}", "‖": r"\|", "⟨": r"\langle", "⟩": r"\rangle", "⌊": r"\lfloor", "⌋": r"\rfloor", "⌈": r"\lceil", "⌉": r"\rceil", "": "."}
FUNCTIONS = {"sin", "cos", "tan", "cot", "log", "ln", "lim", "max", "min", "exp", "det", "gcd", "arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "deg", "dim", "ker", "sup", "inf"}  # fmt: skip
MAX_DEPTH = 40


def value(node, path: str, default: str = "") -> str:
    found = node.find(path)
    return default if found is None else found.get(f"{M}val", default)


def off(node, path: str) -> bool:
    """Thuộc tính bật/tắt của Word: có mặt mà không ghi giá trị nghĩa là bật."""
    found = node.find(path)
    return found is not None and found.get(f"{M}val", "1") not in ("0", "off", "false")


def group(text: str) -> str:
    text = text.strip()
    return "{" + text + "}"


def plain(text: str, upright: bool) -> str:
    """Chữ trong một đoạn công thức. Từ tiếng Việt hoặc chữ thường phải nằm trong \\text để không bị viết nghiêng dính nhau."""
    out = []
    for part in re.split(r"([A-Za-zÀ-ỹ]{2,}(?:\s+[A-Za-zÀ-ỹ]+)*)", text):
        if re.fullmatch(r"[A-Za-zÀ-ỹ]{2,}(?:\s+[A-Za-zÀ-ỹ]+)*", part):
            if part in FUNCTIONS:
                out.append(f"\\{part} ")
            elif upright or " " in part or re.search(r"[^A-Za-z]", part):
                out.append(r"\text{" + part + "}")
            else:
                out.append(part)
        else:
            out.append("".join(SYMBOLS.get(letter, OPERATORS.get(letter, letter)) for letter in part))
    return "".join(out)


def children(node, depth: int) -> str:
    return "".join(convert(child, depth) for child in node) if node is not None else ""


def convert(node, depth: int = 0) -> str:
    if depth > MAX_DEPTH or not isinstance(node.tag, str):
        return ""
    depth += 1
    kind = node.tag.removeprefix(M)

    def part(name: str) -> str:
        return children(node.find(f"{M}{name}"), depth).strip()

    if kind == "r":
        upright = value(node, f"{M}rPr/{M}sty") == "p" or off(node, f"{M}rPr/{M}nor")
        return plain("".join(text.text or "" for text in node.iter(f"{M}t", f"{W}t")), upright)
    if kind == "f":
        if value(node, f"{M}fPr/{M}type") == "noBar":
            return r"\binom" + group(part("num")) + group(part("den"))
        return r"\frac" + group(part("num")) + group(part("den"))
    if kind == "sSup":
        return group(part("e")) + "^" + group(part("sup"))
    if kind == "sSub":
        return group(part("e")) + "_" + group(part("sub"))
    if kind == "sSubSup":
        return group(part("e")) + "_" + group(part("sub")) + "^" + group(part("sup"))
    if kind == "sPre":
        return "{}_" + group(part("sub")) + "^" + group(part("sup")) + group(part("e"))
    if kind == "rad":
        degree = part("deg")
        return r"\sqrt" + (f"[{degree}]" if degree and not off(node, f"{M}radPr/{M}degHide") else "") + group(part("e"))
    if kind == "nary":
        sign = OPERATORS.get(value(node, f"{M}naryPr/{M}chr", "∫"), r"\int")
        low, high = part("sub"), part("sup")
        return sign + (f"_{group(low)}" if low else "") + (f"^{group(high)}" if high else "") + " " + part("e")
    if kind == "d":
        # Không ghi ký tự thì Word mặc định là ngoặc tròn; ghi trống nghĩa là không có dấu ngoặc bên đó.
        begin, end, between = (value(node, f"{M}dPr/{M}{name}", default) for name, default in (("begChr", "("), ("endChr", ")"), ("sepChr", "|")))
        inside = f" {SYMBOLS.get(between, between)} ".join(children(item, depth).strip() for item in node.findall(f"{M}e"))
        return rf"\left{FENCES.get(begin, begin)} {inside} \right{FENCES.get(end, end)}"
    if kind == "func":
        return part("fName") + " " + group(part("e"))
    if kind == "limLow":
        base, under = part("e"), group(part("lim"))
        return f"{base}_{under}" if base.startswith("\\") else rf"\underset{under}{group(base)}"
    if kind == "limUpp":
        return r"\overset" + group(part("lim")) + group(part("e"))
    if kind == "acc":
        return ACCENTS.get(value(node, f"{M}accPr/{M}chr", "\u0302"), r"\hat") + group(part("e"))
    if kind == "bar":
        return (r"\underline" if value(node, f"{M}barPr/{M}pos") == "bot" else r"\overline") + group(part("e"))
    if kind == "groupChr":
        return (r"\overbrace" if value(node, f"{M}groupChrPr/{M}pos") == "top" else r"\underbrace") + group(part("e"))
    if kind == "m":
        rows = [" & ".join(children(cell, depth).strip() for cell in row.findall(f"{M}e")) for row in node.findall(f"{M}mr")]
        return r"\begin{matrix}" + r" \\ ".join(rows) + r"\end{matrix}"
    if kind == "eqArr":
        rows = [children(row, depth).strip().replace(r"\&", "&", 1) for row in node.findall(f"{M}e")]
        return r"\begin{aligned}" + r" \\ ".join(rows) + r"\end{aligned}"
    if kind.endswith("Pr") or node.tag.startswith(W):
        return ""
    return children(node, depth)


def to_latex(node) -> str:
    """Một công thức hoàn chỉnh, không kèm dấu $. Chuỗi rỗng khi công thức trống."""
    return re.sub(r"\s+", " ", convert(node)).strip()
