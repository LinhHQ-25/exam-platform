import { useCallback, useRef } from "react";
import { Link } from "react-router-dom";

import { useScroll } from "../../useScroll";
import Chalk from "../Chalk";
import Photo from "../Photo";
import Petals from "./Petals";

/** Kết trang: cổng vòm mở theo tay cuộn ra mặt tiền Trường Quốc Học Huế, rồi mời mở lớp đầu tiên. */
export default function Gate() {
  const ref = useRef<HTMLElement>(null);
  useScroll(
    ref,
    useCallback((box, viewport, node) => {
      const progress = Math.max(0, Math.min(1, (viewport * 0.35 - box.top) / (box.height - viewport * 0.75)));
      node.style.setProperty("--p", progress.toFixed(4));
      node.classList.toggle("is-open", progress > 0.62);
    }, []),
  );
  return (
    <section ref={ref} className="gate" aria-labelledby="mo-lop-title">
      <div className="gate-frame panel-board">
        <div className="gate-photo">
          <Photo name="quoc-hoc" alt="Mặt tiền đỏ của Trường Quốc Học Huế với dòng chữ Hiền tài là nguyên khí quốc gia" />
        </div>
        <Petals />
        <div className="gate-text">
          <h2 id="mo-lop-title">
            Bắt đầu cùng lớp của bạn
            <Chalk />
          </h2>
          <p>Tạo tài khoản, vào lớp học phần và sẵn sàng cho bài kiểm tra đầu tiên.</p>
          <div className="board-actions">
            <Link className="btn btn-large board-primary" to="/dang-ky?vai-tro=giang-vien">
              Tôi là giảng viên
            </Link>
            <Link className="btn btn-large board-secondary" to="/dang-ky">
              Tôi là sinh viên
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
