# Mô hình giám sát phòng thi

Bản 2026-12-31 00:50, vòng tốt nhất 11/12. D-FINE-N, vào 416×416, 15.4 MB, chạy trong trình duyệt.

**Dữ liệu.** COCO 2017: 11767 ảnh huấn luyện, 904 ảnh chọn ngưỡng, 904 ảnh kiểm. Ảnh được làm xấu cho giống webcam.

| Theo từng ảnh kiểu webcam | Bắt được trước | Bắt được sau | Báo nhầm sau |
|---|---|---|---|
| điện thoại | 59,7% | 61,2% | 1,4% |
| sách vở | 40,5% | 47,6% | 1,1% |
| từ 2 người trở lên | 75,4% | 81,8% | 1,1% |

**Ảnh webcam thật**

- Chưa thử với ảnh webcam thật.

**Giới hạn.** COCO không phải ảnh phòng thi, nên các con số trên chỉ cho biết mô hình tốt lên hay kém đi. Mô hình không nhận ra tờ giấy rời, tai nghe và điện thoại nằm ngoài khung hình. Kết quả là gợi ý để giảng viên xem lại, không dùng để kết luận gian lận.

**Nguồn.** Trọng số ban đầu: D-FINE (Peng và cộng sự, 2024), Apache-2.0. Nhãn COCO: CC BY 4.0.
