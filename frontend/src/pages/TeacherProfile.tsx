import { Link, useParams } from "react-router-dom";

import SetRow from "../components/SetRow";
import { SETS, sortedByDate, subjectOf, teacherOf } from "../data/library";
import { useDocumentTitle } from "../useDocumentTitle";
import NotFoundPage from "./NotFound";

export default function TeacherProfilePage() {
  const { id } = useParams();
  const teacher = teacherOf(id ?? "");
  useDocumentTitle(teacher?.name ?? "Không tìm thấy giáo viên");
  if (!teacher) return <NotFoundPage />;
  const subject = subjectOf(teacher.subjectId);
  const sets = sortedByDate(SETS.filter((set) => set.teacherId === teacher.id));

  return (
    <main className="container library">
      <nav className="breadcrumb" aria-label="Vị trí">
        <Link to="/">Trang chủ</Link>
        <span aria-hidden="true">/</span>
        <Link to="/giao-vien">Giáo viên</Link>
      </nav>
      <header className="profile-head">
        <span className="avatar avatar-large" style={{ background: subject.tint, color: subject.color }} aria-hidden="true">
          {teacher.name.split(" ").pop()?.charAt(0)}
        </span>
        <div>
          <h1 className="page-title">{teacher.name}</h1>
          <p className="page-intro">
            Giáo viên {subject.name}, <Link to={`/thu-vien?truong=${encodeURIComponent(teacher.school)}`}>{teacher.school}</Link>,{" "}
            <Link to={`/thu-vien?tinh=${encodeURIComponent(teacher.province)}`}>{teacher.province}</Link>
          </p>
        </div>
      </header>
      <h2 className="block-title">Đề đã công khai ({sets.length})</h2>
      <div className="set-list">
        {sets.map((set) => (
          <SetRow key={set.id} set={set} />
        ))}
      </div>
    </main>
  );
}
