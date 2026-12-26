import { useRef } from "react";
import { Link } from "react-router-dom";

import { useEntrance } from "../../useOnScreen";
import Chalk from "../Chalk";
import LivePhoto, { type Shot } from "./LivePhoto";
import Petals from "./Petals";
import Words from "./Words";

const SHOTS: Shot[] = [
  { name: "quoc-hoc", alt: "Mặt tiền đỏ của Trường Quốc Học Huế với dòng chữ Hiền tài là nguyên khí quốc gia", from: [0.5, 0.5] },
];

/** Kết trang: cổng vòm tự mở ra mặt tiền Trường Quốc Học Huế, rồi mời mở lớp đầu tiên. */
export default function Gate() {
  const ref = useRef<HTMLElement>(null);
  const { seen, entered } = useEntrance(ref);
  return (
    <section ref={ref} className={entered ? "gate panel-board is-entered" : "gate panel-board"} aria-labelledby="mo-lop-title">
      <div className="gate-photo">
        <LivePhoto shots={SHOTS} shape="arch" visible={seen} entered={entered} />
      </div>
      <Petals count={20} visible={seen} />
      <div className="gate-text">
        <h2 id="mo-lop-title">
          <Words text="Bắt đầu cùng lớp của bạn" />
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
    </section>
  );
}
