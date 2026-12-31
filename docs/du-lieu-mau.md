# Dữ liệu mẫu

`tao-du-lieu.bat` (hoặc `python -m app.demo`) tạo một khoa giả lập gần hết một học kỳ, để dùng thử và đo hệ thống với lượng dữ liệu như thật. Chạy lại thì dữ liệu mẫu cũ được thay; `tao-du-lieu.bat --xoa` xoá sạch. Tài khoản và lớp thật không bị đụng tới, vì dữ liệu mẫu được nhận ra bằng tên miền email `gv.example.com`, `sv.example.com` và `day.example.com` (tên miền dành riêng cho ví dụ, không thuộc về ai).

| Loại | Số lượng (hạt giống 2026) |
| --- | --- |
| Giảng viên, sinh viên | 4, 443 |
| Học phần, lớp học phần | 8, 16 |
| Câu hỏi | 576, trong đó 361 câu mở cho sinh viên ôn |
| Lần giao bài | 81 |
| Bài làm, câu trả lời | khoảng 2.700, 53.700 |
| Lượt ôn tập | khoảng 12.000, của 314 sinh viên |
| Bài viết tay chụp ảnh | 5 bài, 7 trang |
| Gia sư, bài kiểm tra nhanh | 1, 3 (24 học sinh lớp Toán 9, đề có công thức và hình) |
| Yêu cầu xác nhận giảng viên | 2 đang chờ, kèm ảnh thẻ mẫu tự vẽ |

Mật khẩu chung được sinh ngẫu nhiên và ghi vào `du-lieu-mo-phong/tai-khoan.txt` (không đưa lên GitHub).

## Phần nào là thật, phần nào là giả lập

**Kiến thức là thật.** Câu hỏi của tám học phần do dự án tự soạn theo nội dung quen thuộc của ngành. Các câu tính toán (chia mạng con, duyệt cây, lập lịch CPU, thay trang, SQL, bao đóng, precision/recall...) có số liệu ngẫu nhiên và đáp án do chương trình tính; phương án nhiễu là các lỗi thường gặp.

**Con người là giả.** Họ được bốc theo tỉ lệ họ của người Việt, tên ghép ngẫu nhiên. Không dùng danh sách sinh viên thật nào.

**Cách làm bài là mô phỏng.** Mỗi sinh viên có năng lực, tốc độ và thói quen riêng. Xác suất làm đúng theo mô hình ứng đáp câu hỏi (IRT) ba tham số:

```
P(đúng) = c + (1 − c) / (1 + exp(−a (θ − b)))
```

Bài tự luận được ghép từ từng ý trong barem ở bốn mức: đủ ý, hời hợt, sai, bỏ sót.

**Trang viết tay do phần mềm vẽ.** Bài “Kiểm tra viết chương 4 và 5” của một lớp Cơ sở dữ liệu có 5 sinh viên nộp ảnh. Chữ là các phông viết tay giấy phép mở (OFL), vẽ trên giấy kẻ ngang rồi làm nghiêng, tối góc và nhiễu như ảnh chụp bằng điện thoại. Chữ đúng của từng trang nằm ở `app/demo/bai-viet-tay/chu.json`, nhờ vậy đo được AI đọc sai bao nhiêu. Chữ viết thật khó đọc hơn, nên con số đo trên các trang này là mức tốt nhất có thể mong đợi.

**Câu trong bài sắp thi.** Giảng viên trong dữ liệu mẫu để sót ba câu của bài cuối kỳ trong kho ôn tập. Trang soạn đề nhắc việc này, và hệ thống tự ẩn ba câu đó khỏi sinh viên.

## Mức độ giống thật

Tham số được chỉnh để số liệu sinh ra khớp với phân tích 182 đề, 11.246 câu trắc nghiệm đại học của Slepkov và cộng sự (2021). Mỗi lần chạy, chương trình đo lại và in bảng này:

| Chỉ số | Nghiên cứu | Dữ liệu mẫu |
| --- | --- | --- |
| Độ khó trung bình (tỉ lệ đúng) | 0,64 | 0,64 |
| Độ lệch chuẩn của độ khó | 0,22 | 0,22 |
| Tương quan giữa một câu và phần còn lại | 0,24 | 0,26 |
| Độ lệch chuẩn của tương quan | 0,17 | 0,19 |
| Tỉ lệ câu có tương quan âm | 8% | 10% |
| Điểm trung bình (trên 100) | 65 | 64 |

## Giả định chưa có số liệu để đối chiếu

- Tần suất cảnh báo giám sát ở sinh viên làm bài bình thường, tỉ lệ tra cứu và chép bài.
- Tỉ lệ vắng thi, tỉ lệ gửi phúc khảo và tỉ lệ được sửa điểm.
- Nghiên cứu dùng để hiệu chỉnh làm ở một trường đại học Canada, không phải Việt Nam.

Vì vậy không dùng bộ dữ liệu này để kết luận về sinh viên thật. Mô hình huấn luyện trên nó chỉ chứng minh được là mã chạy đúng; muốn biết mô hình tốt tới đâu phải đánh giá trên dữ liệu thật.

## Nhãn đi kèm

Thư mục `du-lieu-mo-phong` có hai tệp nhãn mà ứng dụng không nhìn thấy, dùng để đánh giá thuật toán:

- `hanh-vi.jsonl`: bài nào tra cứu ngoài, bài nào chép của ai.
- `tu-luan.jsonl`: từng bài tự luận kèm mức của từng ý trong barem.

## Nguồn

- A. D. Slepkov, M. L. Van Bussel, K. M. Fitze, W. S. Burr, *A baseline for multiple-choice testing in the university classroom*, https://arxiv.org/abs/2103.10565
- Thời gian làm mỗi câu (trung vị 28 đến 36 giây): *The Effects of Exam Setting on Students' Test-Taking Behaviors and Performances*, IRRODL 24(4), 2023, https://www.irrodl.org/index.php/irrodl/article/download/7145/5951
- Tỉ lệ họ: số liệu từ sách *100 họ phổ biến ở Việt Nam* (NXB Khoa học Xã hội, 2022), dẫn lại tại https://voh.com.vn/thuong-thuc/dong-ho-lon-nhat-viet-nam-506435.html; các họ không có trong đó được ước lượng.
