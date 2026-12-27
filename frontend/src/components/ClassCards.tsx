import { Link } from "react-router-dom";

import { termText, type ClassSummary } from "../classes";

/** Mỗi lớp một thẻ: tên, học phần, sĩ số. Mã lớp và học kỳ xem trong trang của lớp. */
export default function ClassCards({ items, isTeacher }: { items: ClassSummary[]; isTeacher: boolean }) {
  return (
    <ul className="class-cards">
      {items.map((item) => (
        <li key={item.id}>
          <Link to={`/lop-hoc/${item.id}`}>
            <b>{item.name}</b>
            <span>{item.course_name ?? "Chưa gắn học phần"}</span>
            <span>{isTeacher ? `${item.student_count} sinh viên` : item.teacher_name}</span>
            {item.archived && <span>{termText(item)}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
