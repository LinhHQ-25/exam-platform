import { Link } from "react-router-dom";

export default function Wordmark({ light = false, to = "/" }: { light?: boolean; to?: string }) {
  return (
    <Link to={to} className={light ? "wordmark wordmark-light" : "wordmark"}>
      <span className="wordmark-mark" aria-hidden="true" />
      Exam Platform
    </Link>
  );
}
