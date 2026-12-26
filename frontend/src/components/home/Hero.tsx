import { useRef } from "react";
import { Link } from "react-router-dom";

import { useOnScreen } from "../../useOnScreen";
import Chalk from "../Chalk";
import LivePhoto, { type Shot } from "./LivePhoto";
import Petals from "./Petals";

const SHOTS: Shot[] = [{ name: "thay-giao", alt: "Bàn tay đang viết phấn trên bảng xanh", from: [0.13, 0.62] }];
const TONE = { hue: -14, saturate: 0.95, contrast: 1 };

/** Đầu trang: tiêu đề hiện dần trên tấm bảng thật, ngay cạnh bàn tay đang viết phấn. */
export default function Hero() {
  const ref = useRef<HTMLElement>(null);
  const seen = useOnScreen(ref);
  return (
    <section ref={ref} className="board panel-board">
      <div className="board-photo">
        <LivePhoto shots={SHOTS} tone={TONE} visible={seen} eager />
      </div>
      <Petals visible={seen} />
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
