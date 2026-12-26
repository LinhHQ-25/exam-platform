"""Câu hỏi soạn sẵn. Mỗi học phần: (tên, mã, các chương, câu một đáp án, câu nhiều đáp án, câu tự luận).

- Câu một đáp án: (chương, độ khó, nội dung, [đáp án đúng, ba phương án nhiễu], lời giải)
- Câu nhiều đáp án: (chương, độ khó, nội dung, [các ý đúng], [các ý sai], lời giải)
- Câu tự luận: (chương, độ khó, nội dung, đáp án gợi ý, [(ý barem, trọng số, cách viết đủ ý, viết hời hợt, viết sai)])
"""

CSDL = (
    "Cơ sở dữ liệu",
    "CSDL301",
    ["Chương 1. Tổng quan", "Chương 2. Mô hình quan hệ", "Chương 3. Ngôn ngữ SQL", "Chương 4. Chuẩn hoá", "Chương 5. Giao tác"],
    [
        (0, 1, "Hệ quản trị cơ sở dữ liệu (DBMS) là gì?", ["Phần mềm dùng để định nghĩa, tạo lập, duy trì và truy xuất cơ sở dữ liệu", "Tập hợp các tệp Excel dùng chung", "Thiết bị phần cứng để lưu trữ dữ liệu", "Ngôn ngữ lập trình hướng đối tượng"], "DBMS là phần mềm trung gian giữa người dùng và dữ liệu, ví dụ PostgreSQL, MySQL."),
        (0, 2, "Tính độc lập dữ liệu vật lý nghĩa là gì?", ["Thay đổi cách lưu trữ vật lý không làm thay đổi lược đồ khái niệm", "Mỗi bảng phải nằm trên một ổ đĩa riêng", "Dữ liệu không phụ thuộc vào người dùng nào", "Chương trình tự sinh ra dữ liệu mới"], "Đổi tổ chức tệp hay chỉ mục không buộc phải sửa lược đồ khái niệm và chương trình ứng dụng."),
        (1, 1, "Khoá ngoại dùng để làm gì?", ["Bảo đảm toàn vẹn tham chiếu giữa hai bảng", "Tăng tốc mọi câu truy vấn", "Mã hoá dữ liệu nhạy cảm", "Sắp xếp các dòng trong bảng"], "Giá trị khoá ngoại phải tồn tại ở khoá được tham chiếu hoặc là NULL."),
        (1, 1, "Trong mô hình quan hệ, bậc (degree) của một quan hệ là gì?", ["Số thuộc tính của quan hệ", "Số bộ của quan hệ", "Số khoá ngoại của quan hệ", "Số bảng trong cơ sở dữ liệu"], "Bậc là số cột; lực lượng (cardinality) là số dòng."),
        (1, 2, "Phép toán đại số quan hệ nào giữ lại một số cột và loại bỏ các bộ trùng nhau?", ["Phép chiếu", "Phép chọn", "Phép tích Descartes", "Phép hợp"], "Phép chiếu π chọn cột; phép chọn σ lọc dòng."),
        (1, 2, "Quan hệ nhiều - nhiều giữa SINHVIEN và HOCPHAN được chuyển sang mô hình quan hệ như thế nào?", ["Tạo một bảng trung gian chứa khoá của cả hai bảng", "Thêm khoá ngoại vào bảng SINHVIEN", "Thêm khoá ngoại vào bảng HOCPHAN", "Gộp hai bảng thành một bảng"], "Bảng trung gian DANGKY(MaSV, MaHP, ...) có khoá chính gồm hai khoá ngoại."),
        (2, 1, "Câu lệnh nào dùng để thêm một dòng mới vào bảng?", ["INSERT INTO", "UPDATE", "ALTER TABLE", "CREATE TABLE"], "INSERT INTO thêm dòng; ALTER TABLE sửa cấu trúc bảng."),
        (2, 2, "Điều kiện nào kiểm tra đúng một cột có giá trị NULL?", ["cot IS NULL", "cot = NULL", "cot == NULL", "cot LIKE NULL"], "So sánh bằng với NULL cho kết quả UNKNOWN, nên phải dùng IS NULL."),
        (2, 2, "Muốn lọc các nhóm có hơn 5 dòng sau GROUP BY, dùng mệnh đề nào?", ["HAVING COUNT(*) > 5", "WHERE COUNT(*) > 5", "ORDER BY COUNT(*) > 5", "LIMIT 5"], "WHERE lọc từng dòng trước khi gom nhóm nên không dùng được hàm gộp."),
        (2, 3, "Bảng A có 4 dòng, bảng B có 3 dòng. Câu SELECT * FROM A CROSS JOIN B trả về bao nhiêu dòng?", ["12", "7", "4", "3"], "Tích Descartes ghép mỗi dòng của A với mọi dòng của B: 4 × 3 = 12."),
        (2, 3, "LEFT JOIN khác INNER JOIN ở điểm nào?", ["Giữ cả các dòng bên trái không có dòng khớp ở bên phải", "Chỉ giữ các dòng khớp ở cả hai bảng", "Luôn trả về ít dòng hơn", "Không cần điều kiện ON"], "Dòng bên trái không khớp vẫn xuất hiện, các cột bên phải nhận NULL."),
        (3, 1, "Quan hệ đạt dạng chuẩn 1 (1NF) khi nào?", ["Mọi thuộc tính đều chứa giá trị nguyên tố", "Không có khoá ngoại", "Có đúng một khoá", "Mọi thuộc tính đều là khoá"], "1NF cấm thuộc tính đa trị và thuộc tính lặp."),
        (3, 2, "R(A, B, C, D) có khoá là AB và phụ thuộc hàm B → C. R vi phạm dạng chuẩn nào?", ["Dạng chuẩn 2", "Dạng chuẩn 1", "Dạng chuẩn 3 nhưng đạt chuẩn 2", "Không vi phạm dạng chuẩn nào"], "C phụ thuộc vào một phần của khoá (B) nên vi phạm 2NF."),
        (3, 3, "Phát biểu nào đúng về dạng chuẩn Boyce-Codd (BCNF)?", ["Vế trái của mọi phụ thuộc hàm không tầm thường đều là siêu khoá", "Mọi quan hệ đạt 3NF đều đạt BCNF", "BCNF cho phép phụ thuộc bắc cầu", "Phân rã về BCNF luôn bảo toàn phụ thuộc hàm"], "BCNF chặt hơn 3NF; phân rã về BCNF có thể làm mất phụ thuộc hàm."),
        (4, 1, "Tính chất nào của giao tác bảo đảm \"hoặc thực hiện tất cả, hoặc không thực hiện gì\"?", ["Tính nguyên tố (Atomicity)", "Tính nhất quán (Consistency)", "Tính cô lập (Isolation)", "Tính bền vững (Durability)"], "Atomicity: lỗi giữa chừng thì toàn bộ giao tác được hoàn tác."),
        (4, 2, "Giao tác T1 đọc dữ liệu do T2 ghi nhưng T2 chưa COMMIT rồi bị huỷ. Hiện tượng này gọi là gì?", ["Đọc bẩn (dirty read)", "Đọc không lặp lại (non-repeatable read)", "Bóng ma (phantom)", "Khoá chết (deadlock)"], "T1 đã dùng một giá trị chưa từng tồn tại chính thức."),
        (4, 3, "Giao thức khoá hai pha (2PL) quy định điều gì?", ["Sau khi đã mở một khoá thì giao tác không được xin thêm khoá mới", "Mỗi giao tác chỉ được giữ hai khoá", "Phải khoá cả hai bảng cùng lúc", "Giao tác phải COMMIT hai lần"], "Pha tăng chỉ xin khoá, pha giảm chỉ mở khoá; nhờ vậy lịch trình khả tuần tự."),
    ],
    [
        (2, 2, "Những hàm nào sau đây là hàm gộp trong SQL?", ["COUNT", "AVG", "MAX"], ["UPPER", "ROUND"], "UPPER và ROUND tính trên từng dòng, không gộp nhiều dòng."),
        (1, 2, "Những phát biểu nào đúng về khoá chính?", ["Không được nhận giá trị NULL", "Xác định duy nhất mỗi bộ", "Có thể gồm nhiều thuộc tính"], ["Mỗi bảng có thể khai báo nhiều khoá chính"], "Một bảng có thể có nhiều khoá dự tuyển nhưng chỉ một khoá chính."),
        (4, 3, "Những hiện tượng nào vẫn có thể xảy ra ở mức cô lập READ COMMITTED?", ["Đọc không lặp lại", "Bóng ma"], ["Đọc bẩn"], "READ COMMITTED chỉ loại trừ đọc bẩn."),
    ],
    [
        (3, 3, "Trình bày điều kiện để một lược đồ quan hệ đạt dạng chuẩn 3 (3NF) và cho một ví dụ vi phạm.", "Lược đồ đạt 2NF và không có thuộc tính không khoá nào phụ thuộc bắc cầu vào khoá.", [
            ("Điều kiện dạng chuẩn 2", 1, "Lược đồ phải đạt dạng chuẩn 2, tức là đạt 1NF và mọi thuộc tính không khoá phụ thuộc đầy đủ vào khoá.", "Lược đồ phải đạt dạng chuẩn 2 trước.", "Lược đồ chỉ cần có một khoá chính là được."),
            ("Không có phụ thuộc bắc cầu", 1, "Không có thuộc tính không khoá nào phụ thuộc bắc cầu vào khoá qua một thuộc tính không khoá khác.", "Các thuộc tính không được phụ thuộc bắc cầu.", "Mọi thuộc tính đều phải là khoá."),
            ("Ví dụ vi phạm có giải thích", 1, "Ví dụ SINHVIEN(MaSV, HoTen, MaKhoa, TenKhoa) có khoá MaSV, trong đó MaSV → MaKhoa và MaKhoa → TenKhoa nên TenKhoa phụ thuộc bắc cầu vào khoá.", "Ví dụ bảng SINHVIEN(MaSV, HoTen, MaKhoa, TenKhoa) vi phạm 3NF.", "Ví dụ bảng SINHVIEN(MaSV, HoTen) vi phạm 3NF vì có hai cột."),
        ]),
        (4, 2, "Nêu bốn tính chất ACID của giao tác và giải thích ngắn gọn từng tính chất.", "Nguyên tố, nhất quán, cô lập, bền vững.", [
            ("Tính nguyên tố", 1, "Atomicity là tính nguyên tố: các thao tác trong giao tác hoặc được thực hiện hết, hoặc không thao tác nào có hiệu lực.", "Atomicity là tính nguyên tố của giao tác.", "Atomicity là mỗi giao tác chỉ gồm một câu lệnh."),
            ("Tính nhất quán", 1, "Consistency là tính nhất quán: giao tác đưa cơ sở dữ liệu từ một trạng thái hợp lệ sang một trạng thái hợp lệ khác, thoả mọi ràng buộc.", "Consistency là dữ liệu phải nhất quán.", "Consistency là mọi bảng phải có số dòng bằng nhau."),
            ("Tính cô lập", 1, "Isolation là tính cô lập: các giao tác chạy đồng thời không thấy kết quả dở dang của nhau, như thể chạy lần lượt.", "Isolation là các giao tác tách biệt nhau.", "Isolation là mỗi thời điểm chỉ có một người dùng được đăng nhập."),
            ("Tính bền vững", 1, "Durability là tính bền vững: khi đã COMMIT thì kết quả không mất kể cả khi hệ thống gặp sự cố.", "Durability là dữ liệu được lưu lâu dài.", "Durability là ổ đĩa phải là loại tốt."),
        ]),
        (2, 2, "Phân biệt mệnh đề WHERE và HAVING trong SQL. Cho ví dụ minh hoạ.", "WHERE lọc dòng trước khi gom nhóm, HAVING lọc nhóm sau GROUP BY.", [
            ("Vai trò của WHERE", 1, "WHERE lọc từng dòng trước khi gom nhóm nên không dùng được hàm gộp trong điều kiện.", "WHERE dùng để lọc dữ liệu.", "WHERE lọc dữ liệu sau khi đã gom nhóm."),
            ("Vai trò của HAVING", 1, "HAVING lọc các nhóm sau GROUP BY và dùng được các hàm gộp như COUNT, SUM.", "HAVING dùng chung với GROUP BY.", "HAVING dùng để sắp xếp kết quả."),
            ("Ví dụ minh hoạ", 1, "Ví dụ SELECT MaLop, COUNT(*) FROM SINHVIEN WHERE GioiTinh = 'Nữ' GROUP BY MaLop HAVING COUNT(*) > 10 trả về các lớp có hơn 10 sinh viên nữ.", "Ví dụ SELECT MaLop, COUNT(*) FROM SINHVIEN GROUP BY MaLop HAVING COUNT(*) > 10.", "Ví dụ SELECT MaLop FROM SINHVIEN WHERE COUNT(*) > 10."),
        ]),
    ],
)

