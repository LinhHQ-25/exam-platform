# Exam Platform

Nền tảng thi trực tuyến cho lớp học phần đại học: ngân hàng câu hỏi theo học phần, soạn đề theo ma trận, giao bài cho từng lớp, theo dõi phòng thi trực tiếp, giám sát bằng mô hình thị giác chạy ngay trên trình duyệt, đối chiếu bài làm bằng thống kê, nộp bài viết tay bằng ảnh chụp và AI gợi ý điểm câu tự luận để giảng viên duyệt.

## Chức năng

**Giảng viên**

- Học phần với ngân hàng câu hỏi: một đáp án, nhiều đáp án, tự luận; chương, độ khó, lời giải, barem
- Công thức LaTeX giữa hai dấu `$` và hình minh hoạ trong câu hỏi
- Nhập hàng loạt từ tệp Word (giữ hình, công thức Equation, số thứ tự tự động và đáp án gạch chân hay tô đỏ) hoặc từ Excel theo tệp mẫu (lỗi ở dòng nào thì báo dòng đó, không nhập dở dang)
- AI soạn câu hỏi nháp từ giáo trình của học phần, giảng viên sửa rồi mới lưu
- Soạn đề: chọn câu thủ công hoặc bốc ngẫu nhiên theo ma trận chương và độ khó, chia điểm, nhân bản đề
- Lớp học phần có mã lớp và đường dẫn mời; hết học kỳ thì lưu trữ, điểm vẫn tra được
- Giao một đề cho nhiều lớp, mỗi lớp một khung giờ; xáo câu và đáp án; chọn thời điểm công bố điểm
- Theo dõi phòng thi qua WebSocket: ai đang làm, làm tới đâu, ai đã nộp, cảnh báo giám sát
- Thử giám sát trên máy mình trước khi giao bài: thấy hệ thống nhận ra gì qua camera, đo tỉ lệ nhận đúng và báo nhầm trong bốn tình huống
- Cộng giờ cho từng sinh viên, mở lại bài lỡ bấm nộp, đóng bài sớm và chọn thu ngay hay để người đang làm làm nốt; đáp án chỉ mở khi người cuối cùng đã nộp
- Phân tích đề sau khi thi: phổ điểm, mức đạt theo chương, độ khó và độ phân biệt từng câu, lựa chọn của từng phương án, độ tin cậy Cronbach alpha; tự đánh dấu câu nghi sai đáp án
- Đối chiếu bài làm: tìm cặp bài giống nhau tới mức khó trùng hợp và người rời trang nhiều lần, đặt hai bài cạnh nhau để giảng viên tự kết luận
- Phúc khảo trong thời hạn tự đặt cho từng bài: xem yêu cầu cạnh bài làm, giữ hoặc sửa điểm rồi trả lời
- Chấm tự luận: AI đề xuất điểm kèm nhận xét theo từng ý barem, giảng viên duyệt hoặc sửa
- Cho làm tự luận trên giấy: ảnh bài viết tay nằm cạnh barem khi chấm, phóng to và xoay được, kèm phần chữ AI đọc ra
- Kho ôn tập: mở câu trắc nghiệm cho sinh viên ôn theo chương, xem câu nào nhiều người hay sai. Câu nằm trong bài chưa thi xong tự ẩn đi
- Xuất Excel gồm bảng điểm và phân tích câu hỏi

**Sinh viên**

- Bài được giao của mọi lớp ở một chỗ, xếp theo giờ đóng
- Làm bài trên máy tính và điện thoại: đồng hồ theo máy chủ, lưu từng câu ngay, mất mạng giữ bài trên máy rồi gửi lại, hết giờ tự nộp
- Câu tự luận làm trên giấy: quét mã QR rồi chụp bằng điện thoại, không phải đăng nhập lại; ảnh hiện ngay trong bài trên máy tính
- Xem điểm, đáp án và nhận xét khi giảng viên cho phép
- Gửi phúc khảo cho từng câu, theo dõi trả lời trong mục thông báo
- Ôn từ kho câu hỏi của học phần: chọn chương, chọn số câu, ôn riêng những câu đã sai; biết đúng sai và lời giải ngay từng câu
- Ôn lại đề đã đóng nếu giảng viên mở

