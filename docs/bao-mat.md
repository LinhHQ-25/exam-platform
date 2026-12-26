# Bảo mật

Đối chiếu với OWASP ASVS 5.0 mức 1 (70 yêu cầu). Đây là tự đối chiếu, chưa có bên thứ ba kiểm tra xâm nhập.

| Kết quả | Số yêu cầu |
| --- | --- |
| Đạt, có trong mã nguồn hoặc tài liệu này | 49 |
| Đạt một phần | 1 (14.3.1, xem cuối trang) |
| Chỉ có hiệu lực khi chạy HTTPS lúc deploy | 6 (3.3.1, 3.4.1, 4.4.1, 12.1.1, 12.2.1, 12.2.2) |
| Không áp dụng vì không có chức năng đó (JWT, máy chủ OAuth, mã hoá đối xứng, trình soạn HTML, gọi lệnh hệ điều hành, CORS) | 14 |

## Cách làm theo từng chương

| Chương | Cách làm | Kiểm bằng |
| --- | --- | --- |
| V1 Mã hoá, làm sạch | Truy vấn qua SQLAlchemy, không ghép chuỗi SQL. React hiển thị mọi nội dung dạng chữ, không dùng `innerHTML`, `eval`. Tệp Excel xuất ra không chứa công thức do người dùng nhập. XML đọc bằng thư viện chặn thực thể ngoài | `test_security`, bandit |
| V2 Kiểm dữ liệu, nghiệp vụ | Xem [api.md](api.md). Thứ tự mở đề, làm bài, nộp bài được kiểm ở máy chủ và khoá dòng khi ghi | `test_contract`, `test_integrity` |
| V3 Giao diện web | CSP không cho mã viết thẳng trong trang, chặn nhúng vào trang khác. Cookie `HttpOnly`, `SameSite=Strict`, tiền tố `__Host-` khi có HTTPS. Yêu cầu ghi từ trang khác bị chặn theo `Origin`, kể cả đăng nhập. Không bật CORS | `test_security` |
| V4 API | Một kiểu lỗi duy nhất. WebSocket kiểm phiên, vai trò, `Origin` và kiểm lại theo nhịp ping | `test_contract`, `test_exam_flow` |
| V5 Tệp | Giới hạn dung lượng, số trang, độ bung của tệp nén; nội dung phải khớp phần mở rộng. Tệp gốc không được lưu, chỉ giữ phần chữ | `test_security` |
| V6 Đăng nhập | Argon2. Mật khẩu từ 8 ký tự, không bắt ký tự đặc biệt, chặn 10.000 mật khẩu phổ biến. Đặt lại bằng đường dẫn dùng một lần trong 30 phút | `test_public`, `test_security` |
| V7 Phiên | Token ngẫu nhiên 256 bit, database chỉ giữ mã băm. Hết hạn sau 12 giờ không dùng, tối đa 7 ngày. Đăng xuất, đổi mật khẩu, khoá tài khoản có hiệu lực ngay | `test_security` |
| V8 Phân quyền | Bảng bên dưới | `test_access` thử **mọi** đường dẫn bằng tài khoản lạ |
| V11 Mật mã | Argon2, HMAC-SHA-256, bộ sinh số ngẫu nhiên của hệ điều hành. Không tự chế thuật toán | |
| V13 Cấu hình | Khoá và mật khẩu nằm trong `.env`, không lên GitHub. PostgreSQL chỉ mở cho máy đang chạy. Trang tài liệu API tự ẩn khi deploy. Docker chạy bằng tài khoản thường | |
| V14 Dữ liệu cá nhân | Phản hồi API không được lưu đệm. Sinh viên không thấy email, mã số của nhau. Hình ảnh camera không rời khỏi máy sinh viên. Token không nằm trong địa chỉ trang | `test_classes` |
| V15 Thư viện | `requirements.lock` và `package-lock.json` cố định phiên bản kèm mã băm. Rà lỗ hổng bằng pip-audit, npm audit trong CI | CI |
| V16 Nhật ký, lỗi | Ghi đăng nhập, đăng nhập sai, sửa điểm, đổi đáp án, khoá tài khoản; ghi các lần bị từ chối 403, 413, 429. Lỗi máy chủ chỉ trả mã tra cứu, không lộ chi tiết | `test_contract` |

## Ai được làm gì

| | Khách | Sinh viên | Giảng viên |
| --- | --- | --- | --- |
| Trang giới thiệu, đề mẫu | Có | Có | Có |
| Lớp | Không | Lớp mình tham gia; không thấy email và mã số của bạn cùng lớp | Lớp mình phụ trách |
| Học phần, câu hỏi, đề, tài liệu | Không | Không | Của mình |
| Bài giao | Không | Của lớp mình; đáp án chỉ có sau khi được công bố | Của lớp mình phụ trách |
| Bài làm, điểm | Không | Của mình | Của lớp mình phụ trách |
| Đối chiếu bài làm, lịch sử điểm | Không | Không | Của lớp mình phụ trách |

Truy cập thứ không phải của mình luôn nhận 404, để không lộ là nó có tồn tại.

## Chống dò mật khẩu

| Theo | Giới hạn |
| --- | --- |
| Email và địa chỉ IP | 8 lần sai trong 15 phút |
| Một tài khoản, từ mọi địa chỉ | 40 lần sai trong 15 phút; địa chỉ đang có phiên đăng nhập của chủ tài khoản vẫn vào được, nên không ai cố tình khoá được người khác |
| Địa chỉ IP | 300 lần đăng nhập trong 5 phút, đủ cho cả giảng đường dùng chung mạng |
| Mã giảng viên, mã lớp, yêu cầu đặt lại mật khẩu | 10 lần/giờ, 15 lần/10 phút, 3 thư/giờ cho một email |

Bộ đếm nằm trong database, nên khởi động lại máy chủ hay chạy nhiều tiến trình cũng không vượt qua được.

## Cập nhật thư viện

Dependabot mở yêu cầu cập nhật mỗi tháng, CI rà lỗ hổng ở mỗi lần đẩy code. Lỗ hổng nghiêm trọng hoặc cao: vá trong 7 ngày. Mức khác: trong 30 ngày.

## Còn thiếu

- **Xác thực hai lớp cho giảng viên** và **xác minh email khi đăng ký**: ASVS xếp ở mức 2, chưa làm.
- **14.3.1**: câu trả lời chưa gửi được vẫn nằm trên máy sinh viên sau khi đăng xuất, để không mất bài. Máy dùng chung thì nên nộp bài xong rồi mới rời đi.
- Chưa có kiểm tra xâm nhập độc lập.
- Mã giảng viên dùng chung cho mọi giảng viên. Lộ mã thì phải đổi `TEACHER_CODE` trong `.env`.