MMT = (
    "Mạng máy tính",
    "MMT302",
    ["Chương 1. Mô hình phân tầng", "Chương 2. Tầng ứng dụng", "Chương 3. Tầng giao vận", "Chương 4. Tầng mạng", "Chương 5. Tầng liên kết"],
    [
        (0, 1, "Mô hình OSI có bao nhiêu tầng?", ["7", "4", "5", "6"], "Vật lý, liên kết dữ liệu, mạng, giao vận, phiên, trình diễn, ứng dụng."),
        (0, 1, "Đơn vị dữ liệu ở tầng mạng gọi là gì?", ["Gói tin (packet)", "Khung (frame)", "Đoạn (segment)", "Bit"], "Tầng giao vận: segment; tầng mạng: packet; tầng liên kết: frame."),
        (0, 2, "Thiết bị nào hoạt động chủ yếu ở tầng mạng?", ["Bộ định tuyến (router)", "Bộ chuyển mạch lớp 2 (switch)", "Bộ tập trung (hub)", "Bộ lặp (repeater)"], "Router chuyển tiếp dựa trên địa chỉ IP."),
        (1, 1, "Giao thức nào phân giải tên miền thành địa chỉ IP?", ["DNS", "DHCP", "ARP", "FTP"], "DHCP cấp địa chỉ IP; ARP tìm địa chỉ MAC từ IP."),
        (1, 1, "HTTPS mặc định dùng cổng nào?", ["443", "80", "22", "25"], "HTTP dùng 80, SSH dùng 22, SMTP dùng 25."),
        (1, 2, "Mã trạng thái HTTP 404 có nghĩa là gì?", ["Không tìm thấy tài nguyên", "Lỗi bên trong máy chủ", "Yêu cầu thành công", "Chuyển hướng vĩnh viễn"], "4xx là lỗi phía yêu cầu; 500 là lỗi máy chủ; 301 là chuyển hướng vĩnh viễn."),
        (1, 3, "HTTP là giao thức phi trạng thái. Website thường duy trì trạng thái đăng nhập bằng cách nào?", ["Dùng cookie kèm mã phiên", "Giữ mãi một kết nối TCP", "Dùng địa chỉ MAC của máy khách", "Gửi lại toàn bộ trang mỗi lần"], "Trình duyệt gửi lại cookie ở mỗi yêu cầu để máy chủ nhận ra phiên."),
        (2, 1, "Giao thức giao vận nào có thiết lập kết nối và bảo đảm tin cậy?", ["TCP", "UDP", "IP", "ICMP"], "UDP không kết nối và không bảo đảm; IP, ICMP thuộc tầng mạng."),
        (2, 2, "Bắt tay ba bước của TCP diễn ra theo thứ tự nào?", ["SYN, SYN-ACK, ACK", "ACK, SYN, FIN", "SYN, ACK, SYN-ACK", "FIN, ACK, SYN"], "Máy khách gửi SYN, máy chủ trả SYN-ACK, máy khách gửi ACK."),
        (2, 2, "Ứng dụng nào phù hợp với UDP hơn TCP?", ["Gọi thoại trực tuyến", "Tải tệp cài đặt", "Gửi thư điện tử", "Duyệt web ngân hàng"], "Thoại chịu được mất vài gói nhưng không chịu được trễ do truyền lại."),
        (2, 3, "Trong TCP, cửa sổ nhận (receive window) dùng để làm gì?", ["Điều khiển luồng, tránh làm tràn bộ đệm bên nhận", "Điều khiển tắc nghẽn trong mạng", "Mã hoá dữ liệu", "Chọn đường đi ngắn nhất"], "Điều khiển luồng bảo vệ bên nhận; điều khiển tắc nghẽn dùng cửa sổ tắc nghẽn cwnd."),
        (3, 1, "Địa chỉ IPv4 dài bao nhiêu bit?", ["32", "64", "128", "48"], "IPv6 dài 128 bit; địa chỉ MAC dài 48 bit."),
        (3, 2, "Địa chỉ nào sau đây là địa chỉ IPv4 dùng riêng (private)?", ["172.20.5.1", "172.40.5.1", "8.8.8.8", "193.168.1.1"], "Dải dùng riêng: 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16."),
        (3, 2, "Trường TTL trong gói IP dùng để làm gì?", ["Ngăn gói tin đi vòng mãi trong mạng", "Đo tốc độ đường truyền", "Kiểm tra lỗi phần dữ liệu", "Xác định cổng đích"], "Mỗi router giảm TTL đi 1, về 0 thì loại gói."),
        (3, 3, "Định tuyến trạng thái liên kết (ví dụ OSPF) dùng thuật toán nào để tìm đường đi ngắn nhất?", ["Dijkstra", "Bellman-Ford phân tán", "Kruskal", "Floyd-Warshall"], "Mỗi router có bản đồ toàn mạng rồi chạy Dijkstra; RIP dùng véc-tơ khoảng cách kiểu Bellman-Ford."),
        (4, 1, "Giao thức ARP dùng để làm gì?", ["Tìm địa chỉ MAC khi biết địa chỉ IP", "Tìm địa chỉ IP khi biết tên miền", "Cấp phát địa chỉ IP động", "Mã hoá khung dữ liệu"], "ARP hỏi quảng bá trong mạng cục bộ."),
        (4, 2, "Switch học địa chỉ MAC từ trường nào của khung?", ["Địa chỉ MAC nguồn", "Địa chỉ MAC đích", "Địa chỉ IP nguồn", "Trường kiểm tra lỗi"], "Switch ghi nhận MAC nguồn cùng cổng nhận khung vào bảng chuyển mạch."),
    ],
    [
        (0, 2, "Những tầng nào thuộc mô hình TCP/IP bốn tầng?", ["Ứng dụng", "Giao vận", "Internet"], ["Phiên", "Trình diễn"], "Mô hình TCP/IP: ứng dụng, giao vận, Internet, truy cập mạng."),
        (2, 2, "Những đặc điểm nào đúng với UDP?", ["Không thiết lập kết nối", "Phần đầu nhỏ hơn TCP"], ["Bảo đảm gói đến đúng thứ tự", "Tự truyền lại gói bị mất"], "Phần đầu UDP dài 8 byte, không có đánh số thứ tự hay truyền lại."),
        (3, 3, "Những phát biểu nào đúng về NAT?", ["Cho nhiều máy dùng chung một địa chỉ IP công cộng", "Thay đổi địa chỉ trong phần đầu gói IP"], ["Chỉ hoạt động với IPv6", "Thay thế hoàn toàn cho tường lửa"], "NAT kiểu PAT phân biệt các kết nối bằng số cổng."),
    ],
    [
        (2, 2, "So sánh TCP và UDP về độ tin cậy, tốc độ và ứng dụng phù hợp.", "TCP tin cậy, có kết nối; UDP nhanh, không bảo đảm.", [
            ("Độ tin cậy", 1, "TCP thiết lập kết nối, đánh số thứ tự, xác nhận và truyền lại nên dữ liệu đến đủ và đúng thứ tự, còn UDP không bảo đảm.", "TCP tin cậy hơn UDP.", "UDP tin cậy hơn TCP vì gửi thẳng."),
            ("Tốc độ và chi phí", 1, "UDP có phần đầu chỉ 8 byte, không bắt tay và không chờ xác nhận nên độ trễ thấp hơn TCP.", "UDP nhanh hơn TCP.", "TCP nhanh hơn vì có kết nối sẵn."),
            ("Ứng dụng phù hợp", 1, "TCP hợp với duyệt web, thư điện tử, truyền tệp; UDP hợp với gọi thoại, trò chơi trực tuyến và DNS.", "TCP dùng cho web, UDP dùng cho video.", "Cả hai đều chỉ dùng để tải tệp."),
        ]),
        (0, 2, "Trình bày quá trình đóng gói dữ liệu khi một trang web được gửi từ máy chủ tới trình duyệt.", "Dữ liệu ứng dụng → segment → packet → frame → bit.", [
            ("Tầng ứng dụng và giao vận", 1, "Thông điệp HTTP ở tầng ứng dụng được TCP chia thành các segment, thêm cổng nguồn, cổng đích và số thứ tự.", "Dữ liệu được TCP chia nhỏ ra.", "Tầng giao vận gắn địa chỉ MAC vào dữ liệu."),
            ("Tầng mạng", 1, "Tầng mạng đặt mỗi segment vào một gói IP có địa chỉ IP nguồn và đích để định tuyến.", "Tầng mạng thêm địa chỉ IP.", "Tầng mạng mã hoá dữ liệu thành tín hiệu điện."),
            ("Tầng liên kết và vật lý", 1, "Tầng liên kết đóng gói IP vào khung có địa chỉ MAC và mã kiểm tra lỗi, rồi tầng vật lý truyền thành chuỗi bit.", "Cuối cùng dữ liệu được truyền đi thành bit.", "Tầng vật lý thêm số cổng vào cuối."),
        ]),
        (3, 3, "Giải thích lý do cần chia mạng con (subnet) và nêu hai lợi ích.", "Giảm miền quảng bá, dùng địa chỉ hiệu quả, tăng quản lý và bảo mật.", [
            ("Khái niệm chia mạng con", 1, "Chia mạng con là mượn một số bit của phần host làm phần mạng để tách một mạng lớn thành nhiều mạng nhỏ.", "Chia mạng con là tách mạng lớn thành mạng nhỏ.", "Chia mạng con là thêm nhiều máy vào cùng một mạng."),
            ("Giảm lưu lượng quảng bá", 1, "Mỗi mạng con là một miền quảng bá riêng nên khung quảng bá không lan ra toàn bộ hệ thống, mạng chạy nhanh hơn.", "Mạng đỡ bị quảng bá nhiều.", "Mạng con làm tăng số khung quảng bá nên nhanh hơn."),
            ("Quản lý và bảo mật", 1, "Có thể tách phòng kế toán, phòng máy sinh viên thành các mạng riêng rồi đặt luật truy cập giữa chúng.", "Dễ quản lý hơn.", "Chia mạng con thì không cần đặt mật khẩu nữa."),
        ]),
    ],
)

