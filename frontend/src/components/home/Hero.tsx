import { useCallback, useRef, type PointerEvent } from "react";
import { Link } from "react-router-dom";

import { useReducedMotion } from "../../useReducedMotion";
import { useScroll } from "../../useScroll";
import Chalk from "../Chalk";
import Photo from "../Photo";
import Petals from "./Petals";

/** Đầu trang: tiêu đề hiện dần trên tấm bảng thật, ngay cạnh bàn tay đang viết phấn. */
export default function Hero() {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLElement>(null);

  useScroll(
    ref,
    useCallback((box, _viewport, node) => node.style.setProperty("--scroll", String(Math.max(0, Math.min(1, -box.top / box.height)))), []),
  );

  function lean(event: PointerEvent<HTMLElement>) {
    if (reduced || event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--mx", String((event.clientX - box.left) / box.width - 0.5));
    event.currentTarget.style.setProperty("--my", String((event.clientY - box.top) / box.height - 0.5));
  }

  return (
    <section ref={ref} className="board panel-board" onPointerMove={lean}>
      <div className="board-photo">
        <Photo name="thay-giao" alt="Bàn tay đang viết phấn trên bảng xanh" eager />
      </div>
      <Petals />
      <div className="board-text">
        <h1>
          <span className="chalk-line">Kiểm tra trực tuyến</span>
          <span className="chalk-line">
            cho lớp học phần
            <Chalk />
          </span>
        </h1>
        <p>Exam Platform giúp giảng viên và sinh viên đại học tổ chức, làm bài và nhận kết quả kiểm tra trên cùng một trang web.</p>
        <div className="board-actions">
          <Link className="btn btn-large board-primary" to="/dang-ky">
            Đăng ký tài khoản
          </Link>
          <a className="btn btn-large board-secondary" href="#gioi-thieu">
            Tìm hiểu thêm
          </a>
        </div>
      </div>
    </section>
  );
}
