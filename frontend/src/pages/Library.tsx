import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import EmptyState from "../components/EmptyState";
import SetRow from "../components/SetRow";
import {
  BOOKS,
  GRADES,
  KINDS,
  SETS,
  setProvince,
  setSchool,
  sortedByDate,
  SUBJECTS,
  subjectOf,
  TEACHERS,
  teacherOf,
} from "../data/library";
import { normalize } from "../text";
import { useDocumentTitle } from "../useDocumentTitle";

type FilterKey = "lop" | "mon" | "sach" | "loai" | "tinh" | "truong" | "gv";

const PROVINCES = [...new Set(TEACHERS.map((teacher) => teacher.province))].sort((a, b) => a.localeCompare(b, "vi"));

export default function LibraryPage() {
  const [params, setParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(() => window.matchMedia("(min-width: 1025px)").matches);
  const get = (key: string) => params.get(key) ?? "";
  const query = get("q");
  const sort = get("sap-xep") || "moi-nhat";

  const schools = [
    ...new Set(TEACHERS.filter((teacher) => !get("tinh") || teacher.province === get("tinh")).map((teacher) => teacher.school)),
  ].sort((a, b) => a.localeCompare(b, "vi"));

  const filtered = SETS.filter((set) => {
    const teacher = teacherOf(set.teacherId);
    if (get("lop") && String(set.grade) !== get("lop")) return false;
    if (get("mon") && set.subjectId !== get("mon")) return false;
    if (get("sach") && set.book !== get("sach")) return false;
    if (get("loai") && set.kind !== get("loai")) return false;
    if (get("tinh") && setProvince(set) !== get("tinh")) return false;
    if (get("truong") && setSchool(set) !== get("truong")) return false;
    if (get("gv") && set.teacherId !== get("gv")) return false;
    if (query) {
      const haystack = normalize(
        [set.title, set.chapter, set.description, subjectOf(set.subjectId).name, teacher?.name ?? "", teacher?.school ?? ""].join(" "),
      );
      if (!normalize(query).split(/\s+/).every((word) => haystack.includes(word))) return false;
    }
    return true;
  });

  const results = sort === "it-thoi-gian" ? [...filtered].sort((a, b) => a.minutes - b.minutes) : sortedByDate(filtered);

  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === "tinh") next.delete("truong");
    setParams(next, { replace: true });
  }

  const subject = get("mon") ? subjectOf(get("mon")) : null;
  const heading = [subject ? `Đề ${subject.name}` : "Thư viện đề", get("lop") ? `lớp ${get("lop")}` : ""].filter(Boolean).join(" ");
  useDocumentTitle(heading);

  const labels: Record<FilterKey, (value: string) => string> = {
    lop: (value) => `Lớp ${value}`,
    mon: (value) => subjectOf(value).name,
    sach: (value) => value,
    loai: (value) => value,
    tinh: (value) => value,
    truong: (value) => value,
    gv: (value) => teacherOf(value)?.name ?? value,
  };
  const active = (Object.keys(labels) as FilterKey[]).filter((key) => get(key));
  const activeCount = active.length + (query ? 1 : 0);

  const filters = (
    <div className="filters">
      <label className="filter">
        <span>Lớp</span>
        <select value={get("lop")} onChange={(event) => update("lop", event.target.value)}>
          <option value="">Tất cả lớp</option>
          {GRADES.map((grade) => (
            <option key={grade} value={grade}>
              Lớp {grade}
            </option>
          ))}
        </select>
      </label>
      <label className="filter">
        <span>Môn học</span>
        <select value={get("mon")} onChange={(event) => update("mon", event.target.value)}>
          <option value="">Tất cả môn</option>
          {SUBJECTS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <label className="filter">
        <span>Bộ sách</span>
        <select value={get("sach")} onChange={(event) => update("sach", event.target.value)}>
          <option value="">Tất cả bộ sách</option>
          {BOOKS.map((book) => (
            <option key={book}>{book}</option>
          ))}
        </select>
      </label>
      <label className="filter">
        <span>Loại đề</span>
        <select value={get("loai")} onChange={(event) => update("loai", event.target.value)}>
          <option value="">Tất cả loại</option>
          {KINDS.map((kind) => (
            <option key={kind}>{kind}</option>
          ))}
        </select>
      </label>
      <label className="filter">
        <span>Tỉnh, thành phố</span>
        <select value={get("tinh")} onChange={(event) => update("tinh", event.target.value)}>
          <option value="">Cả nước</option>
          {PROVINCES.map((province) => (
            <option key={province}>{province}</option>
          ))}
        </select>
      </label>
      <label className="filter">
        <span>Trường</span>
        <select value={get("truong")} onChange={(event) => update("truong", event.target.value)}>
          <option value="">Tất cả trường</option>
          {schools.map((school) => (
            <option key={school}>{school}</option>
          ))}
        </select>
      </label>
      <label className="filter">
        <span>Giáo viên</span>
        <select value={get("gv")} onChange={(event) => update("gv", event.target.value)}>
          <option value="">Tất cả giáo viên</option>
          {TEACHERS.map((teacher) => (
            <option key={teacher.id} value={teacher.id}>
              {teacher.name}
            </option>
          ))}
        </select>
      </label>
    </div>
  );

  return (
    <main className="container library">
      <nav className="breadcrumb" aria-label="Vị trí">
        <Link to="/">Trang chủ</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Thư viện đề</span>
      </nav>

      <header className="library-head">
        <h1 className="page-title">{heading}</h1>
        <p className="page-intro">Đề do giáo viên chọn công khai. Ôn từng câu có lời giải, hoặc làm như một bài kiểm tra có giờ.</p>
      </header>

      <div className="library-layout">
        <aside className="library-filters">
          <details
            className="filters-toggle"
            open={filtersOpen}
            onToggle={(event) => setFiltersOpen(event.currentTarget.open)}
          >
            <summary>Bộ lọc{activeCount > 0 ? ` (${activeCount})` : ""}</summary>
            {filters}
          </details>
        </aside>

        <section className="library-results" aria-label="Kết quả">
          <div className="results-bar">
            <p className="results-count" role="status">
              {results.length} đề{query ? ` cho \u201c${query}\u201d` : ""}
            </p>
            <label className="results-sort">
              <span>Sắp xếp</span>
              <select value={sort} onChange={(event) => update("sap-xep", event.target.value === "moi-nhat" ? "" : event.target.value)}>
                <option value="moi-nhat">Mới nhất</option>
                <option value="it-thoi-gian">Thời gian làm ngắn nhất</option>
              </select>
            </label>
          </div>

          {activeCount > 0 && (
            <div className="active-filters">
              {query && (
                <button type="button" className="chip chip-removable" onClick={() => update("q", "")}>
                  Từ khoá: {query}
                  <span className="sr-only">, bỏ lọc</span>
                </button>
              )}
              {active.map((key) => (
                <button key={key} type="button" className="chip chip-removable" onClick={() => update(key, "")}>
                  {labels[key](get(key))}
                  <span className="sr-only">, bỏ lọc</span>
                </button>
              ))}
              <button type="button" className="text-link text-button" onClick={() => setParams({}, { replace: true })}>
                Xoá tất cả
              </button>
            </div>
          )}

          {results.length > 0 ? (
            <div className="set-list">
              {results.map((set) => (
                <SetRow key={set.id} set={set} />
              ))}
            </div>
          ) : (
            <EmptyState title="Chưa có đề phù hợp">
              Thử bỏ bớt bộ lọc hoặc tìm bằng từ khoá ngắn hơn, ví dụ tên chương.{" "}
              <button type="button" className="text-link text-button" onClick={() => setParams({}, { replace: true })}>
                Xoá bộ lọc
              </button>
            </EmptyState>
          )}
        </section>
      </div>
    </main>
  );
}