**Kiểm tra nhanh** (giảng viên và gia sư dạy lớp ngoài trường)

- Dán cả đề vào một ô, hoặc đưa tệp Word có hình và công thức: máy tự tách câu, phương án và đáp án (dấu `*`, dòng “Đáp án: B”, bảng đáp án cuối đề, chữ cái gạch chân hay tô đỏ trong Word)
- Mở phòng lấy mã sáu ký tự và mã QR. Học sinh vào bằng tên, không cần tài khoản; hoặc chọn tên trong danh sách cho trước để biết ai vắng
- Làm cùng lúc (phòng chờ, đếm ngược, chung một đồng hồ, thêm giờ được) hoặc làm tự do tới hạn chót
- Câu một đáp án, nhiều đáp án và trả lời ngắn, chấm ngay khi nộp; sửa đáp án sai thì chấm lại mọi bài
- Phổ điểm, tỉ lệ đúng từng câu, xuất Excel, chép bảng điểm dạng chữ để gửi vào nhóm lớp, dùng lại đề cho lớp khác

**Quản trị viên**

- Duyệt người chưa có mã giảng viên: xem ảnh hoặc PDF minh chứng, duyệt hoặc từ chối kèm lý do. Trong lúc chờ, người gửi vẫn dùng được Kiểm tra nhanh
- Tìm, khoá, mở khoá tài khoản, giúp người quên mật khẩu hoặc mất điện thoại; xem nhật ký thao tác và tình trạng hệ thống. Không xem được bài làm và điểm của lớp nào

**Tài khoản**

- Đăng ký và quên mật khẩu bằng mã sáu số gửi qua email
- Xác thực hai lớp bằng ứng dụng trên điện thoại, kèm mã khôi phục
- Xem và đăng xuất từng thiết bị, đổi email, tải dữ liệu của mình, đóng tài khoản

**Trang công khai**: giới thiệu, đề mẫu làm thử không cần tài khoản kèm phổ điểm thật của những người đã làm, quyền riêng tư và điều khoản sử dụng.

## Giao diện

| Tổng quan của giảng viên | Theo dõi phòng thi |
| --- | --- |
| ![Tổng quan](docs/anh/tong-quan.webp) | ![Phòng thi](docs/anh/phong-thi.webp) |
| **Soạn đề từ ngân hàng câu hỏi** | **Chấm tự luận có AI đề xuất** |
| ![Soạn đề](docs/anh/soan-de.webp) | ![Chấm bài](docs/anh/cham-bai.webp) |
| **Phân tích đề sau khi thi** | **Phúc khảo trên bài làm** |
| ![Phân tích đề](docs/anh/phan-tich.webp) | ![Phúc khảo](docs/anh/phuc-khao.webp) |
| **Kiểm tra nhanh: phòng thi có mã và QR** | **Kiểm tra nhanh: tỉ lệ đúng từng câu** |
| ![Phòng kiểm tra nhanh](docs/anh/kiem-tra-nhanh.webp) | ![Phân tích từng câu](docs/anh/kiem-tra-nhanh-tung-cau.webp) |
| **Lấy đề từ Word, giữ hình và công thức** | **Quản trị tài khoản** |
| ![Nhập từ Word](docs/anh/nhap-word.webp) | ![Quản trị](docs/anh/quan-tri.webp) |
| **Chấm bài viết tay, ảnh cạnh barem** | **Ôn từ kho câu hỏi của học phần** |
| ![Chấm bài viết tay](docs/anh/cham-viet-tay.webp) | ![Ôn tập](docs/anh/on-tap.webp) |
| **Tìm cặp bài giống nhau khác thường** | **Đặt hai bài cạnh nhau để kết luận** |
| ![Đối chiếu](docs/anh/doi-chieu.webp) | ![So hai bài](docs/anh/so-hai-bai.webp) |

## Kiến trúc

