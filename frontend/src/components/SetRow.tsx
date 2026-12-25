import { Link } from "react-router-dom";

import { formatDate, subjectOf, teacherOf, type QuestionSet } from "../data/library";
import ElementTile, { subjectStyle } from "./ElementTile";

export default function SetRow({ set }: { set: QuestionSet }) {
  const subject = subjectOf(set.subjectId);
  const teacher = teacherOf(set.teacherId);
  return (
    <article className="set-row" style={subjectStyle(subject)}>
      <ElementTile subject={subject} size="sm" />
      <div className="set-row-main">
        <h3 className="set-row-title">
          <Link to={`/de/${set.id}`}>{set.title}</Link>
        </h3>
        <div className="set-row-tags">
          <span className="tag tag-subject">
            {subject.name} {set.grade}
          </span>
          <span className="tag">{set.kind}</span>
          <span className="tag tag-plain">{set.book}</span>
        </div>
        {teacher && (
          <p className="set-row-teacher">
            <Link to={`/giao-vien/${teacher.id}`}>{teacher.name}</Link>, {teacher.school}, {teacher.province}
            <span className="set-row-date">, đăng {formatDate(set.publishedAt)}</span>
          </p>
        )}
      </div>
      <div className="set-row-side">
        <dl className="set-row-stats">
          <div>
            <dt>Số câu</dt>
            <dd>{set.questions.length}</dd>
          </div>
          <div>
            <dt>Thời gian</dt>
            <dd>{set.minutes} phút</dd>
          </div>
        </dl>
        <Link className="btn btn-secondary btn-small" to={`/de/${set.id}/on-tap`}>
          Ôn tập
        </Link>
      </div>
    </article>
  );
}
