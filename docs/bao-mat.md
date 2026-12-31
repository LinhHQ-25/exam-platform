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
| V5 Tệp | Giới hạn dung lượng, số trang, độ bung của tệp nén; nội dung phải khớp phần mở rộng. Tài liệu chỉ giữ phần chữ; đề Word chỉ giữ phần chữ, công thức và hình, không lưu tệp gốc; riêng minh chứng giảng viên được lưu có thời hạn. Ảnh bài viết tay kiểm theo nội dung thật, tối đa 4 MB mỗi ảnh và 6 ảnh mỗi câu | `test_security`, `test_teacher_requests`, `test_pictures`, `test_photos` |
| V6 Đăng nhập | Argon2. Mật khẩu từ 8 ký tự, không bắt ký tự đặc biệt, chặn 10.000 mật khẩu phổ biến. Xác nhận email và đặt lại mật khẩu bằng mã sáu số gửi qua thư. Xác thực hai lớp bằng ứng dụng trên điện thoại, ai cũng bật được | `test_mail`, `test_account`, `test_security` |
| V7 Phiên | Token ngẫu nhiên 256 bit, database chỉ giữ mã băm. Hết hạn sau 12 giờ không dùng, tối đa 7 ngày. Đăng xuất, đổi mật khẩu, khoá tài khoản có hiệu lực ngay | `test_security` |
| V8 Phân quyền | Bảng bên dưới | `test_access` thử **mọi** đường dẫn bằng tài khoản lạ |
| V11 Mật mã | Argon2, HMAC-SHA-256, bộ sinh số ngẫu nhiên của hệ điều hành. Không tự chế thuật toán | |
| V13 Cấu hình | Khoá và mật khẩu nằm trong `.env`, không lên GitHub. PostgreSQL chỉ mở cho máy đang chạy. Trang tài liệu API tự ẩn khi deploy. Docker chạy bằng tài khoản thường | |
| V14 Dữ liệu cá nhân | Phản hồi API không được lưu đệm. Sinh viên không thấy email, mã số của nhau. Hình ảnh camera không rời khỏi máy sinh viên. Token không nằm trong địa chỉ trang. Mỗi người tải được dữ liệu của mình và tự đóng tài khoản | `test_classes`, `test_account` |
| V15 Thư viện | `requirements.lock` và `package-lock.json` cố định phiên bản kèm mã băm. Rà lỗ hổng bằng pip-audit, npm audit trong CI | CI |
| V16 Nhật ký, lỗi | Ghi đăng nhập, đăng nhập sai, sửa điểm, đổi đáp án, cộng giờ, mở lại bài, khoá tài khoản; quản trị viên xem được, không ai sửa được trên trang; tự xoá sau 24 tháng. Ghi các lần bị từ chối 403, 413, 429. Lỗi máy chủ chỉ trả mã tra cứu, không lộ chi tiết | `test_contract` |

## Ai được làm gì

| | Khách | Sinh viên | Giảng viên | Gia sư | Quản trị viên |
| --- | --- | --- | --- | --- | --- |
| Trang giới thiệu, đề mẫu | Có | Có | Có | Có | Có |
| Lớp | Không | Lớp mình tham gia; không thấy email và mã số của bạn cùng lớp | Lớp mình phụ trách | Không | Không |
| Học phần, câu hỏi, đề, tài liệu | Không | Không | Của mình | Không | Không |
| Bài giao | Không | Của lớp mình; đáp án chỉ có sau khi được công bố | Của lớp mình phụ trách | Không | Không |
| Bài làm, ảnh bài viết tay, điểm | Không | Của mình | Của lớp mình phụ trách | Không | Không |
| Kho ôn tập | Không | Câu được mở của học phần mình đang học, trừ câu nằm trong bài chưa thi xong | Của học phần mình; chỉ thấy số liệu gộp, không thấy từng người ôn thế nào | Không | Không |
| Đối chiếu bài làm, lịch sử điểm | Không | Không | Của lớp mình phụ trách | Không | Không |
| Kiểm tra nhanh: soạn, mở phòng, xem điểm | Không | Không | Của mình | Của mình | Không |
| Kiểm tra nhanh: làm bài | Có mã phòng và giữ vé của mình | Như khách | Như khách | Như khách | Như khách |
| Yêu cầu xác nhận giảng viên | Không | Không | Không | Của mình | Xem minh chứng, duyệt, từ chối |

