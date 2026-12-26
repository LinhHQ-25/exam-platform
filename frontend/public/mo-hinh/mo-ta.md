# Mô hình giám sát phòng thi, bản khởi đầu

D-FINE-N (khoảng 4 triệu tham số), nhận ra người, điện thoại và sách vở. Đây là trọng số gốc học trên COCO, chỉ rút gọn còn ba lớp, **chưa huấn luyện thêm cho ảnh webcam và chưa đo độ chính xác**. Ngưỡng tạm đặt 0,5.

Chạy sổ `ml/giam-sat/huan-luyen.ipynb` để có bản đã huấn luyện, kèm số đo.

Nguồn: D-FINE (Peng và cộng sự, 2024), giấy phép Apache-2.0. Dữ liệu COCO 2017, nhãn CC BY 4.0.
