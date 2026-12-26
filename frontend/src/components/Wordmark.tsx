import { Link } from "react-router-dom";

// Dấu nhận diện: ô tròn tô kín như trên phiếu trả lời trắc nghiệm.
export default function Wordmark({ light = false, to = "/" }: { light?: boolean; to?: string }) {
  return (
    <Link to={to} className={light ? "wordmark wordmark-light" : "wordmark"}>
      <span className="wordmark-mark" aria-hidden="true">
        <i />
        <i />
        <i className="is-filled" />
        <i />
      </span>
      Exam Platform
    </Link>
  );
}
