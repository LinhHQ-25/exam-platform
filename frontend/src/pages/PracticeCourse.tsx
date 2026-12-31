import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import ElementTile from "../components/ElementTile";
import PageLoading from "../components/PageLoading";
import PageProblem from "../components/PageProblem";
import StudyMeter from "../components/StudyMeter";
import { practiceApi } from "../lms";
import { chapterName, COUNTS, sessionLink } from "../practice";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";

/** Kho ôn tập của một học phần: ôn ngẫu nhiên cả học phần, hoặc chọn từng chương. */
export default function PracticeCoursePage() {
  const { id } = useParams();
  const courseId = Number(id);
  const { data, error, loading, reload } = useLoad(() => practiceApi.course(courseId), [courseId]);
  const [count, setCount] = useState(COUNTS[0]);
  useDocumentTitle(data ? `Ôn tập ${data.name}` : "Ôn tập");

  if (loading && !data) return <PageLoading />;
  if (!data) return <PageProblem error={error} onRetry={() => void reload()} />;
  const size = Math.min(count, data.total);

  return (
    <div className="page page-wide">
      <nav className="breadcrumb" aria-label="Vị trí">
        <Link to="/on-tap">Ôn tập</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{data.name}</span>
      </nav>
      <header className="course-head">
        <ElementTile subject={{ name: data.name }} size="md" />
        <div>
          <h1 className="page-title">{data.name}</h1>
          {data.code && <p className="course-code">{data.code}</p>}
        </div>
      </header>

      <div className="study-layout">
        <aside className="panel study-start" aria-labelledby="on-ngau-nhien">
          <h2 id="on-ngau-nhien" className="section-title">
            Ôn ngẫu nhiên mọi chương
          </h2>
          <StudyMeter done={data.done} wrong={data.wrong} total={data.total} />
          <div className="chip-row" role="group" aria-label="Số câu mỗi lượt">
            {COUNTS.filter((_, index) => index === 0 || data.total > COUNTS[index - 1]).map((value) => (
              <button key={value} type="button" className="chip" aria-pressed={count === value} onClick={() => setCount(value)}>
                {Math.min(value, data.total)} câu
              </button>
            ))}
          </div>
          <Link className="btn btn-primary btn-block" to={sessionLink(courseId, { count })}>
            Ôn {size} câu
          </Link>
          {data.wrong > 0 && (
            <Link className="btn btn-secondary btn-block" to={sessionLink(courseId, { count: 50, wrong: true })}>
              Làm lại {Math.min(50, data.wrong)} câu còn sai
            </Link>
          )}
        </aside>

        <section aria-labelledby="theo-chuong">
          <h2 id="theo-chuong" className="sr-only">
            Ôn theo chương
          </h2>
          <ul className="list-panel study-chapters">
            {data.chapters.map((item) => (
              <li key={item.chapter}>
                <b>{chapterName(item.chapter)}</b>
                <StudyMeter done={item.done} wrong={item.wrong} total={item.total} />
                <Link
                  className="btn btn-secondary"
                  to={sessionLink(courseId, { chapter: item.chapter, count })}
                  aria-label={`Ôn ${chapterName(item.chapter)}`}
                >
                  Ôn<span className="only-wide"> chương này</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