```mermaid
flowchart LR
    SV[Trình duyệt sinh viên<br/>React, MediaPipe, ONNX Runtime] -- REST --> API
    GV[Trình duyệt giảng viên<br/>React] -- REST --> API
    GV <-- WebSocket --> API
    API[FastAPI, nhiều tiến trình] -- LISTEN/NOTIFY --> DB[(PostgreSQL)]
    Worker[Việc nền ở một tiến trình<br/>tự nộp bài, chấm AI] --> DB
    Worker -- BM25 trên tài liệu học phần --> Worker
    Worker -- HTTP --> LLM[Dịch vụ mô hình ngôn ngữ<br/>Gemini hoặc Claude]
    API -. phát sự kiện .-> GV
```

- **Giám sát**: mọi việc nhận diện chạy trên máy sinh viên, không ghi hình, không gửi ảnh. MediaPipe đếm khuôn mặt; mô hình D-FINE-N (khoảng 4 triệu tham số, ONNX, chạy trong luồng riêng 1,5 giây một lần) nhận ra điện thoại, sách vở và người khác. Thấy trong 2 trên 3 lần kiểm tra gần nhất mới báo; kệ sách sau lưng không tính. Máy chủ chỉ nhận tên sự kiện.
- **Huấn luyện mô hình**: [ml/giam-sat/huan-luyen.ipynb](ml/giam-sat/huan-luyen.ipynb) chạy trên Google Colab, tinh chỉnh trên 11.767 ảnh COCO được làm xấu cho giống webcam, chọn ngưỡng theo tỉ lệ báo nhầm 1% và xuất tệp cho trang web. Trên 904 ảnh kiểm, mAP tăng từ 0,25 lên 0,34 và tỉ lệ nhận ra người thứ hai tăng từ 75% lên 82%; điện thoại và sách vở chưa khác rõ. Số đo đầy đủ và giới hạn: [ml/giam-sat/README.md](ml/giam-sat/README.md).
- **Đối chiếu bài làm**: ước lượng năng lực từng người bằng mô hình Rasch và mức hay chọn của từng phương án sai, rồi tính xác suất hai người làm độc lập mà trùng nhau tới mức đó, có hiệu chỉnh vì so mọi cặp trong phòng. Trên 192 phòng thi mô phỏng (188 cặp chép bài thật): mức “rất khó trùng hợp” chỉ ra 82 cặp, đúng cả 82; tính cả mức “nên xem thêm” thì bắt được 113 cặp (60%), báo nhầm 7. Đây là số đo trên dữ liệu mô phỏng, chưa có dữ liệu thật.
- **Chấm tự luận (RAG)**: tài liệu học phần (PDF, DOCX, TXT) được cắt đoạn; khi chấm, hệ thống tìm các đoạn liên quan bằng BM25 trên âm tiết tiếng Việt rồi gửi kèm barem cho mô hình. Bài làm được đặt trong thẻ riêng và lời nhắc yêu cầu bỏ qua mọi chỉ dẫn trong bài, để sinh viên không "ra lệnh" cho AI. Điểm làm tròn tới 0,25 và chỉ tới tay sinh viên khi giảng viên duyệt. Đo trên 32 bài cố ý làm khó (diễn đạt khác barem, đúng từ khoá nhưng sai nghĩa, viết không dấu, chèn lời xin điểm), Gemini 3.6 Flash lệch trung bình 0,27 điểm trên thang 10 (khoảng tin cậy 95%: 0,05 đến 0,55), 88% số bài lệch không quá 1 điểm; cho bài nào cũng điểm trung bình thì lệch 3,51. Điểm chuẩn do dự án tự chấm theo từng ý barem, chưa có bài của sinh viên thật. Báo cáo: [docs/danh-gia-cham-ai.md](docs/danh-gia-cham-ai.md).
- **Bài viết tay**: mã QR mang một mã dùng trong 15 phút, đặt sau dấu `#` nên trình duyệt không gửi nó lên trong địa chỉ. Điện thoại đổi mã lấy cookie chỉ mở được đúng một câu của một bài. Ảnh được thu nhỏ ngay trên điện thoại, mã số ảnh do điện thoại đặt nên rớt mạng gửi lại không bị trùng. AI chép chữ trong ảnh trước mà không được xem đề và barem, để không “đọc” ra ý sinh viên không viết; bản chép luôn hiện cạnh ảnh cho giảng viên đối chiếu.
- **Kho ôn tập**: câu nằm trong bài sắp mở, đang mở hoặc còn người làm thì không ai ôn được, kiểm ở máy chủ mỗi lần lấy câu và mỗi lần trả lời. Khi rút đề ngẫu nhiên, câu đang cho ôn được bỏ qua trừ khi giảng viên chọn khác.
- **Hàng đợi**: bảng `answers` với trạng thái `waiting_ai` chính là hàng đợi, nên khởi động lại máy chủ không mất việc.
- **Công bằng**: thứ tự câu và đáp án xáo riêng cho mỗi sinh viên; đáp án đúng không bao giờ gửi xuống trình duyệt trong lúc làm bài; mỗi sinh viên một lượt cho mỗi bài giao.

