import { Plus } from "lucide-react";
import { Link } from "react-router-dom";

import { siteApi } from "../../lms";
import { useLoad } from "../../useLoad";
import Chalk from "../Chalk";
import Photo from "../Photo";

const count = (value: number) => value.toLocaleString("vi-VN");

/** Thông tin chung cho người mới biết tới trang web. */
export default function About() {
  const { data: site } = useLoad(() => siteApi.info());
  return (
    <section className="about panel-board" id="thong-tin" aria-labelledby="thong-tin-title">
      <div className="about-photo" aria-hidden="true">
        <Photo name="thay-giao" alt="" />
      </div>
      <div className="about-head">
        <h2 id="thong-tin-title">
          Thông tin chung
          <Chalk />
        </h2>
        <p>Những điều người mới thường muốn biết trước khi dùng.</p>
        {site && site.submissions > 0 && (
          <p className="about-live">
            Hiện có {count(site.teachers)} giảng viên, {count(site.students)} sinh viên, {count(site.classes)} lớp học phần và {count(site.submissions)} bài đã nộp.
          </p>
        )}
      </div>
      <div className="about-list">
        <details name="thong-tin" open>
          <summary>
            Ai có thể sử dụng? <Plus className="ic" aria-hidden="true" />
          </summary>
          <p>
            Giảng viên và sinh viên các lớp học phần bậc đại học, ở mọi ngành học có bài kiểm tra trắc nghiệm hoặc tự luận. Gia sư và lớp học
            ngoài trường dùng phần Kiểm tra nhanh, không cần lập học phần.
          </p>
        </details>
        <details name="thong-tin">
          <summary>
            Bắt đầu như thế nào? <Plus className="ic" aria-hidden="true" />
          </summary>
          <p>
            Sinh viên <Link to="/dang-ky">đăng ký tài khoản</Link> rồi nhập mã lớp do giảng viên gửi. Giảng viên đăng ký bằng mã của khoa, hoặc gửi
            minh chứng để quản trị viên duyệt. Người làm kiểm tra nhanh chỉ cần <Link to="/vao-thi">mã phòng</Link>, không phải đăng ký.
          </p>
        </details>
        <details name="thong-tin">
          <summary>
            Cần chuẩn bị thiết bị gì? <Plus className="ic" aria-hidden="true" />
          </summary>
          <p>Một máy tính hoặc điện thoại có trình duyệt và mạng Internet, không phải cài thêm phần mềm. Bài thi có giám sát thì cần camera; bài cho nộp ảnh viết tay thì cần điện thoại để chụp.</p>
        </details>
        <details name="thong-tin">
          <summary>
            Có thể xem thử trước không? <Plus className="ic" aria-hidden="true" />
          </summary>
          <p>
            Có. Trang <Link to="/thi-thu">Làm thử</Link> có sẵn các đề mẫu, không cần tài khoản. Chỉ điểm số được lưu ẩn danh để vẽ phổ điểm.
          </p>
        </details>
      </div>
    </section>
  );
}
