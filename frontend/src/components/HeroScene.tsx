import { useEffect, useState } from "react";

import { SUBJECTS } from "../data/library";
import { useReducedMotion } from "../useReducedMotion";
import AnimatedSheet from "./AnimatedSheet";
import Countdown from "./Countdown";
import ElementTile from "./ElementTile";

const FEED = [
  { who: "Lê Ngọc Hân", what: "vừa nộp bài Kiểm tra 15 phút", tag: "9,5 điểm", tone: "score" },
  { who: "Trần Gia Bảo", what: "đã vào lớp 12A3 bằng mã lớp", tag: "Lớp mới", tone: "info" },
  { who: "Cô Trần Thu Hà", what: "công khai đề Câu bị động", tag: "Thư viện", tone: "lib" },
  { who: "Phạm Đức Minh", what: "ôn xong đề Dao động điều hoà", tag: "5/5 câu", tone: "score" },
];

// Cảnh minh hoạ ở đầu trang chủ. Chỉ để trang trí nên ẩn với trình đọc màn hình.
export default function HeroScene() {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reduced) return;
    const timer = window.setInterval(() => setIndex((value) => (value + 1) % FEED.length), 2600);
    return () => window.clearInterval(timer);
  }, [reduced]);

  const item = FEED[index];
  const floating = [SUBJECTS[0], SUBJECTS[2], SUBJECTS[3], SUBJECTS[4]];

  return (
    <div className="scene" aria-hidden="true">
      <span className="scene-blob scene-blob-a" />
      <span className="scene-blob scene-blob-b" />
      {floating.map((subject, position) => (
        <span key={subject.id} className={`scene-float scene-float-${position}`}>
          <ElementTile subject={subject} size="md" />
        </span>
      ))}
      <div className="scene-sheet">
        <AnimatedSheet />
      </div>
      <span className="sticky-note scene-note">
        Mã lớp
        <strong>7K2Q9M</strong>
      </span>
      <span className="scene-clock">
        <Countdown />
      </span>
      <div className="scene-feed">
        <div key={index} className="feed-card">
          <span className="feed-avatar">{item.who.split(" ").pop()?.charAt(0)}</span>
          <span className="feed-text">
            <b>{item.who}</b> {item.what}
          </span>
          <span className={`feed-tag feed-tag-${item.tone}`}>{item.tag}</span>
        </div>
      </div>
    </div>
  );
}
