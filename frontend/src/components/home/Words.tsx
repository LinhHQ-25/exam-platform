import { Fragment, type CSSProperties } from "react";

/** Tiêu đề mà từng chữ trượt lên khỏi mép che, nối đuôi nhau. */
export default function Words({ text }: { text: string }) {
  return text.split(" ").map((word, index) => (
    <Fragment key={index}>
      {index > 0 && " "}
      <span className="word" style={{ "--i": index } as CSSProperties}>
        <span>{word}</span>
      </span>
    </Fragment>
  ));
}
