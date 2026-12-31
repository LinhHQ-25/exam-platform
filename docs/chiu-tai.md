# Chịu tải

## Khi quá tải thì chuyện gì xảy ra

1. **Hàng chờ có giới hạn.** Mỗi tiến trình chỉ xử lý một số yêu cầu cùng lúc, vừa với số kết nối PostgreSQL. Phần còn lại xếp hàng; hàng đầy hoặc chờ quá 8 giây thì trả 503 kèm `Retry-After`. Vài người phải thử lại còn hơn mọi người cùng chờ tới khi máy chủ gục.
2. **Bài đang làm được ưu tiên.** Một phần ba số chỗ chỉ dành cho mở đề, lưu câu và nộp bài. Trang danh sách hay thống kê không chiếm được chỗ này.
3. **Trang web tự gửi lại.** Gặp 503 hoặc rớt mạng, giao diện chờ một khoảng ngẫu nhiên rồi gửi lại những thao tác gửi hai lần vẫn cho cùng kết quả. Câu chưa lưu được vẫn giữ trên máy sinh viên. Hết giờ, lệnh nộp được giãn trong 5 giây để cả phòng không dồn vào một thời điểm.
4. **Giới hạn từng người.** 600 yêu cầu mỗi phút cho một phiên, 9.000 cho một địa chỉ IP (đủ rộng để cả trường dùng chung mạng).
5. **Kẻ gửi nhỏ giọt không giữ được chỗ.** Nội dung được nhận xong rồi mới xếp hàng, quá 20 giây thì ngắt. Chỉ hai tệp tải lên được xử lý cùng lúc.
6. **Ảnh bài viết tay không làm đầy bộ nhớ.** Điện thoại thu nhỏ ảnh còn vài trăm KB rồi mới gửi. Mỗi tiến trình giữ nhiều nhất 64 MB ảnh đang nhận; vượt mức thì trả 503 và điện thoại tự gửi lại. Nhận xong, ảnh được ghi bằng những chỗ dành riêng cho bài đang làm.
7. **Tệp tĩnh nén sẵn** và được trình duyệt giữ lại, nên lần sau gần như không tốn băng thông.

## Mở rộng

Đặt `WEB_CONCURRENCY` bằng số nhân CPU. Các tiến trình dùng chung trạng thái qua PostgreSQL, không cần Redis: sự kiện phòng thi đi bằng `LISTEN/NOTIFY`, việc nền chỉ chạy ở tiến trình giữ khoá, bộ đếm chống dò mật khẩu nằm trong database.

## Số đo

Đo ngày 26/12/2026 trên máy ảo 2 nhân CPU, trong đó máy chủ (2 tiến trình), PostgreSQL và chương trình giả làm sinh viên chạy chung một máy. Dữ liệu mẫu: 2.700 bài làm, 53.600 câu trả lời. Nhịp lưu câu dày hơn thi thật vài lần.

| Tình huống | Yêu cầu | Lỗi | Mất câu | Lưu câu: trung vị / 95% dưới |
| --- | --- | --- | --- | --- |
| 200 sinh viên, 1,5 giây lưu một câu | 4.801 | 0 | 0 | 21 ms / 255 ms |
| 1.000 sinh viên vào thi trong 10 giây, 8 giây lưu một câu | 24.001 | 0 | 0 | 20 ms / 605 ms |
| 200 sinh viên, cùng lúc 500 kết nối gọi liên tục | 4.801 | 0 | 0 | 493 ms / 791 ms |

Ở tình huống 1.000 sinh viên, lúc cả nghìn người cùng mở trang có 75 lượt nhận 503 rồi tự gửi lại thành công; mở trang khi đó mất trung vị 2,9 giây, lâu nhất 17 giây. Ở tình huống thứ ba, giới hạn tần suất đã được tắt để thử riêng hàng chờ. Sau cả ba lần, máy chủ trả lời lại trong 2–3 ms ngay khi hết tải.

Chạy lại: `python scripts/thu_tai.py --help`.

## Những gì phần mềm không tự chống được

- **Tấn công làm nghẽn đường truyền (DDoS).** Lượng dữ liệu đổ tới đã làm nghẽn mạng trước khi tới ứng dụng. Cần dịch vụ đứng trước như Cloudflare.
- **Máy chủ hoặc database hỏng hẳn.** Hiện có một máy và một database. Cần sao lưu định kỳ (`sao-luu.bat`), và bản dự phòng nếu dùng cho kỳ thi thật.
- **Lần đầu mở camera** mỗi sinh viên tải khoảng 20 MB (mô hình và bộ chạy). Phòng đông nên mở trang kiểm tra camera trước giờ thi, hoặc đặt các tệp này lên CDN.
