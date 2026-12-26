"""Tìm đoạn tài liệu liên quan bằng BM25 trên âm tiết và cặp âm tiết tiếng Việt.

Không cần mô hình embedding hay GPU, chạy được trên mọi database. Lượng tài liệu
của một học phần nhỏ nên tính trực tiếp trong bộ nhớ là đủ nhanh.
"""

import math
import re
from collections import Counter

WORD = re.compile(r"[\wÀ-ỹ]+", re.UNICODE)


def tokenize(text: str) -> list[str]:
    words = [word for word in WORD.findall(text.lower()) if len(word) > 1 or word.isdigit()]
    return words + [f"{a}_{b}" for a, b in zip(words, words[1:])]


def chunk_text(text: str, size: int = 900, overlap: int = 150) -> list[str]:
    """Cắt theo đoạn văn, gộp các đoạn ngắn cho tới khoảng `size` kí tự."""
    paragraphs = [part.strip() for part in re.split(r"\n\s*\n|\r\n\s*\r\n", text) if part.strip()]
    chunks: list[str] = []
    current = ""
    for paragraph in paragraphs:
        while len(paragraph) > size:
            cut = paragraph.rfind(" ", 0, size)
            cut = cut if cut > size // 2 else size
            pieces = (current + "\n" + paragraph[:cut]).strip() if current else paragraph[:cut]
            chunks.append(pieces)
            current = ""
            paragraph = paragraph[max(cut - overlap, 1) :].strip()
        if len(current) + len(paragraph) + 1 > size and current:
            chunks.append(current)
            current = current[-overlap:].split(" ", 1)[-1] if overlap else ""
        current = f"{current}\n{paragraph}".strip()
    if current:
        chunks.append(current)
    return chunks


def rank(query: str, documents: list[str], top_k: int = 4) -> list[int]:
    """Trả về vị trí các đoạn phù hợp nhất với câu truy vấn, theo điểm BM25 giảm dần."""
    if not documents:
        return []
    k1, b = 1.5, 0.75
    tokenized = [tokenize(document) for document in documents]
    average = sum(len(tokens) for tokens in tokenized) / len(tokenized) or 1
    frequency = Counter(term for tokens in tokenized for term in set(tokens))
    total = len(documents)
    query_terms = set(tokenize(query))
    scores = []
    for index, tokens in enumerate(tokenized):
        counts = Counter(tokens)
        score = 0.0
        for term in query_terms:
            if term not in counts:
                continue
            idf = math.log(1 + (total - frequency[term] + 0.5) / (frequency[term] + 0.5))
            tf = counts[term]
            score += idf * tf * (k1 + 1) / (tf + k1 * (1 - b + b * len(tokens) / average))
        scores.append((score, index))
    scores.sort(reverse=True)
    return [index for score, index in scores[:top_k] if score > 0]