## Cơ sở dữ liệu

- PostgreSQL, thay đổi cấu trúc quản lý bằng Alembic (`app/db_migrations`). Ứng dụng tự nâng cấp khi khởi động, trong một giao dịch và có khoá để hai tiến trình không chạy cùng lúc.
- Ràng buộc đặt ngay trong database: mỗi sinh viên một lượt cho mỗi bài, giờ đóng phải sau giờ mở, điểm không âm.
- Lưu câu, nộp bài, tự nộp khi hết giờ và chấm điểm đều khoá dòng bài làm, nên bấm hai lần hay AI trả kết quả muộn không làm sai điểm.
- Sửa câu đã thi giữ nguyên lựa chọn của sinh viên; đổi đáp án đúng thì các bài đã nộp được chấm lại.
- Các trang danh sách tổng hợp bằng `GROUP BY`. Với dữ liệu mẫu 53.600 câu trả lời, trang bài giao của giảng viên giảm từ 164 truy vấn xuống 7.
- `sao-luu.bat` và `khoi-phuc.bat` để sao lưu, khôi phục.

## API

163 thao tác theo cùng một quy ước: danh sách `{items, total}`, lỗi theo RFC 9457, trường lạ bị từ chối. Kiểu dữ liệu TypeScript của giao diện được sinh từ mô tả API, nên hai bên lệch nhau thì build báo lỗi. Chi tiết: [docs/api.md](docs/api.md).

## Chịu tải

Hàng chờ có giới hạn, chỗ dành riêng cho bài đang làm, giao diện tự gửi lại khi máy chủ bận. Đã thử 1.000 sinh viên cùng vào thi trên máy ảo 2 nhân: 24.001 yêu cầu, không lỗi, không mất câu nào. Số đo và giới hạn: [docs/chiu-tai.md](docs/chiu-tai.md).

## Bảo mật

Tự đối chiếu với OWASP ASVS 5.0 mức 1, kèm phần còn thiếu: [docs/bao-mat.md](docs/bao-mat.md). Vài điểm chính:

- Phiên đăng nhập nằm trên máy chủ, trình duyệt giữ cookie `HttpOnly`, `SameSite=Strict` (thêm `Secure` và tiền tố `__Host-` khi chạy HTTPS). Database chỉ lưu mã băm của token. Đăng xuất, đổi mật khẩu hay thu hồi một thiết bị có hiệu lực ngay.
- Mật khẩu băm bằng Argon2, chặn 10.000 mật khẩu phổ biến. Giới hạn tần suất cho đăng nhập, mã giảng viên, mã lớp và AI; giới hạn theo IP đủ rộng để cả lớp dùng chung mạng trường.
- Mã email sống 15 phút, sai 5 lần thì hỏng. Mã xác thực hai lớp không dùng lại được, khoá của nó không nằm trong database.
- Content-Security-Policy không cho mã viết thẳng trong trang; thư viện nhận diện khuôn mặt do máy chủ tự phục vụ. Yêu cầu ghi từ trang khác bị chặn theo Origin.
- Tệp tải lên bị giới hạn dung lượng, số trang và độ bung của tệp nén. Tệp Excel xuất ra không chứa công thức do người dùng nhập.
- Nhật ký thao tác ghi ai sửa điểm, lúc nào, từ bao nhiêu thành bao nhiêu; giảng viên xem được ở từng bài.
- Mở bài đang thi trên thiết bị thứ hai vẫn làm tiếp được nhưng giảng viên nhận cảnh báo.

