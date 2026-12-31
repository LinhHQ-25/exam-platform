import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { siteApi } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";

const UPDATED = "31 tháng 12, 2026";

function Contact() {
  const { data } = useLoad(() => siteApi.info());
  return data?.contact ? <a href={`mailto:${data.contact}`}>{data.contact}</a> : <>quản trị viên của trang</>;
}

function Page({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  useDocumentTitle(title);
  return (
    <article className="legal">
      <h1>{title}</h1>
      <p className="legal-intro">{intro}</p>
      {children}
      <p className="legal-date">Cập nhật {UPDATED}.</p>
    </article>
  );
}

export function PrivacyPage() {
  return (
    <Page title="Quyền riêng tư" intro="Trang này giữ những gì về bạn, để làm gì, trong bao lâu, và bạn làm được gì với dữ liệu đó.">
      <section>
        <h2>Dữ liệu được giữ</h2>
        <table>
          <thead>
            <tr>
              <th scope="col">Dữ liệu</th>
              <th scope="col">Dùng để</th>
              <th scope="col">Giữ trong</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Họ tên, email, vai trò, mã số sinh viên. Mật khẩu chỉ lưu ở dạng băm, không ai đọc lại được.</td>
              <td>Đăng nhập, lập danh sách lớp và bảng điểm</td>
              <td>Tới khi bạn đóng tài khoản</td>
            </tr>
            <tr>
              <td>Bài làm (gồm cả ảnh chụp bài viết tay), điểm, nhận xét, phúc khảo</td>
              <td>Chấm điểm và tra cứu lại</td>
              <td>Tới khi giảng viên xoá lớp</td>
            </tr>
            <tr>
              <td>Sự kiện khi thi có giám sát, ví dụ “rời trang 12 giây”</td>
              <td>Để giảng viên xem lại bài làm</td>
              <td>Cùng với bài làm</td>
            </tr>
            <tr>
              <td>Tiến độ ôn tập: câu nào đã ôn, đúng hay sai</td>
              <td>Để bạn ôn lại câu còn sai</td>
              <td>Tới khi bạn đóng tài khoản</td>
            </tr>
            <tr>
              <td>Thiết bị đang đăng nhập: loại trình duyệt, địa chỉ IP</td>
              <td>Để bạn nhận ra và đăng xuất thiết bị lạ</td>
              <td>Nhiều nhất 7 ngày</td>
            </tr>
            <tr>
              <td>Nhật ký thao tác quan trọng, kèm địa chỉ IP</td>
              <td>Truy lại ai đã sửa điểm, phát hiện đăng nhập lạ</td>
              <td>24 tháng</td>
            </tr>
            <tr>
              <td>Giấy tờ chứng minh là giảng viên</td>
              <td>Để quản trị viên duyệt</td>
              <td>30 ngày sau khi có kết quả</td>
            </tr>
            <tr>
              <td>Tên và bài làm của người vào kiểm tra nhanh bằng mã</td>
              <td>Chấm điểm cho người tổ chức</td>
              <td>Tới khi người tổ chức xoá bài</td>
            </tr>
          </tbody>
        </table>
        <p>Trang làm thử chỉ lưu điểm số, không kèm tên hay địa chỉ của ai.</p>
      </section>
      <section>
        <h2>Camera</h2>
        <p>
          Bài thi có giám sát dùng camera để nhận ra khuôn mặt, điện thoại và sách vở. Việc nhận diện chạy ngay trên thiết bị của bạn. Hình ảnh không được ghi lại
          và không gửi đi đâu; chỉ kết quả như “không thấy khuôn mặt” được gửi về cho giảng viên.
        </p>
      </section>
      <section>
        <h2>Ai xem được</h2>
        <ul>
          <li>Giảng viên phụ trách lớp xem được họ tên, mã số, email và bài làm của sinh viên trong lớp đó.</li>
          <li>Về việc ôn tập, giảng viên chỉ thấy số liệu chung như có bao nhiêu người đã ôn, câu nào nhiều người sai; không thấy ai sai câu nào.</li>
          <li>Bạn cùng lớp chỉ thấy họ tên của nhau.</li>
          <li>Quản trị viên xem được thông tin tài khoản và nhật ký, không xem được đề, bài làm hay điểm của lớp nào.</li>
        </ul>
      </section>
      <section>
        <h2>Dữ liệu gửi ra ngoài</h2>
        <ul>
          <li>Thư chứa mã xác nhận đi qua nhà cung cấp email.</li>
          <li>Khi trang có bật AI, câu hỏi, barem, đoạn tài liệu liên quan và bài tự luận, kể cả ảnh bài viết tay, được gửi tới dịch vụ AI để gợi ý điểm. Họ tên, email và mã số không gửi kèm; đừng viết tên lên trang giấy nếu bạn không muốn tên đi cùng ảnh.</li>
          <li>Trang không có quảng cáo, không nhúng mã theo dõi và không bán dữ liệu cho ai.</li>
        </ul>
      </section>
      <section>
        <h2>Cookie</h2>
        <p>Chỉ có cookie cần thiết: một để giữ đăng nhập, một để giữ chỗ trong phòng kiểm tra nhanh, một để điện thoại gửi ảnh bài viết tay (tự hết hạn sau 15 phút). Trình duyệt còn giữ tạm câu trả lời chưa gửi được khi mất mạng.</p>
      </section>
      <section>
        <h2>Quyền của bạn</h2>
        <p>
          Trong trang <Link to="/tai-khoan">Tài khoản</Link>, bạn sửa được thông tin, tải về bản sao dữ liệu của mình và đóng tài khoản. Sinh viên đã nộp bài thì họ
          tên, mã số và điểm vẫn nằm trong sổ điểm của lớp sau khi đóng tài khoản. Cần giúp thêm, hãy liên hệ <Contact />.
        </p>
      </section>
    </Page>
  );
}

export function TermsPage() {
  return (
    <Page title="Điều khoản sử dụng" intro="Những điều người dùng và người vận hành trang này thống nhất với nhau.">
      <section>
        <h2>Tài khoản</h2>
        <ul>
          <li>Dùng họ tên và mã số thật, vì giảng viên dựa vào đó để ghi điểm.</li>
          <li>Mỗi người giữ tài khoản của mình, không cho mượn và không làm bài thay người khác.</li>
          <li>Tài khoản dùng để thi hộ, dò đề hoặc phá hoại hệ thống có thể bị khoá.</li>
        </ul>
      </section>
      <section>
        <h2>Người ra đề</h2>
        <ul>
          <li>Bạn chịu trách nhiệm về nội dung đề, tài liệu và hình ảnh đưa lên, gồm cả quyền sử dụng chúng.</li>
          <li>Báo trước cho người làm bài khi có giám sát bằng camera.</li>
          <li>Chỉ dùng thông tin của người học cho việc giảng dạy.</li>
        </ul>
      </section>
      <section>
        <h2>Điểm số</h2>
        <ul>
          <li>Điểm AI gợi ý và các cảnh báo giám sát, đối chiếu bài chỉ để tham khảo. Giảng viên là người quyết định.</li>
          <li>Sinh viên gửi phúc khảo trong thời hạn ghi ở từng bài.</li>
          <li>Điểm chính thức của học phần theo quy định của trường bạn học.</li>
        </ul>
      </section>
      <section>
        <h2>Trang web</h2>
        <ul>
          <li>
            Exam Platform là dự án có <a href="https://github.com/LinhHQ-25/exam-platform">mã nguồn công khai</a>, dùng miễn phí và không cam kết chạy liên tục. Hãy xuất bảng
            điểm ra tệp Excel để lưu riêng.
          </li>
          <li>Phát hiện lỗi hoặc lỗ hổng, hãy báo cho <Contact />. Đừng thử tấn công trên bài thi thật.</li>
          <li>Điều khoản có thể thay đổi; ngày cập nhật ghi ở cuối trang.</li>
        </ul>
      </section>
      <p>
        Cách trang này giữ dữ liệu cá nhân nằm ở trang <Link to="/quyen-rieng-tu">Quyền riêng tư</Link>.
      </p>
    </Page>
  );
}