CTDL = (
    "Cấu trúc dữ liệu và giải thuật",
    "CTDL201",
    ["Chương 1. Độ phức tạp", "Chương 2. Danh sách, ngăn xếp, hàng đợi", "Chương 3. Sắp xếp và tìm kiếm", "Chương 4. Cây", "Chương 5. Đồ thị"],
    [
        (0, 1, "Truy cập phần tử thứ i của mảng có độ phức tạp là bao nhiêu?", ["$O(1)$", "$O(n)$", "$O(\\log n)$", "$O(n^2)$"], "Địa chỉ phần tử tính trực tiếp từ chỉ số."),
        (0, 2, "Hai vòng lặp lồng nhau, mỗi vòng chạy từ 1 đến n, thân vòng lặp $O(1)$. Độ phức tạp là gì?", ["$O(n^2)$", "$O(n)$", "$O(2n)$", "$O(n \\log n)$"], "Thân vòng lặp chạy n × n lần."),
        (0, 3, "Đoạn mã for (i = 1; i < n; i *= 2) { ... } với thân $O(1)$ có độ phức tạp nào?", ["$O(\\log n)$", "$O(n)$", "$O(n/2)$", "$O(\\sqrt{n})$"], "i nhân đôi mỗi vòng nên số vòng lặp khoảng $\\log_2 n$."),
        (1, 1, "Ngăn xếp (stack) hoạt động theo nguyên tắc nào?", ["Vào sau ra trước (LIFO)", "Vào trước ra trước (FIFO)", "Phần tử nhỏ nhất ra trước", "Ngẫu nhiên"], "Hàng đợi mới là FIFO."),
        (1, 1, "Cấu trúc dữ liệu nào phù hợp để quản lý các tài liệu chờ in?", ["Hàng đợi", "Ngăn xếp", "Cây nhị phân tìm kiếm", "Bảng băm"], "Tài liệu gửi trước được in trước."),
        (1, 2, "Chèn một nút vào đầu danh sách liên kết đơn có n phần tử tốn bao nhiêu thời gian?", ["$O(1)$", "$O(n)$", "$O(\\log n)$", "$O(n^2)$"], "Chỉ cần đổi con trỏ đầu danh sách."),
        (1, 3, "Cần kiểm tra dấu ngoặc trong biểu thức có đóng mở đúng cặp hay không. Dùng cấu trúc nào?", ["Ngăn xếp", "Hàng đợi", "Hàng đợi ưu tiên", "Bảng băm"], "Gặp ngoặc mở thì đẩy vào, gặp ngoặc đóng thì lấy ra so khớp."),
        (2, 1, "Tìm kiếm nhị phân yêu cầu dữ liệu phải thế nào?", ["Đã được sắp xếp", "Không có phần tử trùng", "Là số nguyên", "Có số phần tử chẵn"], "Mỗi bước so sánh với phần tử giữa để loại một nửa."),
        (2, 2, "Trường hợp xấu nhất của Quick Sort có độ phức tạp nào?", ["$O(n^2)$", "$O(n \\log n)$", "$O(n)$", "$O(\\log n)$"], "Xảy ra khi chốt luôn là phần tử nhỏ nhất hoặc lớn nhất."),
        (2, 2, "Thuật toán sắp xếp nào luôn chạy $O(n \\log n)$ và ổn định?", ["Merge Sort", "Quick Sort", "Selection Sort", "Heap Sort"], "Heap Sort cũng $O(n \\log n)$ nhưng không ổn định."),
        (2, 3, "Sắp xếp nào phù hợp nhất với một mảng gần như đã có thứ tự?", ["Insertion Sort", "Selection Sort", "Heap Sort", "Quick Sort với chốt là phần tử đầu"], "Insertion Sort gần $O(n)$ khi mảng gần có thứ tự."),
        (3, 1, "Duyệt trung thứ tự (inorder) một cây nhị phân tìm kiếm cho kết quả gì?", ["Dãy khoá tăng dần", "Dãy khoá giảm dần", "Các nút theo từng tầng", "Các nút lá trước"], "Trái, gốc, phải nên các khoá ra theo thứ tự tăng."),
        (3, 2, "Cây nhị phân đầy đủ có chiều cao $h$ (gốc ở mức 0) có bao nhiêu nút lá?", ["$2^h$", "$2^{h+1} - 1$", "$h + 1$", "$2h$"], "Mức h có $2^h$ nút; tổng số nút là $2^{h+1} - 1$."),
        (3, 3, "Vì sao cần cây cân bằng như AVL thay cho cây nhị phân tìm kiếm thường?", ["Để chiều cao luôn $O(\\log n)$, tránh suy biến thành danh sách", "Để tốn ít bộ nhớ hơn", "Để lưu được khoá trùng nhau", "Để duyệt cây nhanh hơn $O(n)$"], "Chèn khoá đã sắp xếp vào cây thường khiến chiều cao thành n."),
        (4, 1, "Duyệt đồ thị theo chiều rộng (BFS) dùng cấu trúc nào?", ["Hàng đợi", "Ngăn xếp", "Cây AVL", "Danh sách vòng"], "DFS dùng ngăn xếp hoặc đệ quy."),
        (4, 2, "Thuật toán Dijkstra không áp dụng được khi nào?", ["Đồ thị có cạnh trọng số âm", "Đồ thị có hướng", "Đồ thị có chu trình", "Đồ thị có nhiều hơn 100 đỉnh"], "Có cạnh âm thì dùng Bellman-Ford."),
        (4, 3, "Đồ thị thưa có V đỉnh và E cạnh. Danh sách kề tốn bao nhiêu bộ nhớ?", ["$O(V + E)$", "$O(V^2)$", "$O(E^2)$", "$O(V \\times E)$"], "Ma trận kề luôn tốn $O(V^2)$."),
    ],
    [
        (2, 2, "Những thuật toán sắp xếp nào có độ phức tạp trung bình $O(n \\log n)$?", ["Merge Sort", "Quick Sort", "Heap Sort"], ["Bubble Sort", "Insertion Sort"], "Bubble Sort và Insertion Sort trung bình $O(n^2)$."),
        (4, 2, "Những thuật toán nào tìm cây khung nhỏ nhất?", ["Prim", "Kruskal"], ["Dijkstra", "Floyd-Warshall"], "Dijkstra và Floyd-Warshall tìm đường đi ngắn nhất."),
        (1, 2, "Những thao tác nào của danh sách liên kết đơn luôn tốn $O(1)$?", ["Chèn vào đầu", "Xoá phần tử đầu"], ["Tìm phần tử có giá trị cho trước", "Truy cập phần tử thứ k"], "Hai thao tác còn lại phải đi lần lượt từ đầu danh sách."),
    ],
    [
        (2, 2, "Trình bày ý tưởng của thuật toán tìm kiếm nhị phân, điều kiện áp dụng và độ phức tạp.", "Chia đôi khoảng tìm kiếm trên mảng đã sắp xếp, O(log n).", [
            ("Điều kiện áp dụng", 1, "Mảng phải được sắp xếp trước và truy cập ngẫu nhiên được theo chỉ số.", "Mảng phải được sắp xếp.", "Áp dụng được cho mọi mảng bất kỳ."),
            ("Ý tưởng chia đôi", 1, "So sánh khoá cần tìm với phần tử giữa, nếu nhỏ hơn thì tìm nửa trái, lớn hơn thì tìm nửa phải, lặp đến khi thấy hoặc hết khoảng.", "So sánh với phần tử giữa rồi tìm tiếp.", "So sánh lần lượt từ đầu đến cuối mảng."),
            ("Độ phức tạp", 1, "Mỗi bước loại một nửa số phần tử nên số bước tối đa khoảng log2 n, độ phức tạp O(log n).", "Độ phức tạp là O(log n).", "Độ phức tạp là O(n)."),
        ]),
        (4, 2, "So sánh duyệt đồ thị theo chiều rộng (BFS) và theo chiều sâu (DFS).", "BFS dùng hàng đợi, đi theo lớp; DFS dùng ngăn xếp, đi sâu trước.", [
            ("Thứ tự thăm đỉnh", 1, "BFS thăm hết các đỉnh kề rồi mới sang lớp tiếp theo, còn DFS đi sâu theo một nhánh đến khi không đi được nữa mới quay lui.", "BFS đi theo chiều rộng, DFS đi theo chiều sâu.", "BFS và DFS luôn thăm các đỉnh theo cùng thứ tự."),
            ("Cấu trúc dữ liệu", 1, "BFS dùng hàng đợi, DFS dùng ngăn xếp hoặc đệ quy.", "BFS dùng hàng đợi.", "BFS dùng ngăn xếp, DFS dùng hàng đợi."),
            ("Ứng dụng", 1, "BFS tìm đường đi ít cạnh nhất trên đồ thị không trọng số, DFS dùng để phát hiện chu trình và sắp xếp tô-pô.", "BFS dùng để tìm đường đi.", "DFS luôn cho đường đi ngắn nhất."),
        ]),
        (3, 3, "Cây nhị phân tìm kiếm có thể bị suy biến như thế nào? Nêu hậu quả và cách khắc phục.", "Chèn khoá đã sắp xếp làm cây thành danh sách; dùng cây cân bằng.", [
            ("Khi nào suy biến", 1, "Khi chèn các khoá theo thứ tự tăng hoặc giảm dần, mỗi nút chỉ có một con nên cây trở thành danh sách liên kết.", "Khi chèn các khoá đã sắp xếp.", "Khi cây có quá nhiều nút lá."),
            ("Hậu quả", 1, "Chiều cao bằng n − 1 nên tìm kiếm, chèn, xoá tốn O(n) thay vì O(log n).", "Tìm kiếm bị chậm đi.", "Cây bị mất dữ liệu."),
            ("Cách khắc phục", 1, "Dùng cây tự cân bằng như AVL hoặc đỏ-đen, thực hiện phép xoay sau khi chèn, xoá để giữ chiều cao O(log n).", "Dùng cây cân bằng.", "Xoá bớt một nửa số nút của cây."),
        ]),
    ],
)

