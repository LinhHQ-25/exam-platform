import type { ParsedQuestion } from "../../quickParse";
import { quickProblem, type QuickInput, type QuickMode, type QuickShow, type QuickTest } from "../../quick";
import { fromLocalInput, toLocalInput } from "../../lms";

/** Một câu đang soạn. `key` chỉ dùng trong giao diện, số thứ tự thật do máy chủ đánh. */
export interface DraftQuestion extends ParsedQuestion {
  key: number;
}

export interface Draft {
  title: string;
  mode: QuickMode;
  duration: string;
  shuffle: boolean;
  show: QuickShow;
  endsAt: string;
  roster: string;
  questions: DraftQuestion[];
}

let lastKey = 0;
export const withKey = (question: ParsedQuestion): DraftQuestion => ({ ...question, key: (lastKey += 1) });

export const blankQuestion = (): DraftQuestion =>
  withKey({ kind: "single", text: "", images: [], options: ["", "", "", ""], answers: [], accepts: [], explanation: "" });

export function draftOf(test: QuickTest | null): Draft {
  return {
    title: test?.title ?? "",
    mode: test?.mode ?? "together",
    duration: String(test?.duration_minutes ?? 15),
    shuffle: test?.shuffle ?? true,
    show: test?.show_result ?? "score",
    endsAt: test?.mode === "anytime" && test.ends_at ? toLocalInput(new Date(test.ends_at)) : "",
    roster: (test?.roster ?? []).join("\n"),
    questions: (test?.questions ?? []).map(({ kind, text, images, options, answers, accepts, explanation }) =>
      withKey({ kind, text, images, options, answers, accepts, explanation }),
    ),
  };
}

export const rosterNames = (text: string) =>
  text
    .split("\n")
    // Dán từ Excel hay sổ điểm thường kèm số thứ tự ở đầu dòng.
    .map((line) => line.replace(/^\s*\d+\s*[.)\t]?\s+/, "").replace(/\s+/g, " ").trim())
    .filter((name) => name.length >= 2);

export function inputOf(draft: Draft): QuickInput {
  const minutes = Math.round(Number(draft.duration));
  return {
    title: draft.title.trim().length >= 2 ? draft.title.trim() : "Bài kiểm tra chưa đặt tên",
    mode: draft.mode,
    duration_minutes: Number.isFinite(minutes) ? Math.min(300, Math.max(1, minutes)) : 15,
    shuffle: draft.shuffle,
    show_result: draft.show,
    ends_at: draft.mode === "anytime" && draft.endsAt ? fromLocalInput(draft.endsAt) : null,
    roster: rosterNames(draft.roster),
    // Câu chưa gõ nội dung thì để lại trên trang, chưa gửi đi.
    questions: draft.questions
      .filter((question) => question.text.trim())
      .map(({ kind, text, images, options, answers, accepts, explanation }) => ({
        kind,
        text,
        images,
        // Phương án trống gửi bằng một dấu cách; máy chủ bỏ đi và tự dời số thứ tự của đáp án đúng.
        options: kind === "short" ? [] : options.map((option) => option.trim() || " "),
        answers: kind === "short" ? [] : answers,
        accepts: kind === "short" ? accepts.map((item) => item.trim()).filter(Boolean) : [],
        explanation,
      })),
  };
}

/** Những chỗ còn thiếu trước khi mở được phòng. */
export function unfinished(draft: Draft): { key: number; number: number; text: string }[] {
  return draft.questions
    .map((question, index) => ({ key: question.key, number: index + 1, text: quickProblem(question) }))
    .filter((item) => item.text);
}
