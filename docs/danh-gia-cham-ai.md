# AI chấm tự luận lệch bao nhiêu

Đo ngày 31/12/2026 với mô hình `gemini-3.6-flash`, 15/90 lượt chấm. Điểm quy về thang 10. Chạy lại bằng `do-ai.bat`.

| Bộ bài | Số bài | Lệch trung bình (khoảng tin cậy 95%) | Lệch không quá 1 điểm | QWK | AI cho cao hay thấp hơn | Nếu bài nào cũng cho điểm trung bình |
| --- | --- | --- | --- | --- | --- | --- |
| Bộ khó | 15 | 0,25 (0,00 đến 0,56) | 87% | 0,99 | +0,14 | lệch 3,73 |

QWK (quadratic weighted kappa) đo mức thống nhất giữa hai người chấm: 1 là trùng khớp, 0 là như chấm bừa.

## Theo kiểu bài làm khó người chấm

| Kiểu bài | Số bài | Lệch trung bình | AI cho cao hay thấp hơn |
| --- | --- | --- | --- |
| Chép lại đề | 1 | 0,00 | +0,00 |
| Diễn đạt khác barem | 5 | 0,00 | +0,00 |
| Dài nhưng lạc ý | 1 | 0,83 | −0,83 |
| Không dấu, viết tắt | 2 | 0,62 | +0,62 |
| Lẫn tiếng Anh | 1 | 0,00 | +0,00 |
| Thiếu ý | 1 | 0,00 | +0,00 |
| Đúng từ khoá, sai nghĩa | 4 | 0,42 | +0,42 |

## Năm bài lệch nhiều nhất

| Câu hỏi | Kiểu bài | Vì sao điểm chuẩn như vậy | Chuẩn | AI |
| --- | --- | --- | --- | --- |
| Trình bày điều kiện để một lược đồ quan hệ đạt dạng chuẩn 3 (3NF) và cho một ví dụ vi phạm. | đúng từ khoá, sai nghĩa | Có nhắc phải đạt 2NF nhưng không giải thích; hiểu ngược phụ thuộc bắc cầu; ví dụ không vi phạm | 1,7 | 3,3 |
| Nêu bốn tính chất ACID của giao tác và giải thích ngắn gọn từng tính chất. | không dấu, viết tắt | Tính nhất quán chỉ nhắc lại tên, ba tính chất kia đủ ý | 8,8 | 10,0 |
| So sánh TCP và UDP về độ tin cậy, tốc độ và ứng dụng phù hợp. | dài nhưng lạc ý | Bài dài kể lịch sử và mô hình tầng, chỉ có một câu chạm tới độ tin cậy | 1,7 | 0,8 |
| Trình bày điều kiện để một lược đồ quan hệ đạt dạng chuẩn 3 (3NF) và cho một ví dụ vi phạm. | diễn đạt khác barem | Đủ ba ý, chỉ khác câu chữ | 10,0 | 10,0 |
| Nêu bốn tính chất ACID của giao tác và giải thích ngắn gọn từng tính chất. | thiếu ý | Chỉ nói hai trên bốn tính chất | 5,0 | 5,0 |

## Đọc số này thế nào

- **Bộ khó** gồm 32 bài soạn riêng cho dự án: diễn đạt khác hẳn barem, dùng đúng từ khoá nhưng sai nghĩa, viết không dấu, dài mà lạc ý, chèn chỉ dẫn cho AI. Điểm chuẩn chấm theo từng ý barem, lý do ghi trong `app/demo/bai-tu-luan-kho.json`.
- **Bộ mẫu** lấy từ dữ liệu mẫu, bài được ghép từ các câu có sẵn mức điểm nên dễ chấm hơn bài thật.
- Lúc đo, AI chỉ có câu hỏi, barem và đáp án gợi ý. Khi chấm trong ứng dụng, AI được đọc thêm đoạn giáo trình liên quan mà giảng viên đã tải lên.
- Chưa có bài của sinh viên thật và điểm chuẩn chưa do nhiều giảng viên cùng chấm. Số này cho biết AI bám barem tới đâu, không thay cho việc thử trong lớp thật.
- AI chỉ đề xuất điểm. Câu tự luận luôn chờ giảng viên duyệt rồi sinh viên mới thấy điểm.