HDH = (
    "Hệ điều hành",
    "HDH303",
    ["Chương 1. Tổng quan", "Chương 2. Tiến trình và luồng", "Chương 3. Đồng bộ và khoá chết", "Chương 4. Quản lý bộ nhớ", "Chương 5. Hệ thống tệp"],
    [
        (0, 1, "Chức năng chính của hệ điều hành là gì?", ["Quản lý tài nguyên phần cứng và làm trung gian cho chương trình", "Biên dịch chương trình sang mã máy", "Soạn thảo văn bản", "Diệt vi-rút"], "Hệ điều hành cấp phát CPU, bộ nhớ, thiết bị và cung cấp dịch vụ cho ứng dụng."),
        (0, 2, "Chương trình ứng dụng yêu cầu dịch vụ của nhân hệ điều hành bằng cách nào?", ["Lời gọi hệ thống (system call)", "Ghi trực tiếp vào thanh ghi điều khiển", "Khởi động lại máy", "Sửa mã của nhân"], "System call chuyển CPU từ chế độ người dùng sang chế độ nhân."),
        (1, 1, "Tiến trình khác chương trình ở điểm nào?", ["Tiến trình là chương trình đang được thực thi", "Tiến trình nằm trên đĩa, chương trình nằm trong RAM", "Hai khái niệm giống hệt nhau", "Một chương trình chỉ tạo được một tiến trình"], "Một chương trình có thể sinh nhiều tiến trình, mỗi tiến trình có trạng thái riêng."),
        (1, 1, "Tiến trình đang chờ đọc dữ liệu từ đĩa ở trạng thái nào?", ["Chờ (waiting/blocked)", "Sẵn sàng (ready)", "Đang chạy (running)", "Kết thúc (terminated)"], "Khi thao tác vào ra xong, tiến trình chuyển về trạng thái sẵn sàng."),
        (1, 2, "Các luồng trong cùng một tiến trình dùng chung những gì?", ["Vùng mã, vùng dữ liệu và tệp đang mở", "Ngăn xếp", "Bộ đếm chương trình", "Tập thanh ghi"], "Mỗi luồng có ngăn xếp, thanh ghi và bộ đếm chương trình riêng."),
        (1, 3, "Giải thuật lập lịch nào cho thời gian chờ trung bình nhỏ nhất khi các tiến trình đến cùng lúc?", ["Công việc ngắn nhất trước (SJF)", "Đến trước phục vụ trước (FCFS)", "Vòng tròn (Round Robin)", "Ưu tiên theo mã tiến trình"], "SJF tối ưu về thời gian chờ trung bình nhưng cần biết trước thời gian chạy."),
        (1, 3, "Trong Round Robin, lượng tử thời gian quá nhỏ gây ra điều gì?", ["Tốn nhiều thời gian chuyển ngữ cảnh", "Trở thành FCFS", "Tiến trình không bao giờ được chạy", "Giảm số tiến trình trong hệ thống"], "Lượng tử quá lớn thì mới giống FCFS."),
        (2, 1, "Đoạn găng (critical section) là gì?", ["Đoạn mã truy cập tài nguyên dùng chung", "Đoạn mã chạy lâu nhất", "Đoạn mã xử lý lỗi", "Đoạn mã khởi động hệ điều hành"], "Tại một thời điểm chỉ một tiến trình được ở trong đoạn găng."),
        (2, 2, "Semaphore khởi tạo bằng 3 cho phép tối đa bao nhiêu tiến trình cùng vào?", ["3", "1", "2", "Không giới hạn"], "Mỗi lần wait giảm giá trị đi 1, về 0 thì tiến trình sau phải chờ."),
        (2, 3, "Điều kiện nào không phải là điều kiện cần của khoá chết (deadlock)?", ["Tài nguyên được dùng chung không độc quyền", "Giữ và chờ", "Không thu hồi tài nguyên", "Chờ đợi vòng tròn"], "Bốn điều kiện: loại trừ tương hỗ, giữ và chờ, không thu hồi, chờ vòng tròn."),
        (2, 3, "Giải thuật nhà băng (Banker) dùng để làm gì?", ["Tránh khoá chết bằng cách chỉ cấp phát khi hệ thống vẫn an toàn", "Phát hiện khoá chết đã xảy ra", "Lập lịch CPU", "Cấp phát bộ nhớ liên tục"], "Cần biết trước nhu cầu tối đa của từng tiến trình."),
        (3, 1, "Bộ nhớ ảo cho phép điều gì?", ["Chạy chương trình có kích thước lớn hơn bộ nhớ vật lý", "Tăng tốc độ xung nhịp CPU", "Lưu dữ liệu khi mất điện", "Không cần dùng RAM"], "Chỉ các trang đang cần mới nằm trong bộ nhớ vật lý."),
        (3, 2, "Phân trang (paging) loại bỏ được loại phân mảnh nào?", ["Phân mảnh ngoài", "Phân mảnh trong", "Cả hai loại", "Không loại nào"], "Trang cuối của tiến trình vẫn có thể thừa, gây phân mảnh trong."),
        (3, 2, "TLB dùng để làm gì?", ["Lưu tạm các ánh xạ trang gần đây để dịch địa chỉ nhanh hơn", "Lưu trang bị đẩy ra đĩa", "Kiểm tra lỗi bộ nhớ", "Lập lịch tiến trình"], "TLB trúng thì không phải tra bảng trang trong bộ nhớ."),
        (3, 3, "Hiện tượng hệ thống dành phần lớn thời gian để nạp và thay trang gọi là gì?", ["Trì trệ (thrashing)", "Khoá chết", "Nghịch lý Belady", "Phân mảnh ngoài"], "Xảy ra khi tổng nhu cầu khung trang vượt bộ nhớ vật lý."),
        (4, 1, "Trong hệ thống tệp kiểu Unix, cấu trúc nào lưu thông tin và vị trí khối dữ liệu của tệp?", ["Inode", "Bảng FAT", "Thanh ghi", "TLB"], "Inode lưu quyền, kích thước, thời gian và con trỏ khối; tên tệp nằm ở thư mục."),
        (4, 2, "Lệnh chmod 750 cấp quyền gì cho nhóm?", ["Đọc và thực thi", "Đọc, ghi và thực thi", "Chỉ đọc", "Không có quyền"], "7 = rwx cho chủ, 5 = r-x cho nhóm, 0 = không quyền cho người khác."),
    ],
    [
        (2, 2, "Những điều kiện nào là điều kiện cần để xảy ra khoá chết?", ["Loại trừ tương hỗ", "Giữ và chờ", "Chờ đợi vòng tròn"], ["Tài nguyên có thể thu hồi", "Mỗi tiến trình chỉ xin một tài nguyên"], "Điều kiện thứ tư là không thu hồi tài nguyên."),
        (3, 2, "Những giải thuật nào là giải thuật thay trang?", ["FIFO", "LRU", "Optimal"], ["SJF", "Round Robin"], "SJF và Round Robin là giải thuật lập lịch CPU."),
        (1, 2, "Những thông tin nào nằm trong khối điều khiển tiến trình (PCB)?", ["Trạng thái tiến trình", "Bộ đếm chương trình", "Mã tiến trình"], ["Mã nguồn chương trình"], "PCB giữ đủ thông tin để dừng rồi chạy tiếp tiến trình."),
    ],
    [
        (2, 3, "Nêu bốn điều kiện cần của khoá chết và một cách phòng tránh.", "Loại trừ tương hỗ, giữ và chờ, không thu hồi, chờ vòng tròn.", [
            ("Loại trừ tương hỗ và giữ và chờ", 1, "Loại trừ tương hỗ: mỗi tài nguyên chỉ một tiến trình dùng tại một thời điểm. Giữ và chờ: tiến trình đang giữ tài nguyên này lại chờ tài nguyên khác.", "Có loại trừ tương hỗ, có giữ và chờ.", "Các tiến trình phải chạy cùng một chương trình."),
            ("Không thu hồi và chờ vòng tròn", 1, "Không thu hồi: không lấy lại được tài nguyên khi tiến trình chưa trả. Chờ vòng tròn: các tiến trình chờ nhau thành một vòng khép kín.", "Không thu hồi tài nguyên và chờ vòng tròn.", "Tài nguyên phải được thu hồi liên tục."),
            ("Cách phòng tránh", 1, "Có thể đánh số tài nguyên và bắt mọi tiến trình xin theo thứ tự tăng dần, nhờ vậy không tạo được vòng chờ.", "Có thể xin hết tài nguyên từ đầu.", "Chỉ cần mua thêm RAM là hết khoá chết."),
        ]),
        (1, 2, "Phân biệt tiến trình và luồng. Vì sao chuyển đổi giữa các luồng thường nhanh hơn?", "Tiến trình có không gian địa chỉ riêng, luồng dùng chung.", [
            ("Tiến trình", 1, "Tiến trình là chương trình đang chạy, có không gian địa chỉ và tài nguyên riêng, cô lập với tiến trình khác.", "Tiến trình là chương trình đang chạy.", "Tiến trình là một phần nhỏ của luồng."),
            ("Luồng", 1, "Luồng là đơn vị thực thi trong tiến trình, dùng chung mã, dữ liệu và tệp nhưng có ngăn xếp và thanh ghi riêng.", "Luồng nằm trong tiến trình.", "Mỗi luồng có một bộ nhớ hoàn toàn riêng."),
            ("Lý do chuyển đổi nhanh", 1, "Chuyển luồng trong cùng tiến trình không phải đổi không gian địa chỉ nên không phải nạp lại bảng trang và ít mất dữ liệu trong TLB, bộ nhớ đệm.", "Vì luồng nhẹ hơn tiến trình.", "Vì luồng không cần CPU để chạy."),
        ]),
        (3, 2, "Trình bày cơ chế phân trang và nêu ưu, nhược điểm.", "Chia bộ nhớ ảo thành trang, bộ nhớ vật lý thành khung, ánh xạ qua bảng trang.", [
            ("Cơ chế", 1, "Bộ nhớ logic chia thành các trang, bộ nhớ vật lý chia thành các khung cùng kích thước, bảng trang ánh xạ số trang sang số khung.", "Bộ nhớ được chia thành các trang.", "Bộ nhớ được chia thành các đoạn dài ngắn khác nhau tuỳ chương trình."),
            ("Ưu điểm", 1, "Không cần cấp phát liên tục nên không có phân mảnh ngoài, dễ hiện thực bộ nhớ ảo.", "Không bị phân mảnh ngoài.", "Không bị phân mảnh trong."),
            ("Nhược điểm", 1, "Có phân mảnh trong ở trang cuối, tốn bộ nhớ cho bảng trang và mỗi lần truy cập phải dịch địa chỉ nên cần TLB.", "Tốn thêm bộ nhớ cho bảng trang.", "Không chạy được nhiều chương trình cùng lúc."),
        ]),
    ],
)
