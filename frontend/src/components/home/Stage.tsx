import { useRef, useState, type CSSProperties } from "react";

import { useEntrance } from "../../useOnScreen";
import Chalk from "../Chalk";
import LivePhoto, { type Shot } from "./LivePhoto";
import Words from "./Words";

interface Scene {
  id: string;
  tab: string;
  title: string;
  text: string;
  shot: Shot;
}

const SCENES: Scene[] = [
  {
    id: "web-la-gi",
    tab: "Giới thiệu",
    title: "Một nơi cho mọi bài kiểm tra của lớp",
    text: "Exam Platform là hệ thống kiểm tra trực tuyến dành cho lớp học phần ở bậc đại học, từ lúc ra đề đến khi có điểm.",
    shot: { name: "san-truong", alt: "Sân trường nhiều cây xanh nhìn qua mái vòm gỗ", from: [0.74, 0.56] },
  },
  {
    id: "giang-vien",
    tab: "Giảng viên",
    title: "Giảng viên nhẹ việc hơn",
    text: "Bớt thời gian ra đề, coi thi và chấm bài để dành cho việc giảng dạy. Quyết định về điểm vẫn luôn thuộc về giảng viên.",
    shot: { name: "hoi-truong", alt: "Hội trường lớn với mái vòm trắng và hàng trăm ghế", from: [0.66, 0.3] },
  },
  {
    id: "sinh-vien",
    tab: "Sinh viên",
    title: "Sinh viên chủ động hơn",
    text: "Làm bài trên máy tính hoặc điện thoại, biết kết quả sớm và ôn lại được những gì mình còn yếu.",
    shot: { name: "ban-hoc", alt: "Bàn học nhìn từ trên xuống, một tay gõ laptop, một tay ghi chú", from: [0.8, 0.7] },
  },
  {
    id: "cong-bang",
    tab: "Công bằng",
    title: "Công bằng mà vẫn riêng tư",
    text: "Cả lớp thi trong cùng một điều kiện. Khi bài thi có giám sát, hình ảnh camera không rời khỏi thiết bị của sinh viên.",
    shot: { name: "hanh-lang", alt: "Hành lang lớp học ngập nắng", from: [0.7, 0.45] },
  },
];

const SHOTS = SCENES.map((scene) => scene.shot);

/**
 * Bốn ý giới thiệu trên nền ảnh trường lớp, tự chạy lần lượt.
 * Vạch vàng chính là đồng hồ: chạy tới chấm tiếp theo thì đổi cảnh, nên dừng vạch là dừng tất cả.
 * Người dùng bàn phím dừng lại ở một mục thì vạch cũng dừng để kịp đọc.
 */
export default function Stage() {
  const ref = useRef<HTMLElement>(null);
  const { seen, near, entered } = useEntrance(ref);
  const [{ active, leaving }, setScene] = useState({ active: 0, leaving: -1 });

  const show = (index: number) => setScene((now) => (now.active === index ? now : { active: index, leaving: now.active }));

  return (
    <section
      ref={ref}
      className={["stage panel-board", entered ? "is-entered" : "", near ? "" : "is-paused"].filter(Boolean).join(" ")}
      id="gioi-thieu"
      aria-label="Giới thiệu Exam Platform"
    >
      <LivePhoto shots={SHOTS} active={active} visible={seen} entered={entered} />
      <div className="stage-shade" />
      <div className="stage-copies">
        {SCENES.map((item, index) => (
          <div
            key={item.id}
            className={`stage-copy${index === active ? " is-active" : index === leaving ? " is-leaving" : ""}`}
            aria-hidden={index !== active}
          >
            <h2>
              <Words text={item.title} />
              <Chalk />
            </h2>
            <p>{item.text}</p>
          </div>
        ))}
      </div>
      <div className="stage-line">
        <span className="stage-track" aria-hidden="true">
          <span
            key={active}
            className={leaving >= 0 && leaving + 1 !== active ? "is-jump" : undefined}
            style={{ "--from": active / SCENES.length, "--to": (active + 1) / SCENES.length, "--was": (leaving + 1) / SCENES.length } as CSSProperties}
            onAnimationEnd={() => show((active + 1) % SCENES.length)}
          />
        </span>
        {SCENES.map((item, index) => (
          <button
            key={item.id}
            type="button"
            className={index < active ? "is-past" : index === active ? "is-active" : undefined}
            aria-current={index === active}
            onClick={() => show(index)}
          >
            <i aria-hidden="true" />
            <span>{item.tab}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