Quản trị viên tìm, khoá, mở khoá tài khoản, cấp đường dẫn đặt lại mật khẩu, xác nhận hộ email, tắt hộ xác thực hai lớp, đổi vai trò của tài khoản chưa có lớp hay bài làm, và xem nhật ký. Mọi thao tác này đều vào nhật ký. Quản trị viên không đọc được đề, bài làm hay điểm của ai, và không đụng được tới tài khoản quản trị khác. Không đăng ký được vai trò này trên trang; chỉ người có quyền trên máy chủ tạo được bằng `tao-quan-tri.bat`.

## Mã gửi qua email

- Dùng khi đăng ký, đổi email và quên mật khẩu. Sáu chữ số, dùng một lần trong 15 phút, nhập sai 5 lần là hỏng. Xin mã mới thì mã cũ mất tác dụng.
- Database chỉ giữ mã băm bằng HMAC với `SECRET_KEY`, nên lộ database cũng không dò ngược ra mã sáu số được.
- Quên mật khẩu và gửi lại mã luôn trả lời giống nhau, dù email có tài khoản hay không.
- Chưa nhập mã thì chưa đăng nhập được. Chủ hộp thư vẫn đăng ký lại được bằng email của mình, nên không ai giữ chỗ email của người khác. Tài khoản chưa xác nhận tự xoá sau 3 ngày.
- Bước nhập mã đối chiếu cả mật khẩu vừa đặt. Nếu có người đăng ký đè trong lúc chủ hộp thư chờ mã, chủ hộp thư không vô tình xác nhận tài khoản mang mật khẩu của kẻ đó.
- Chưa bật gửi thư thì đăng ký không cần mã, và người quên mật khẩu nhờ quản trị viên cấp đường dẫn dùng một lần trong 30 phút.

## Xác thực hai lớp

- Mã sáu số đổi mỗi 30 giây theo RFC 6238, dùng được với Google Authenticator, Microsoft Authenticator và các ứng dụng tương tự. Một mã không dùng được hai lần.
- Khoá không nằm trong database: nó được tính từ một chuỗi ngẫu nhiên của từng người và `SECRET_KEY`. Đổi `SECRET_KEY` thì mọi người phải bật lại.
- Có 8 mã khôi phục, mỗi mã dùng một lần, database chỉ giữ mã băm. Bật, tắt đều phải nhập lại mật khẩu.

## Hình trong câu hỏi

- Nhận JPG, PNG, WebP; xác định theo nội dung thật, tối đa 3 MB mỗi hình và 300 MB mỗi người. Trình duyệt vẽ lại hình trước khi gửi nên vị trí chụp và tên máy không đi kèm.
- Ai có địa chỉ hình thì xem được, vì học sinh vào thi bằng mã không có tài khoản. Địa chỉ là chuỗi ngẫu nhiên 128 bit, chỉ nằm trong đề đã phát. Đừng đưa hình cần giữ bí mật vào câu hỏi.

## Ảnh bài viết tay

- Chỉ người làm bài và giảng viên của lớp xem được. Khác với hình trong câu hỏi, mỗi lần mở ảnh đều phải qua kiểm tra quyền.
- Điện thoại không cần đăng nhập nên mã QR mang một mã ký bằng HMAC, sống 15 phút. Mã nằm sau dấu `#` của địa chỉ, phần trình duyệt không gửi lên máy chủ, nên không lọt vào nhật ký truy cập.
- Mở ra là điện thoại đổi mã đó lấy một cookie `HttpOnly`, `SameSite=Strict`, chỉ gửi kèm cho đúng một câu của một bài. Cầm được mã cũng không xem được đề, câu khác hay điểm; trang chỉ hiện tên bài kiểm tra, tên gọi của sinh viên và số thứ tự câu.
- Nộp bài hoặc hết giờ thì mã hết tác dụng ngay. Mỗi bài gửi tối đa 150 ảnh mỗi giờ.
- Trình duyệt vẽ lại ảnh trước khi gửi nên vị trí chụp và tên máy không đi kèm. Có bật AI thì ảnh được gửi tới dịch vụ AI để đọc chữ, không kèm tên hay mã số, trừ khi sinh viên tự viết tên lên giấy.
- Ảnh là một phần của bài làm: còn bài làm thì còn ảnh, giảng viên xoá lớp thì ảnh mất theo.

