import { Link } from "react-router-dom";

import QuickExam from "../components/home/QuickExam";
import Photo from "../components/Photo";
import PageLoading from "../components/PageLoading";
import { siteApi } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";

export default function TryOutPage() {
  useDocumentTitle("Làm thử đề mẫu");
  const { data: sets, error, reload } = useLoad(() => siteApi.samples());
  if (!sets) {
    return (
      <main className="try-page">
        {error ? (
          <div className="alert alert-danger" role="alert">
            {error.message}{" "}
            <button type="button" className="text-button" onClick={() => void reload()}>
              Thử lại
            </button>
          </div>
        ) : (
          <PageLoading />
        )}
      </main>
    );
  }
  return (
    <main className="try-page">
      <section className="your-turn panel-board" aria-labelledby="thu-suc-title">
        <div className="your-turn-photo" aria-hidden="true">
          <Photo name="thay-giao" alt="" />
        </div>
        {sets.length > 0 && <QuickExam slug={sets[0].slug} />}
      </section>
      <h2 className="try-title">Các đề mẫu đầy đủ</h2>
      <ul className="try-grid">
        {sets.map((set) => (
          <li key={set.slug} className="try-item">
            <div className="try-item-text">
              <h3>{set.title}</h3>
              <p>{set.description}</p>
              <p className="meta">
                {set.course}, {set.question_count} câu, {set.minutes} phút
                {set.has_multiple && ", có câu chọn nhiều đáp án"}
              </p>
            </div>
            <div className="try-item-actions">
              <Link className="btn btn-primary btn-small" to={`/thi-thu/${set.slug}/kiem-tra`}>
                Chế độ kiểm tra
              </Link>
              <Link className="btn btn-secondary btn-small" to={`/thi-thu/${set.slug}/on-tap`}>
                Chế độ ôn tập
              </Link>
            </div>
          </li>
        ))}
      </ul>
      <p className="try-note">
        Trong bài thi chính thức, câu trả lời được lưu lên máy chủ sau mỗi lần chọn, thời gian tính theo đồng hồ máy chủ và giảng
        viên có thể bật giám sát bằng camera. <Link to="/dang-ky">Tạo tài khoản</Link> để tham gia lớp học phần.
      </p>
    </main>
  );
}
