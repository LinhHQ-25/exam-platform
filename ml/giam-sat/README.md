# Mô hình giám sát

Nhận ra người, điện thoại và sách vở trong khung hình webcam. Mô hình chạy trong trình duyệt của sinh viên, hình ảnh không gửi về máy chủ.

## Kết quả

D-FINE-N (khoảng 4 triệu tham số), ảnh vào 416×416, tệp ONNX 15,4 MB. Huấn luyện thêm 12 vòng trên GPU T4 của Google Colab, mỗi vòng khoảng 5,5 phút, vòng tốt nhất là vòng 11. Dữ liệu là COCO 2017 được làm mờ, tối, nhiễu và nén cho giống webcam: 11.767 ảnh huấn luyện, 904 ảnh để chọn vòng và ngưỡng, 904 ảnh kiểm chỉ dùng một lần để báo cáo các số dưới đây.

| Độ chính xác của khung bao | Trước | Sau |
| --- | --- | --- |
| mAP (IoU 0,5 đến 0,95) | 0,248 | 0,337 |
| AP50, người | 0,789 | 0,841 |
| AP50, điện thoại | 0,414 | 0,463 |
| AP50, sách vở | 0,151 | 0,166 |

Khi giám sát, điều cần biết là một khung hình có vật đó hay không. Ngưỡng được chọn trên nửa kia sao cho 100 ảnh không có vật thì khoảng 1 ảnh bị báo nhầm:

| Theo từng ảnh | Bắt được, trước | Bắt được, sau | Báo nhầm, trước | Báo nhầm, sau |
| --- | --- | --- | --- | --- |
| Từ hai người trở lên | 153/203 (75%) | 166/203 (82%) | 0,8% | 1,1% |
| Điện thoại | 40/67 (60%) | 41/67 (61%) | 0,5% | 1,4% |
| Sách vở | 17/42 (40%) | 20/42 (48%) | 1,0% | 1,1% |

![Quá trình huấn luyện](../../frontend/public/mo-hinh/qua-trinh.png)
![Bắt được và báo nhầm](../../frontend/public/mo-hinh/bat-duoc-bao-nham.png)

**Đọc kết quả.** Huấn luyện thêm giúp khung bao sát vật hơn (mAP tăng 35%) và nhận ra người thứ hai tốt hơn. Với điện thoại và sách vở thì chưa: số ảnh có vật ít nên hơn kém vài ảnh vẫn nằm trong sai số (khoảng tin cậy 95% của điện thoại là 49% đến 72%), và ở cùng mức báo nhầm thì đường của điện thoại gần như trùng với trước, đường của sách vở có đoạn còn thấp hơn. AP gần như đứng yên sau vòng đầu, nên chạy thêm vòng không giúp gì; muốn tốt hơn phải có ảnh gần với phòng thi hơn.

**Giới hạn.** COCO không phải ảnh phòng thi, nhiều điện thoại trong đó rất nhỏ và ở xa. Mô hình không nhận ra tờ giấy rời, tai nghe và vật nằm ngoài khung hình. Trang thi chỉ báo khi thấy trong 2 trên 3 lần kiểm tra liền nhau, và cảnh báo chỉ để giảng viên xem lại.

## Đo trên webcam thật

Đăng nhập bằng tài khoản giảng viên, mở trang *Thử giám sát bằng camera* (`/thu-giam-sat`). Trang dẫn qua bốn tình huống, mỗi tình huống 45 giây: ngồi bình thường, dùng điện thoại, giở sách vở, có người ngồi cạnh. Mỗi lần kiểm tra đi qua đúng mô hình và luật cảnh báo của trang thi. Đo xong bấm *Sao chép kết quả*.

## Huấn luyện lại

`huan-luyen.ipynb` chạy trên Google Colab với GPU T4 (gói miễn phí là đủ).

1. Mở https://colab.research.google.com, chọn *Upload* rồi chọn tệp `huan-luyen.ipynb`.
2. *Runtime → Change runtime type → T4 GPU*, rồi *Runtime → Run all*. Bấm cho phép khi Colab hỏi quyền Google Drive.
3. Ngắt giữa chừng thì *Run all* lần nữa, sổ chạy tiếp từ vòng đã lưu trên Drive.
4. Tải `mo-hinh-giam-sat.zip` về thư mục gốc của dự án rồi chạy `chay.bat`. Mô hình mới nằm ở `frontend/public/mo-hinh`.

Mục 8 trong sổ đo thêm trên ảnh webcam của bạn nếu có. Ảnh chỉ nằm ở Google Drive của bạn, không đưa lên GitHub.

## Nguồn

Trọng số ban đầu: D-FINE (Peng và cộng sự, 2024), Apache-2.0. Nhãn COCO: CC BY 4.0.