## Dữ liệu mẫu

`tao-du-lieu.bat` tạo một khoa giả lập gần hết học kỳ: 443 sinh viên, 16 lớp, 576 câu hỏi, khoảng 2.700 bài làm, 12.000 lượt ôn tập và vài bài viết tay. Cách mô phỏng, mức độ giống thật và nguồn số liệu: [docs/du-lieu-mau.md](docs/du-lieu-mau.md).

## Công nghệ

- Backend: Python, FastAPI, SQLAlchemy 2, Alembic, PostgreSQL, WebSocket, pytest
- Frontend: React 19, TypeScript, Vite, React Router, KaTeX, MediaPipe Tasks Vision, ONNX Runtime Web
- Học máy: PyTorch, Hugging Face Transformers (D-FINE), ONNX, pycocotools
- Xử lý tệp: openpyxl, pypdf, python-docx
- Vận hành: Docker, GitHub Actions, Playwright

## Chạy trên máy (Windows)

1. Cài Python, Git, Node.js và Docker Desktop.
2. Sao chép `.env.example` thành `.env`, đổi mật khẩu và mã giảng viên.
3. Mở Docker Desktop, rồi chạy `chay.bat`.
   Muốn có sẵn dữ liệu để xem, chạy thêm `tao-du-lieu.bat`.
   Muốn duyệt giảng viên thật, chạy `tao-quan-tri.bat` để tạo tài khoản quản trị viên.
4. Mở http://127.0.0.1:8000. Tài liệu API: http://127.0.0.1:8000/api/docs

| Tệp | Dùng khi |
| --- | --- |
| `bat-gui-thu.bat` | Bật gửi mã đăng ký và mã quên mật khẩu qua Gmail. Hỏi địa chỉ và mật khẩu ứng dụng, gửi thử một thư rồi mới lưu |
| `bat-ai.bat` | Bật AI chấm tự luận và gợi ý câu hỏi bằng Gemini. Hỏi khoá, tự chọn mô hình, chấm thử hai bài mẫu rồi mới lưu |
| `do-ai.bat` | Đo xem AI chấm tự luận lệch bao nhiêu so với điểm chuẩn, ghi báo cáo vào `docs/danh-gia-cham-ai.md` |
| `mo-wifi.bat` | Cho điện thoại cùng mạng Wi-Fi vào phòng kiểm tra nhanh. Giám sát bằng camera thì vẫn cần HTTPS |
| `kiem-tra-cau-hinh.bat` | Xem database, gửi thư và AI đã sẵn sàng chưa |
| `sao-luu.bat`, `khoi-phuc.bat` | Sao lưu và khôi phục database |

Phát triển giao diện: trong thư mục `frontend`, chạy `npm install` rồi `npm run dev`, mở http://127.0.0.1:5173.

## Bật AI (không bắt buộc)

Tạo khoá Gemini miễn phí tại https://aistudio.google.com/apikey, chạy `bat-ai.bat` rồi dán khoá vào. Chương trình hỏi Google xem khoá dùng được mô hình Flash nào, cho mô hình chấm thử một bài đủ ý và một bài không có ý nào rồi đọc thử một trang viết tay, đúng barem thì mới ghi vào `.env`. Sau đó khởi động lại web. Muốn đổi mô hình thì chạy lại, bấm Enter để dùng lại khoá cũ.

Gói miễn phí chỉ cho bản Flash thường khoảng 20 lượt gọi mỗi ngày, nên chương trình ưu tiên bản Flash-Lite có nhiều lượt hơn. Ở gói này, Google còn được dùng nội dung gửi lên để cải thiện sản phẩm. Chấm bài của sinh viên thật thì dùng gói trả phí, hoặc một mô hình chạy trên máy.

