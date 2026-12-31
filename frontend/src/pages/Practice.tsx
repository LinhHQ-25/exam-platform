import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";

import EmptyState from "../components/EmptyState";
import Figures from "../components/Figures";
import PageLoading from "../components/PageLoading";
import PageProblem from "../components/PageProblem";
import PracticeRunner, { type PracticePort, type PracticeSet } from "../components/PracticeRunner";
import RichText from "../components/RichText";
import { practiceApi, reviewApi, siteApi, type PracticeCourse, type PracticeQuestion } from "../lms";
import { chapterName, clampCount } from "../practice";
import { useLoad } from "../useLoad";
import NotFoundPage from "./NotFound";

export function DemoPracticePage() {
  const { id, mode } = useParams();
  const { data, error, loading, reload } = useLoad(() => siteApi.sample(id ?? ""), [id]);
  if (mode !== "on-tap" && mode !== "kiem-tra") return <NotFoundPage />;
  if (loading) return <PageLoading />;
  if (error && error.status !== 404) return <PageProblem error={error} onRetry={() => void reload()} />;
  if (!data) return <NotFoundPage />;
  const set: PracticeSet = {
    title: data.title,
    course: data.course,
    minutes: data.minutes,
    slug: data.slug,
    questions: data.questions.map(({ text, options, answers, explanation }) => ({
      text,
      options,
      multiple: answers.length > 1,
      solution: { answers, explanation },
    })),
  };
  return <PracticeRunner key={`${data.slug}-${mode}`} set={set} mode={mode} exitTo="/thi-thu" exitLabel="Về trang Làm thử" />;
}

export function ReviewPracticePage() {
  const { id, mode } = useParams();
  const assignmentId = Number(id);
  const { data, error, loading, reload } = useLoad(() => reviewApi.get(assignmentId), [assignmentId]);
  if (mode !== "on-tap" && mode !== "kiem-tra") return <NotFoundPage />;
  if (loading) return <PageLoading />;
  if (error || !data) return <PageProblem error={error} onRetry={() => void reload()} />;
  const back = "/on-tap?muc=de-da-dong";
  const questions = data.questions
    .filter((question) => question.kind !== "essay" && question.choices.length > 1)
    .map((question) => ({
      text: question.content,
      images: question.images,
      options: question.choices.map((choice) => choice.content),
      multiple: question.kind === "multiple",
      solution: {
        answers: question.choices.flatMap((choice, index) => (choice.is_correct ? [index] : [])),
        explanation: question.explanation,
      },
    }));
  if (questions.length === 0)
    return (
      <div className="page">
        <EmptyState title="Đề này chỉ có câu tự luận">
          Chế độ ôn tập chỉ chấm được câu trắc nghiệm. <Link to={back}>Về danh sách ôn tập</Link>
        </EmptyState>
        <ol className="review">
          {data.questions.map((question, index) => (
            <li key={question.id} className="review-item">
              <p className="review-question">
                Câu {index + 1}. <RichText text={question.content} />
              </p>
              <Figures images={question.images} label={`câu ${index + 1}`} />
              {question.explanation && (
                <p className="review-explanation">
                  <b>Đáp án gợi ý: </b>
                  <RichText text={question.explanation} />
                </p>
              )}
            </li>
          ))}
        </ol>
      </div>
    );
  const set: PracticeSet = {
    title: data.title,
    course: data.course_name ?? data.class_name,
    minutes: Math.max(5, Math.round(questions.length * 1.2)),
    questions,
  };
  return <PracticeRunner key={`${data.assignment_id}-${mode}`} set={set} mode={mode} exitTo={back} exitLabel="Về danh sách ôn tập" />;
}

/** Một lượt ôn từ kho ôn tập của học phần. */
function PoolSession({ course, chapter, first, onMore }: { course: PracticeCourse; chapter: string | null; first: PracticeQuestion[]; onMore: () => void }) {
  const [paper, setPaper] = useState({ turn: 0, questions: first });
  const { set, port } = useMemo(() => {
    const { questions } = paper;
    const set: PracticeSet = {
      title: chapter === null ? "Ôn ngẫu nhiên" : chapterName(chapter),
      course: course.name,
      minutes: 0,
      questions: questions.map((question) => ({
        text: question.content,
        images: question.images,
        options: question.choices.map((choice) => choice.content),
        multiple: question.kind === "multiple",
        solution: null,
      })),
    };
    const port: PracticePort = {
      check: async (index, picks) => {
        const { id, choices } = questions[index];
        const verdict = await practiceApi.answer(
          course.course_id,
          id,
          picks.map((pick) => choices[pick].id),
        );
        return {
          answers: choices.flatMap((choice, position) => (verdict.correct_ids.includes(choice.id) ? [position] : [])),
          explanation: verdict.explanation,
        };
      },
      onMore,
      onWrong: (indexes) => setPaper(({ turn }) => ({ turn: turn + 1, questions: indexes.map((index) => questions[index]) })),
    };
    return { set, port };
  }, [chapter, course, onMore, paper]);
  return <PracticeRunner key={paper.turn} set={set} mode="on-tap" port={port} exitTo={`/on-tap/hoc-phan/${course.course_id}`} exitLabel="Về học phần" />;
}

export function PoolPracticePage() {
  const { id } = useParams();
  const courseId = Number(id);
  const [params] = useSearchParams();
  const [turn, setTurn] = useState(0);
  const chapter = params.get("chuong");
  const onlyWrong = params.get("sai") === "1";
  const count = clampCount(params.get("so"));
  const { data, error, loading, reload } = useLoad(async () => {
    const [course, questions] = await Promise.all([
      practiceApi.course(courseId),
      practiceApi.draw(courseId, { chapter, count, onlyWrong }),
    ]);
    return { course, questions, turn };
  }, [courseId, chapter, count, onlyWrong, turn]);
  const more = useMemo(() => () => setTurn((value) => value + 1), []);

  if (error) return <PageProblem error={error} onRetry={() => void reload()} />;
  if (loading || !data) return <PageLoading />;
  if (data.questions.length === 0)
    return (
      <div className="page">
        <EmptyState title={onlyWrong ? "Không còn câu nào làm sai" : "Phần này chưa có câu nào để ôn"}>
          <Link to={`/on-tap/hoc-phan/${courseId}`}>Về học phần</Link> để chọn chương khác.
        </EmptyState>
      </div>
    );
  return <PoolSession key={data.turn} course={data.course} chapter={chapter} first={data.questions} onMore={more} />;
}
