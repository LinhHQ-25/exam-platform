import { Link, useSearchParams } from "react-router-dom";

import ElementTile from "../components/ElementTile";
import { countBy, SETS, subjectOf, TEACHERS } from "../data/library";
import { useDocumentTitle } from "../useDocumentTitle";

export default function TeachersPage() {
  useDocumentTitle("Giáo viên chia sẻ đề");
  const [params, setParams] = useSearchParams();
  const province = params.get("tinh") ?? "";
  const provinces = [...new Set(TEACHERS.map((teacher) => teacher.province))].sort((a, b) => a.localeCompare(b, "vi"));
  const counts = countBy(SETS, (set) => set.teacherId);
  const teachers = TEACHERS.filter((teacher) => !province || teacher.province === province);

  return (
    <main className="container library">
      <nav className="breadcrumb" aria-label="Vị trí">
        <Link to="/">Trang chủ</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Giáo viên</span>
      </nav>
      <header className="library-head library-head-row">
        <div>
          <h1 className="page-title">Giáo viên chia sẻ đề</h1>
          <p className="page-intro">Xem đề công khai của thầy cô trường bạn hoặc ở tỉnh, thành phố khác.</p>
        </div>
        <label className="filter filter-inline">
          <span>Tỉnh, thành phố</span>
          <select value={province} onChange={(event) => setParams(event.target.value ? { tinh: event.target.value } : {})}>
            <option value="">Cả nước</option>
            {provinces.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
      </header>
      <ul className="teacher-grid">
        {teachers.map((teacher) => {
          const subject = subjectOf(teacher.subjectId);
          return (
            <li key={teacher.id} className="teacher-item">
              <ElementTile subject={subject} size="sm" />
              <div>
                <Link to={`/giao-vien/${teacher.id}`} className="teacher-item-name">
                  {teacher.name}
                </Link>
                <span>Giáo viên {subject.name}</span>
                <span>
                  {teacher.school}, {teacher.province}
                </span>
              </div>
              <span className="teacher-item-count">{counts.get(teacher.id) ?? 0} đề</span>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
