import { useCallback, useRef, useState } from "react";

import { useScroll } from "../../useScroll";
import Chalk from "../Chalk";
import Photo, { type PhotoName } from "../Photo";

interface Scene {
  id: string;
  tab: string;
  title: string;
  text: string;
  photo: PhotoName;
  alt: string;
}

const SCENES: Scene[] = [
  {
    id: "web-la-gi",
    tab: "Giới thiệu",
    title: "Một nơi cho mọi bài kiểm tra của lớp",
    text: "Exam Platform là hệ thống kiểm tra trực tuyến dành cho lớp học phần ở bậc đại học, từ lúc ra đề đến khi có điểm.",
    photo: "san-truong",
    alt: "Sân trường nhiều cây xanh nhìn qua mái vòm gỗ",
  },
  {
    id: "giang-vien",
    tab: "Giảng viên",
    title: "Giảng viên nhẹ việc hơn",
    text: "Bớt thời gian ra đề, coi thi và chấm bài để dành cho việc giảng dạy. Quyết định về điểm vẫn luôn thuộc về giảng viên.",
    photo: "hoi-truong",
    alt: "Hội trường lớn với mái vòm trắng và hàng trăm ghế",
  },
  {
    id: "sinh-vien",
    tab: "Sinh viên",
    title: "Sinh viên chủ động hơn",
    text: "Làm bài trên máy tính hoặc điện thoại, biết kết quả sớm và ôn lại được những gì mình còn yếu.",
    photo: "ban-hoc",
    alt: "Bàn học nhìn từ trên xuống, một tay gõ laptop, một tay ghi chú",
  },
  {
    id: "cong-bang",
    tab: "Công bằng",
    title: "Công bằng mà vẫn riêng tư",
    text: "Cả lớp thi trong cùng một điều kiện. Khi bài thi có giám sát, hình ảnh camera không rời khỏi thiết bị của sinh viên.",
    photo: "hanh-lang",
    alt: "Hành lang lớp học ngập nắng",
  },
];

/** Bốn ý giới thiệu trên nền ảnh trường lớp: cuộn tới đâu đổi ảnh và lời tới đó. */
export default function Stage() {
  const ref = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);

  useScroll(
    ref,
    useCallback((box, viewport, node) => {
      const travel = box.height - viewport;
      const progress = Math.max(0, Math.min(1, -box.top / travel));
      node.style.setProperty("--p", progress.toFixed(4));
      setActive(Math.min(SCENES.length - 1, Math.floor(progress * SCENES.length * 0.999)));
    }, []),
  );

  function jump(index: number) {
    const node = ref.current;
    if (!node) return;
    const travel = node.offsetHeight - window.innerHeight;
    const top = node.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + (travel * (index + 0.5)) / SCENES.length, behavior: "smooth" });
  }

  const scene = SCENES[active];
  return (
    <section ref={ref} className="stage" id="gioi-thieu" aria-label="Giới thiệu Exam Platform">
      <div className="stage-frame panel-board">
        {SCENES.map((item, index) => (
          <div
            key={item.id}
            className={["stage-photo", index <= active ? "is-open" : "", index < active - 1 ? "is-covered" : ""].join(" ")}
            aria-hidden={index !== active}
          >
            <Photo name={item.photo} alt={index === active ? item.alt : ""} />
          </div>
        ))}
        <div className="stage-copy" key={scene.id}>
          <h2>
            {scene.title}
            <Chalk />
          </h2>
          <p>{scene.text}</p>
        </div>
        <div className="stage-line">
          {SCENES.map((item, index) => (
            <button
              key={item.id}
              type="button"
              className={index < active ? "is-past" : index === active ? "is-active" : undefined}
              aria-current={index === active}
              onClick={() => jump(index)}
            >
              <i aria-hidden="true" />
              <span>{item.tab}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
