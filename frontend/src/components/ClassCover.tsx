import { Link } from "react-router-dom";

import { formatSchoolYear, type ClassSummary } from "../classes";
import { subjectOf } from "../data/library";
import { subjectStyle } from "./ElementTile";

// Bìa vở có nhãn vở, ghi tên lớp, môn và năm học như học sinh vẫn viết tay.
export default function ClassCover({ item, isTeacher }: { item: ClassSummary; isTeacher: boolean }) {
  const subject = subjectOf(item.subject_id);
  return (
    <article className="class-card" style={subjectStyle(subject)}>
      <Link to={`/lop-hoc/${item.id}`} className="cover">
        <span className="cover-label">
          <span className="cover-line">
            Lớp <em>{item.name}</em>
          </span>
          <span className="cover-line">
            Môn <em>{subject.name}</em>
          </span>
          <span className="cover-line">
            Năm học <em>{formatSchoolYear(item.school_year)}</em>
          </span>
        </span>
        <span className="sr-only">, mở lớp</span>
      </Link>
      <div className="class-card-meta">
        <span>{item.student_count} học sinh</span>
        {isTeacher && item.code ? (
          <span>
            Mã lớp <strong className="class-code-inline">{item.code}</strong>
          </span>
        ) : (
          <span>GV {item.teacher_name}</span>
        )}
      </div>
    </article>
  );
}