## Kho ôn tập

- Đáp án của câu trong bài sắp mở, đang mở hoặc còn người làm không lấy được qua đường ôn tập. Máy chủ kiểm lại ở mỗi lần trả lời, nên mở sẵn trang ôn từ trước cũng không được.
- Trình duyệt chỉ nhận đáp án sau khi đã trả lời câu đó.
- Giảng viên thấy câu nào nhiều người hay sai, chỉ khi có từ 5 người đã ôn câu đó, và không thấy tên ai.

## Người làm kiểm tra nhanh không có tài khoản

- Vào phòng thì nhận một vé ngẫu nhiên 256 bit trong cookie `HttpOnly`, `SameSite=Strict`, chỉ gửi kèm khi gọi đúng phòng đó. Database chỉ giữ mã băm của vé.
- Chỉ lưu tên và bài làm. Người dạy xoá bài kiểm tra thì tên và bài làm mất theo.
- Biết mã phòng không đọc được đề, bài hay điểm của người khác. Tên đã có người dùng thì máy khác không chiếm được, trừ khi người dạy bấm Cho vào lại.
- Đáp án không gửi xuống trình duyệt trước lúc được công bố.

## Minh chứng giảng viên

- Nhận JPG, PNG, WebP, PDF; loại tệp xác định theo nội dung thật, tối đa 3 tệp, mỗi tệp 5 MB.
- Chỉ quản trị viên mở được, mỗi lần mở đều ghi nhật ký. Máy chủ trả tệp kèm `Content-Disposition: attachment` và CSP `sandbox`, nên tệp giả dạng cũng không chạy được mã.
- Tệp tự xoá 30 ngày sau khi có kết quả; kết quả duyệt được giữ lại.

Truy cập thứ không phải của mình luôn nhận 404, để không lộ là nó có tồn tại.

## Chống dò mật khẩu

| Theo | Giới hạn |
| --- | --- |
| Email và địa chỉ IP | 8 lần sai trong 15 phút |
| Một tài khoản, từ mọi địa chỉ | 40 lần sai trong 15 phút; địa chỉ đang có phiên đăng nhập của chủ tài khoản vẫn vào được, nên không ai cố tình khoá được người khác |
| Địa chỉ IP | 300 lần đăng nhập trong 5 phút, đủ cho cả giảng đường dùng chung mạng |
| Mã giảng viên, mã lớp | 10 lần/giờ, 15 lần/10 phút |
| Mã trong email | 5 thư/giờ cho một địa chỉ, 150 thư/giờ từ một địa chỉ IP; mỗi mã sai được 5 lần |
| Mã xác thực hai lớp | 10 lần sai mỗi giờ cho một tài khoản, dù thử từ đâu |
| Mã phòng kiểm tra nhanh | 60 lần sai trong 10 phút từ một địa chỉ IP; có 31⁶, tức gần 900 triệu mã |

Bộ đếm nằm trong database, nên khởi động lại máy chủ hay chạy nhiều tiến trình cũng không vượt qua được.

## Cập nhật thư viện

Dependabot mở yêu cầu cập nhật mỗi tháng, CI rà lỗ hổng ở mỗi lần đẩy code. Lỗ hổng nghiêm trọng hoặc cao: vá trong 7 ngày. Mức khác: trong 30 ngày.

## Còn thiếu

- Xác thực hai lớp là tự chọn, chưa bắt buộc với giảng viên và quản trị viên (ASVS mức 2 yêu cầu bắt buộc).
- **14.3.1**: câu trả lời chưa gửi được vẫn nằm trên máy sinh viên sau khi đăng xuất, để không mất bài. Máy dùng chung thì nên nộp bài xong rồi mới rời đi.
- Chưa có kiểm tra xâm nhập độc lập.
- Mã giảng viên dùng chung cho mọi giảng viên. Lộ mã thì phải đổi `TEACHER_CODE` trong `.env`. Muốn chặt hơn thì để trống `TEACHER_CODE`: khi đó mọi giảng viên đều phải gửi minh chứng.
- Quản trị viên nhận ra giấy tờ giả bằng mắt, hệ thống không đối chiếu với trường.
