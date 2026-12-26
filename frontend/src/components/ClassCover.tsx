import { Link } from "react-router-dom";

import { TERM_LABEL, formatSchoolYear, type ClassSummary } from "../classes";

// Danh sách lớp học phần dạng bảng.
export default function ClassTable({ items, isTeacher }: { items: ClassSummary[]; isTeacher: boolean }) {
  return (
    <table className="table table-rows">
      <thead>
        <tr>
          <th scope="col">Lớp</th>
          <th scope="col">Học phần</th>
          <th scope="col">Học kỳ</th>
          <th scope="col">Sinh viên</th>
          <th scope="col">{isTeacher ? "Mã lớp" : "Giảng viên"}</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.id}>
            <td data-label="Lớp">
              <Link to={`/lop-hoc/${item.id}`} className="row-link">
                {item.name}
              </Link>
            </td>
            <td data-label="Học phần">{item.course_name ?? <span className="muted">Chưa gắn</span>}</td>
            <td data-label="Học kỳ">
              {TERM_LABEL[item.term]}, {formatSchoolYear(item.school_year)}
            </td>
            <td data-label="Sinh viên">{item.student_count}</td>
            <td data-label={isTeacher ? "Mã lớp" : "Giảng viên"}>
              {isTeacher ? <code className="class-code">{item.code}</code> : item.teacher_name}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
