"""Bản mô tả API dùng chung cho máy chủ và giao diện.

    python -m app.contract          ghi lại docs/openapi.json và frontend/src/api-types.ts
    python -m app.contract --check  báo lỗi nếu hai tệp đó đã cũ so với mã nguồn

Kiểu dữ liệu của giao diện được sinh ra từ đây, nên máy chủ đổi một trường thì `npm run build` báo lỗi
ngay ở chỗ dùng trường đó, không đợi tới lúc người dùng gặp.
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OPENAPI = ROOT / "docs" / "openapi.json"
TYPES = ROOT / "frontend" / "src" / "api-types.ts"


def clean(name: str) -> str:
    return "".join(part[:1].upper() + part[1:] for part in name.replace("-", "_").split("_"))


def ts(schema: dict) -> str:
    if "$ref" in schema:
        return clean(schema["$ref"].rsplit("/", 1)[-1])
    for key in ("anyOf", "oneOf"):
        if key in schema:
            return " | ".join(dict.fromkeys(ts(option) for option in schema[key]))
    if "const" in schema:
        return json.dumps(schema["const"])
    if "enum" in schema:
        return " | ".join(json.dumps(value) for value in schema["enum"])
    kind = schema.get("type")
    if kind == "array":
        inner = ts(schema["items"])
        return f"({inner})[]" if " | " in inner else f"{inner}[]"
    if kind == "object":
        values = schema.get("additionalProperties")
        return f"Record<string, {ts(values)}>" if isinstance(values, dict) else "Record<string, unknown>"
    return {"integer": "number", "number": "number", "string": "string", "boolean": "boolean", "null": "null"}.get(
        kind or "", "unknown"
    )


def used_in_responses(spec: dict) -> set[str]:
    """Tên mọi kiểu xuất hiện trong dữ liệu trả về, kể cả kiểu lồng nhau."""
    schemas, found = spec["components"]["schemas"], set()

    def walk(node) -> None:
        if isinstance(node, dict):
            name = node.get("$ref", "").rsplit("/", 1)[-1]
            if name and name not in found:
                found.add(name)
                walk(schemas[name])
            for value in node.values():
                walk(value)
        elif isinstance(node, list):
            for value in node:
                walk(value)

    for path in spec["paths"].values():
        for operation in path.values():
            walk(operation["responses"])
    return found


def typescript(spec: dict) -> str:
    out = ["// Tệp này do máy sinh từ mô tả API của máy chủ. Đừng sửa tay, chạy: python -m app.contract", ""]
    returned = used_in_responses(spec)
    for name, schema in sorted(spec["components"]["schemas"].items()):
        if name.startswith("Body_") or name.startswith("Page_") or name in ("HTTPValidationError", "ValidationError"):
            continue
        if "properties" not in schema:
            out += [f"export type {clean(name)} = {ts(schema)};", ""]
            continue
        required = set(schema.get("required", []))
        out.append(f"export interface {clean(name)} {{")
        for field, value in schema["properties"].items():
            # Trường có giá trị mặc định: bên gửi được bỏ qua, còn trong dữ liệu trả về thì luôn có mặt.
            optional = "" if field in required or name in returned else "?"
            out.append(f"  {field}{optional}: {ts(value)};")
        out += ["}", ""]
    out += ["export interface Page<Item> {", "  items: Item[];", "  total: number;", "}", ""]
    return "\n".join(out)


def build() -> dict[Path, str]:
    from app.main import app

    spec = app.openapi()
    return {OPENAPI: json.dumps(spec, ensure_ascii=False, indent=1, sort_keys=True) + "\n", TYPES: typescript(spec)}


def main() -> int:
    stale = [
        path for path, text in build().items()
        if not path.exists() or path.read_text(encoding="utf-8").replace("\r\n", "\n") != text
    ]
    if "--check" in sys.argv:
        for path in stale:
            print(f"Đã cũ: {path.relative_to(ROOT)}. Chạy: python -m app.contract")
        return 1 if stale else 0
    for path in stale:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(build()[path], encoding="utf-8", newline="\n")
        print(f"Đã ghi {path.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
