import { useEffect, useRef } from "react";
import { NavLink } from "react-router-dom";

/** Ba góc nhìn của một bài giao: lúc đang thi, chất lượng đề và đối chiếu bài làm. */
export default function AssignmentTabs({ id }: { id: number }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    // Màn hình hẹp: đưa mục đang mở vào khung nhìn.
    const nav = ref.current;
    const active = nav?.querySelector<HTMLElement>(".active");
    if (nav && active) nav.scrollLeft = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
  }, []);
  return (
    <nav ref={ref} className="tabs page-tabs" aria-label="Các mục của bài giao">
      <NavLink to={`/bai-giao/${id}`} end>
        Phòng thi và điểm
      </NavLink>
      <NavLink to={`/bai-giao/${id}/phan-tich`}>Phân tích đề</NavLink>
      <NavLink to={`/bai-giao/${id}/doi-chieu`}>Đối chiếu bài làm</NavLink>
    </nav>
  );
}