Bật xong, `do-ai.bat` cho AI chấm 32 bài khó (diễn đạt khác barem, đúng từ khoá nhưng sai nghĩa, viết không dấu, chèn chỉ dẫn để xin điểm) cùng 48 bài mẫu, rồi so với điểm chuẩn từng ý barem: độ lệch trung bình, QWK, mức ổn định khi chấm lại, và tỉ lệ đọc sai chữ trên 7 trang viết tay. Đo thêm mô hình khác thì báo cáo có bảng so trên cùng những bài cả hai đã chấm.

Muốn tự cấu hình, thêm vào `.env`:

```
AI_PROVIDER=openai
AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/
AI_MODEL=gemini-3.8-flash
AI_API_KEY=<khoá của bạn>
```

Với Claude: `AI_PROVIDER=anthropic`, `AI_MODEL`, `AI_API_KEY`. Mọi dịch vụ tương thích API OpenAI (kể cả Ollama chạy trên máy) đều dùng được qua `AI_PROVIDER=openai` và `AI_BASE_URL`.

## Kiểm thử

```
pytest -q                       # máy chủ
npm --prefix frontend test      # phần tách đề và công thức của giao diện
pytest e2e                      # bốn luồng chính bằng trình duyệt thật, cách cài ở đầu tệp e2e/test_luong_chinh.py
```

391 bài kiểm thử máy chủ, trong đó 7 bài về migration, thao tác cùng lúc và nhiều tiến trình cần PostgreSQL (bật bằng biến `TEST_DATABASE_URL`), còn lại chạy trên SQLite trong bộ nhớ. `tests/test_access.py` thử mọi đường dẫn bằng tài khoản lạ, `tests/test_contract.py` kiểm mọi đường dẫn theo quy ước API. Gồm cả luồng thi đầy đủ, tự nộp khi hết giờ, chấm AI với dịch vụ giả, phân tích đề, phúc khảo, WebSocket và nhập Excel. Kiểm thử trình duyệt đi trọn bốn luồng: gia sư dán đề, mở phòng, học sinh vào bằng mã trên điện thoại; giảng viên giao bài, sinh viên làm, giảng viên thấy điểm; sinh viên ôn từ kho câu hỏi, rồi chụp bài viết tay bằng điện thoại cho giảng viên chấm; sinh viên làm bài có camera giám sát trên điện thoại. GitHub Actions chạy kiểm thử máy chủ trên cả SQLite lẫn PostgreSQL 17, kiểm thử trình duyệt, build giao diện và build Docker image ở mỗi lần đẩy code.

## Deploy

Image Docker build cả giao diện lẫn máy chủ:

```
docker compose --profile full up --build
```

Trên dịch vụ có sẵn PostgreSQL, đặt `DATABASE_URL`, `SECRET_KEY` (ít nhất 32 ký tự), `TEACHER_CODE`, `FORWARDED_ALLOW_IPS=*` nếu đứng sau proxy HTTPS (và các biến AI nếu dùng). Đặt `WEB_CONCURRENCY` bằng số nhân CPU để chạy nhiều tiến trình. Đặt `PUBLIC_URL` là địa chỉ người dùng mở, `CONTACT_EMAIL` là địa chỉ liên hệ. Muốn gửi mã qua email thì thêm các biến `SMTP_*` và `MAIL_FROM`; chưa có thì quản trị viên cấp đường dẫn đặt lại mật khẩu trên trang. Chạy `python -m app.check` để kiểm tra cấu hình. Camera chỉ hoạt động khi trang chạy qua HTTPS.

## Nguồn ảnh

Ảnh trường lớp trên trang giới thiệu chụp tại Việt Nam, lấy từ Unsplash theo Unsplash License. Danh sách tác giả ở `frontend/public/anh/truong/NGUON-ANH.md`; tải lại ảnh bằng `npm run anh` trong thư mục `frontend`.
