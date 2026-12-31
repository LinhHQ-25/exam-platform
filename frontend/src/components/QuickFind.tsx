import { Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";

import type { Role } from "../api";
import { classesApi } from "../classes";
import { assignmentsApi, coursesApi, examsApi } from "../lms";
import { quickApi } from "../quick";
import { normalize } from "../text";
import { NAV } from "../workspace";

interface Entry {
  label: string;
  hint: string;
  to: string;
}

const PLACEHOLDER: Record<Role, string> = {
  teacher: "Tìm lớp, học phần, đề, bài giao",
  student: "Tìm lớp hoặc bài được giao",
  tutor: "Tìm bài kiểm tra",
  admin: "Tìm trang",
};

async function loadEntries(role: Role): Promise<Entry[]> {
  const pages = NAV[role].flatMap((group) => group.items).map((item) => ({ label: item.label, hint: "Trang", to: item.to }));
  if (role === "admin") return pages;
  const quick = role === "student" ? [] : await quickApi.list();
  const tests = quick.map((item) => ({ label: item.title, hint: "Kiểm tra nhanh", to: `/kiem-tra-nhanh/${item.id}` }));
  if (role === "tutor") return [...pages, ...tests];
  const [classes, assignments] = await Promise.all([classesApi.list(), assignmentsApi.list()]);
  const entries: Entry[] = [
    ...pages,
    ...tests,
    ...classes.map((item) => ({ label: item.name, hint: "Lớp học phần", to: `/lop-hoc/${item.id}` })),
    ...assignments.map((item) => ({
      label: item.title,
      hint: `Bài giao, ${item.class_name}`,
      to: role === "teacher" ? `/bai-giao/${item.id}` : `/bai-tap/${item.id}`,
    })),
  ];
  if (role === "teacher") {
    entries.push({ label: "Thử giám sát bằng camera", hint: "Trang", to: "/thu-giam-sat" });
    const [courses, exams] = await Promise.all([coursesApi.list(), examsApi.list()]);
    entries.push(
      ...courses.map((item) => ({ label: item.name, hint: "Học phần", to: `/hoc-phan/${item.id}` })),
      ...exams.map((item) => ({ label: item.title, hint: `Đề thi, ${item.course_name}`, to: `/de-thi/${item.id}` })),
    );
  }
  return entries;
}

// Ô tìm nhanh trên thanh trên cùng: gõ tên lớp, học phần, đề hay bài giao rồi Enter để mở.
export default function QuickFind({ role }: { role: Role }) {
  const navigate = useNavigate();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function ensureLoaded() {
    if (entries === null) {
      setEntries([]);
      loadEntries(role)
        .then(setEntries)
        .catch(() => setEntries([]));
    }
  }

  const results = useMemo(() => {
    const needle = normalize(query);
    if (!needle || !entries) return [];
    return entries.filter((entry) => normalize(entry.label).includes(needle)).slice(0, 8);
  }, [entries, query]);

  function go(entry: Entry) {
    setQuery("");
    setOpen(false);
    inputRef.current?.blur();
    navigate(entry.to);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((value) => Math.min(value + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((value) => Math.max(value - 1, 0));
    } else if (event.key === "Enter" && results[active]) {
      event.preventDefault();
      go(results[active]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  const showList = open && query.trim().length > 0;

  return (
    <div className="app-search quick-find" role="search">
      <Search className="ic" aria-hidden="true" />
      <label className="sr-only" htmlFor="quick-find">
        Tìm nhanh lớp, học phần, đề hoặc bài giao
      </label>
      <input
        id="quick-find"
        ref={inputRef}
        type="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
        placeholder={PLACEHOLDER[role]}
        value={query}
        onFocus={() => {
          ensureLoaded();
          setOpen(true);
        }}
        onBlur={() => window.setTimeout(() => setOpen(false), 120)}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      <kbd aria-hidden="true">Ctrl K</kbd>
      {showList && (
        <ul className="quick-find-list" id={listId} role="listbox">
          {results.length === 0 ? (
            <li className="quick-find-empty">{entries?.length ? "Không có kết quả phù hợp" : "Đang tải…"}</li>
          ) : (
            results.map((entry, index) => (
              <li
                key={`${entry.to}-${index}`}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                className={index === active ? "is-active" : ""}
                onMouseDown={(event) => {
                  event.preventDefault();
                  go(entry);
                }}
                onMouseEnter={() => setActive(index)}
              >
                <span>{entry.label}</span>
                <small>{entry.hint}</small>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
