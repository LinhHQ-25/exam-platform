"""Câu hỏi soạn sẵn, phần 2. Quy ước xem ở bank_a.py."""

OOP = (
    "Lập trình hướng đối tượng",
    "LTHDT202",
    ["Chương 1. Lớp và đối tượng", "Chương 2. Đóng gói", "Chương 3. Kế thừa và đa hình", "Chương 4. Giao diện và lớp trừu tượng", "Chương 5. Ngoại lệ và tập hợp"],
    [
        (0, 1, "Trong Java, đối tượng được tạo bằng từ khoá nào?", ["new", "class", "this", "static"], "new cấp phát bộ nhớ và gọi hàm khởi tạo."),
        (0, 1, "Hàm khởi tạo (constructor) trong Java có đặc điểm nào?", ["Trùng tên với lớp và không có kiểu trả về", "Luôn có kiểu trả về void", "Phải có từ khoá static", "Mỗi lớp chỉ có đúng một hàm khởi tạo"], "Có thể nạp chồng nhiều hàm khởi tạo với tham số khác nhau."),
        (0, 2, "Thuộc tính khai báo static có ý nghĩa gì?", ["Dùng chung cho mọi đối tượng của lớp", "Không thể thay đổi giá trị", "Chỉ truy cập được trong hàm khởi tạo", "Mỗi đối tượng có một bản riêng"], "Không đổi được giá trị là ý nghĩa của final."),
        (0, 3, "Hai biến a, b cùng kiểu String có nội dung giống nhau nhưng tạo bằng new. Biểu thức nào trả về true?", ["a.equals(b)", "a == b", "a = b.length()", "a.compareTo(b) == 1"], "== so sánh tham chiếu, equals so sánh nội dung."),
        (1, 1, "Thành viên private của một lớp truy cập được từ đâu?", ["Chỉ bên trong lớp đó", "Mọi lớp trong cùng gói", "Mọi lớp con", "Mọi nơi trong chương trình"], "Lớp con cũng không truy cập trực tiếp được thành viên private."),
        (1, 2, "Mục đích chính của đóng gói là gì?", ["Che giấu dữ liệu và kiểm soát việc truy cập", "Giúp chương trình chạy nhanh hơn", "Cho phép đa kế thừa", "Giảm dung lượng tệp mã nguồn"], "Thuộc tính private kèm getter/setter có kiểm tra hợp lệ."),
        (1, 2, "Từ mức truy cập hẹp nhất đến rộng nhất trong Java, thứ tự nào đúng?", ["private, mặc định, protected, public", "private, protected, mặc định, public", "mặc định, private, protected, public", "protected, private, public, mặc định"], "protected gồm cùng gói và lớp con ở gói khác."),
        (2, 1, "Từ khoá nào dùng để kế thừa một lớp trong Java?", ["extends", "implements", "inherits", "super"], "implements dùng với interface."),
        (2, 2, "Ghi đè (overriding) khác nạp chồng (overloading) ở điểm nào?", ["Ghi đè giữ nguyên tên và danh sách tham số, ở lớp con", "Ghi đè đổi số lượng tham số trong cùng lớp", "Nạp chồng chỉ xảy ra ở lớp con", "Hai khái niệm giống nhau"], "Nạp chồng: cùng tên, khác tham số. Ghi đè: lớp con viết lại phương thức của lớp cha."),
        (2, 2, "Từ khoá super dùng để làm gì?", ["Tham chiếu tới thành phần của lớp cha", "Tham chiếu tới đối tượng hiện tại", "Tạo đối tượng mới", "Ngăn kế thừa"], "super(...) gọi hàm khởi tạo của lớp cha."),
        (2, 3, "Animal a = new Dog(); a.sound(); với sound() được ghi đè trong Dog. Phương thức nào chạy?", ["sound() của Dog", "sound() của Animal", "Lỗi biên dịch", "Cả hai lần lượt"], "Phương thức thực thi được chọn theo kiểu thật của đối tượng khi chạy."),
        (2, 3, "Khai báo một lớp là final có tác dụng gì?", ["Không lớp nào kế thừa được lớp đó", "Không tạo được đối tượng của lớp", "Mọi thuộc tính thành hằng số", "Lớp chỉ có một đối tượng"], "Ví dụ lớp String của Java là final."),
        (3, 1, "Lớp trừu tượng (abstract class) có đặc điểm nào?", ["Không tạo đối tượng trực tiếp được", "Không được chứa thuộc tính", "Phải có ít nhất hai lớp con", "Mọi phương thức đều phải trừu tượng"], "Lớp trừu tượng có thể chứa cả phương thức đã cài đặt."),
        (3, 2, "Một lớp Java có thể cài đặt bao nhiêu interface?", ["Nhiều interface", "Đúng một interface", "Tối đa hai interface", "Không cài đặt được interface nào"], "Java không đa kế thừa lớp nhưng cho cài đặt nhiều interface."),
        (4, 1, "Khối nào luôn được thực thi dù có ngoại lệ hay không?", ["finally", "catch", "try", "throw"], "finally thường dùng để đóng tài nguyên."),
        (4, 2, "Cấu trúc nào của Java không cho phép phần tử trùng nhau?", ["HashSet", "ArrayList", "LinkedList", "Vector"], "HashSet dựa vào hashCode và equals để loại trùng."),
        (4, 3, "Ngoại lệ nào là ngoại lệ không kiểm tra (unchecked)?", ["NullPointerException", "IOException", "SQLException", "ClassNotFoundException"], "Các lớp con của RuntimeException không bắt buộc phải bắt hoặc khai báo."),
    ],
    [
        (0, 1, "Những tính chất nào là đặc trưng của lập trình hướng đối tượng?", ["Đóng gói", "Kế thừa", "Đa hình"], ["Đệ quy", "Biên dịch"], "Tính chất thứ tư là trừu tượng hoá."),
        (3, 3, "Những phát biểu nào đúng về interface trong Java?", ["Có thể chứa phương thức default", "Thuộc tính mặc định là public static final"], ["Có thể có hàm khởi tạo", "Một lớp chỉ cài đặt được một interface"], "Phương thức default có từ Java 8."),
        (4, 2, "Những lớp nào cài đặt giao diện List?", ["ArrayList", "LinkedList"], ["HashMap", "TreeSet"], "HashMap cài đặt Map, TreeSet cài đặt Set."),
    ],
    [
        (3, 2, "So sánh lớp trừu tượng và interface trong Java. Khi nào nên dùng mỗi loại?", "Lớp trừu tượng chia sẻ mã và trạng thái; interface mô tả khả năng.", [
            ("Khác nhau về thành phần", 1, "Lớp trừu tượng có thể có thuộc tính, hàm khởi tạo và phương thức đã cài đặt, còn interface chủ yếu khai báo phương thức và hằng số.", "Lớp trừu tượng có thể có phương thức đã cài đặt.", "Interface có hàm khởi tạo còn lớp trừu tượng thì không."),
            ("Khác nhau về kế thừa", 1, "Một lớp chỉ kế thừa một lớp trừu tượng nhưng có thể cài đặt nhiều interface.", "Một lớp cài đặt được nhiều interface.", "Một lớp kế thừa được nhiều lớp trừu tượng."),
            ("Khi nào dùng", 1, "Dùng lớp trừu tượng khi các lớp con có quan hệ chung bản chất và chia sẻ mã, dùng interface khi các lớp khác nhau cùng có một khả năng như Comparable.", "Dùng tuỳ trường hợp, interface khi cần nhiều loại.", "Luôn dùng interface vì chạy nhanh hơn."),
        ]),
        (2, 3, "Trình bày tính đa hình trong lập trình hướng đối tượng và cho ví dụ.", "Cùng một lời gọi, hành vi tuỳ kiểu thật của đối tượng.", [
            ("Khái niệm", 1, "Đa hình là cùng một lời gọi phương thức nhưng thực hiện hành vi khác nhau tuỳ kiểu thật của đối tượng lúc chạy.", "Đa hình là một phương thức có nhiều hình thái.", "Đa hình là một lớp có nhiều thuộc tính."),
            ("Điều kiện", 1, "Cần có quan hệ kế thừa hoặc cài đặt interface, lớp con ghi đè phương thức và biến kiểu cha tham chiếu tới đối tượng con.", "Cần có kế thừa và ghi đè.", "Cần khai báo mọi phương thức là static."),
            ("Ví dụ", 1, "Ví dụ Shape s = new Circle() rồi gọi s.area() sẽ chạy area() của Circle, đổi sang Rectangle thì tính theo hình chữ nhật mà không sửa mã gọi.", "Ví dụ lớp Dog và Cat đều có phương thức sound().", "Ví dụ khai báo int a và double a trong cùng một hàm."),
        ]),
        (1, 1, "Vì sao nên khai báo thuộc tính là private và cung cấp getter, setter?", "Bảo vệ dữ liệu, kiểm tra hợp lệ, dễ thay đổi bên trong.", [
            ("Bảo vệ dữ liệu", 1, "Bên ngoài không sửa trực tiếp được thuộc tính nên đối tượng không rơi vào trạng thái sai.", "Để bảo vệ dữ liệu.", "Để người khác không đọc được mã nguồn."),
            ("Kiểm tra hợp lệ", 1, "Setter có thể kiểm tra giá trị trước khi gán, ví dụ từ chối điểm nhỏ hơn 0 hoặc lớn hơn 10.", "Setter dùng để gán giá trị.", "Setter làm chương trình chạy nhanh hơn."),
            ("Dễ thay đổi", 1, "Có thể đổi cách lưu trữ bên trong mà không ảnh hưởng các lớp đang sử dụng.", "Dễ bảo trì hơn.", "Không bao giờ phải sửa lớp nữa."),
        ]),
    ],
)

TRR = (
    "Toán rời rạc",
    "TRR101",
    ["Chương 1. Logic mệnh đề", "Chương 2. Tập hợp và quan hệ", "Chương 3. Phép đếm", "Chương 4. Số học", "Chương 5. Lý thuyết đồ thị"],
    [
        (0, 1, "Mệnh đề p → q sai khi nào?", ["p đúng và q sai", "p sai và q đúng", "p sai và q sai", "p đúng và q đúng"], "Các trường hợp còn lại phép kéo theo đều đúng."),
        (0, 2, "Mệnh đề nào tương đương với ¬(p ∧ q)?", ["¬p ∨ ¬q", "¬p ∧ ¬q", "p ∨ q", "¬p → q"], "Đây là luật De Morgan."),
        (0, 2, "Mệnh đề phản đảo của \"Nếu trời mưa thì đường ướt\" là gì?", ["Nếu đường không ướt thì trời không mưa", "Nếu đường ướt thì trời mưa", "Nếu trời không mưa thì đường không ướt", "Trời mưa và đường không ướt"], "Phản đảo của p → q là ¬q → ¬p, luôn tương đương với mệnh đề gốc."),
        (0, 3, "Phủ định của \"Mọi sinh viên đều đã nộp bài\" là gì?", ["Có ít nhất một sinh viên chưa nộp bài", "Mọi sinh viên đều chưa nộp bài", "Không sinh viên nào nộp bài", "Có ít nhất một sinh viên đã nộp bài"], "¬∀x P(x) tương đương ∃x ¬P(x)."),
        (1, 1, "Tập có n phần tử có bao nhiêu tập con?", ["$2^n$", "$n^2$", "$2n$", "$n!$"], "Mỗi phần tử có hai khả năng: thuộc hoặc không thuộc tập con."),
        (1, 2, "Quan hệ tương đương phải có những tính chất nào?", ["Phản xạ, đối xứng, bắc cầu", "Phản xạ, phản đối xứng, bắc cầu", "Đối xứng và bắc cầu", "Phản xạ và đối xứng"], "Phản xạ, phản đối xứng, bắc cầu là quan hệ thứ tự."),
        (1, 3, "Quan hệ \"chia hết cho\" trên tập số nguyên dương là quan hệ gì?", ["Quan hệ thứ tự bộ phận", "Quan hệ tương đương", "Quan hệ thứ tự toàn phần", "Quan hệ đối xứng"], "Phản xạ, phản đối xứng, bắc cầu; nhưng 2 và 3 không so sánh được."),
        (2, 1, "Có bao nhiêu cách xếp 5 sinh viên thành một hàng dọc?", ["120", "25", "60", "3125"], "5! = 120."),
        (2, 2, "Trong 13 người luôn có ít nhất hai người cùng tháng sinh. Kết luận này dựa trên nguyên lý nào?", ["Nguyên lý Dirichlet", "Nguyên lý bù trừ", "Nguyên lý quy nạp", "Nguyên lý nhân"], "13 người xếp vào 12 tháng nên có tháng chứa ít nhất 2 người."),
        (3, 1, "Hai số nguyên tố cùng nhau khi nào?", ["Ước chung lớn nhất bằng 1", "Cả hai đều là số nguyên tố", "Tích của chúng là số lẻ", "Bội chung nhỏ nhất bằng 1"], "Ví dụ 8 và 9 nguyên tố cùng nhau dù không số nào là số nguyên tố."),
        (3, 2, "Thuật toán Euclid dùng để tìm gì?", ["Ước chung lớn nhất của hai số", "Mọi số nguyên tố nhỏ hơn n", "Đường đi ngắn nhất", "Bao đóng của quan hệ"], "Dựa trên gcd(a, b) = gcd(b, a mod b)."),
        (4, 1, "Tổng bậc của tất cả các đỉnh trong đồ thị vô hướng bằng gì?", ["Hai lần số cạnh", "Số cạnh", "Số đỉnh", "Số đỉnh cộng số cạnh"], "Mỗi cạnh đóng góp 1 vào bậc của hai đỉnh."),
        (4, 2, "Đồ thị liên thông có chu trình Euler khi nào?", ["Mọi đỉnh đều có bậc chẵn", "Có đúng hai đỉnh bậc lẻ", "Mọi đỉnh đều có bậc lẻ", "Số cạnh là số chẵn"], "Có đúng hai đỉnh bậc lẻ thì chỉ có đường đi Euler."),
        (4, 2, "Cây có n đỉnh có bao nhiêu cạnh?", ["n − 1", "n", "n + 1", "2n"], "Thêm một cạnh bất kỳ vào cây sẽ tạo thành chu trình."),
        (4, 3, "Đồ thị đầy đủ K₅ có bao nhiêu cạnh?", ["10", "5", "20", "25"], "n(n − 1)/2 = 5 × 4 / 2 = 10."),
    ],
    [
        (0, 2, "Những công thức nào là hằng đúng?", ["p ∨ ¬p", "p → p"], ["p ∧ ¬p", "p → q"], "p ∧ ¬p luôn sai; p → q phụ thuộc giá trị của p, q."),
        (4, 2, "Những phát biểu nào đúng về cây?", ["Liên thông và không có chu trình", "Giữa hai đỉnh có đúng một đường đi đơn"], ["Luôn có đỉnh bậc 3", "Bỏ một cạnh vẫn liên thông"], "Bỏ bất kỳ cạnh nào của cây cũng làm mất liên thông."),
    ],
    [
        (0, 2, "Lập luận để chứng minh p → q tương đương với ¬p ∨ q.", "Lập bảng chân trị hoặc xét các trường hợp của p.", [
            ("Giá trị của p → q", 1, "p → q chỉ sai khi p đúng và q sai, đúng trong ba trường hợp còn lại.", "p → q sai khi q sai.", "p → q chỉ đúng khi cả p và q đều đúng."),
            ("Giá trị của ¬p ∨ q", 1, "¬p ∨ q chỉ sai khi ¬p sai và q sai, tức là p đúng và q sai.", "¬p ∨ q sai khi cả hai sai.", "¬p ∨ q luôn đúng."),
            ("Kết luận", 1, "Hai công thức có cùng giá trị ở cả bốn trường hợp của p và q nên tương đương logic.", "Vậy hai mệnh đề tương đương.", "Vậy hai mệnh đề là phủ định của nhau."),
        ]),
        (2, 3, "Chứng minh bằng quy nạp: 1 + 2 + ... + n = n(n + 1)/2 với mọi n ≥ 1.", "Bước cơ sở n = 1, giả thiết đúng với k, chứng minh đúng với k + 1.", [
            ("Bước cơ sở", 1, "Với n = 1, vế trái bằng 1 và vế phải bằng 1 × 2 / 2 = 1 nên đẳng thức đúng.", "Với n = 1 thì đúng.", "Với n = 0 thì vế trái bằng 1."),
            ("Giả thiết quy nạp", 1, "Giả sử đẳng thức đúng với n = k, tức là 1 + 2 + ... + k = k(k + 1)/2.", "Giả sử đúng với k.", "Giả sử đẳng thức đúng với mọi n."),
            ("Bước quy nạp", 1, "Khi đó 1 + ... + k + (k + 1) = k(k + 1)/2 + (k + 1) = (k + 1)(k + 2)/2, nên đúng với n = k + 1.", "Cộng thêm k + 1 vào hai vế thì được điều phải chứng minh.", "Thay k bằng 2 thấy đúng nên suy ra đúng với mọi n."),
        ]),
    ],
)

HM = (
    "Nhập môn học máy",
    "HM401",
    ["Chương 1. Khái niệm cơ bản", "Chương 2. Hồi quy", "Chương 3. Phân lớp", "Chương 4. Đánh giá mô hình", "Chương 5. Học không giám sát"],
    [
        (0, 1, "Học có giám sát khác học không giám sát ở điểm nào?", ["Dữ liệu huấn luyện có nhãn", "Không cần dữ liệu huấn luyện", "Luôn dùng mạng nơ-ron", "Chỉ áp dụng cho ảnh"], "Học không giám sát tìm cấu trúc trong dữ liệu không nhãn."),
        (0, 1, "Dự đoán giá nhà theo diện tích là bài toán gì?", ["Hồi quy", "Phân lớp", "Phân cụm", "Giảm chiều"], "Đầu ra là một số liên tục."),
        (0, 2, "Quá khớp (overfitting) là hiện tượng nào?", ["Mô hình rất tốt trên tập huấn luyện nhưng kém trên dữ liệu mới", "Mô hình kém trên cả tập huấn luyện và tập kiểm tra", "Mô hình huấn luyện quá nhanh", "Dữ liệu có quá ít đặc trưng"], "Kém trên cả hai tập là chưa khớp (underfitting)."),
        (0, 2, "Vì sao phải tách riêng tập kiểm tra?", ["Để ước lượng khả năng tổng quát hoá trên dữ liệu chưa gặp", "Để tăng số mẫu huấn luyện", "Để mô hình hội tụ nhanh hơn", "Để loại bỏ dữ liệu nhiễu"], "Đánh giá trên dữ liệu đã học cho kết quả lạc quan giả."),
        (1, 1, "Hàm mất mát thường dùng cho hồi quy tuyến tính là gì?", ["Sai số bình phương trung bình (MSE)", "Entropy chéo", "Độ chính xác", "Khoảng cách Hamming"], "Entropy chéo thường dùng cho phân lớp."),
        (1, 2, "Tốc độ học (learning rate) quá lớn trong hạ gradient gây ra điều gì?", ["Hàm mất mát dao động hoặc phân kỳ", "Luôn hội tụ nhanh hơn", "Mô hình không thay đổi", "Tự động giảm quá khớp"], "Tốc độ học quá nhỏ thì hội tụ rất chậm."),
        (1, 3, "Chính quy hoá L2 (Ridge) tác động thế nào tới trọng số?", ["Kéo các trọng số nhỏ lại nhưng thường không về đúng 0", "Đưa nhiều trọng số về đúng 0", "Tăng độ lớn trọng số", "Không ảnh hưởng tới trọng số"], "L1 (Lasso) mới hay cho trọng số bằng 0."),
        (2, 1, "Hồi quy logistic dùng cho bài toán nào?", ["Phân lớp", "Hồi quy giá trị liên tục", "Phân cụm", "Sinh ảnh"], "Đầu ra là xác suất thuộc lớp, qua hàm sigmoid."),
        (2, 2, "Trong k-NN, chọn k quá nhỏ (ví dụ k = 1) dễ dẫn tới điều gì?", ["Nhạy với nhiễu và dễ quá khớp", "Mọi điểm đều về cùng một lớp", "Tốc độ dự đoán nhanh gấp đôi", "Không cần tính khoảng cách"], "k quá lớn thì ngược lại, ranh giới bị làm trơn quá mức."),
        (2, 2, "Naive Bayes giả định điều gì?", ["Các đặc trưng độc lập có điều kiện khi biết lớp", "Các lớp có số mẫu bằng nhau", "Dữ liệu phân bố đều", "Các đặc trưng phụ thuộc tuyến tính"], "Giả định này hiếm khi đúng nhưng mô hình vẫn hoạt động tốt với văn bản."),
        (2, 3, "Vì sao nên chuẩn hoá đặc trưng trước khi dùng k-NN hoặc SVM?", ["Để đặc trưng có thang đo lớn không lấn át khoảng cách", "Để giảm số mẫu", "Để dữ liệu có nhãn", "Để tăng số lớp"], "Cây quyết định thì không nhạy với thang đo."),
        (3, 1, "Tập dữ liệu có 95% mẫu âm. Mô hình luôn đoán âm có độ chính xác (accuracy) bao nhiêu?", ["95%", "5%", "50%", "0%"], "Vì vậy accuracy gây hiểu nhầm khi dữ liệu lệch lớp."),
        (3, 2, "Bài toán sàng lọc bệnh nguy hiểm nên ưu tiên chỉ số nào?", ["Độ phủ (recall)", "Độ chính xác dự đoán dương (precision)", "Thời gian huấn luyện", "Số tham số"], "Bỏ sót người bệnh (âm giả) nguy hiểm hơn báo nhầm."),
        (3, 2, "Kiểm định chéo 5 phần (5-fold) huấn luyện mô hình bao nhiêu lần?", ["5", "1", "10", "4"], "Mỗi lần dùng 4 phần để huấn luyện, 1 phần để đánh giá."),
        (4, 1, "Thuật toán k-means dùng để làm gì?", ["Phân cụm dữ liệu", "Phân lớp có nhãn", "Hồi quy", "Dịch máy"], "k là số cụm, phải chọn trước."),
        (4, 2, "PCA dùng để làm gì?", ["Giảm số chiều mà giữ lại nhiều phương sai nhất", "Tăng số mẫu dữ liệu", "Gán nhãn tự động", "Chọn tốc độ học"], "Các thành phần chính là những hướng có phương sai lớn nhất."),
    ],
    [
        (0, 2, "Những cách nào giúp giảm quá khớp?", ["Thêm dữ liệu huấn luyện", "Chính quy hoá", "Dừng sớm"], ["Tăng số tham số", "Huấn luyện lâu hơn nữa"], "Hai cách sau làm mô hình bám dữ liệu huấn luyện chặt hơn."),
        (2, 1, "Những thuật toán nào dùng được cho phân lớp?", ["Cây quyết định", "SVM", "k-NN"], ["k-means", "PCA"], "k-means và PCA thuộc học không giám sát."),
    ],
    [
        (0, 2, "Quá khớp là gì? Nêu cách nhận biết và hai cách khắc phục.", "Mô hình học cả nhiễu; sai số huấn luyện thấp, sai số kiểm tra cao.", [
            ("Khái niệm", 1, "Quá khớp là khi mô hình học cả nhiễu của tập huấn luyện nên không tổng quát hoá được cho dữ liệu mới.", "Quá khớp là mô hình học quá kỹ.", "Quá khớp là mô hình quá đơn giản."),
            ("Cách nhận biết", 1, "Sai số trên tập huấn luyện thấp nhưng sai số trên tập kiểm định cao hơn nhiều, hai đường cong tách xa nhau.", "Kết quả kiểm tra thấp hơn huấn luyện.", "Sai số trên cả hai tập đều bằng 0."),
            ("Cách khắc phục", 1, "Có thể thêm dữ liệu, dùng chính quy hoá, dropout hoặc dừng sớm, hoặc giảm độ phức tạp của mô hình.", "Có thể thêm dữ liệu.", "Tăng số lớp của mạng cho tới khi hết quá khớp."),
        ]),
        (3, 3, "Phân biệt precision và recall. Cho ví dụ khi nào cần ưu tiên mỗi chỉ số.", "Precision = TP/(TP+FP), recall = TP/(TP+FN).", [
            ("Precision", 1, "Precision bằng TP/(TP + FP), cho biết trong các mẫu được đoán là dương có bao nhiêu mẫu đúng.", "Precision là độ chính xác.", "Precision bằng TP chia cho tổng số mẫu."),
            ("Recall", 1, "Recall bằng TP/(TP + FN), cho biết trong các mẫu dương thật mô hình tìm ra được bao nhiêu.", "Recall là độ phủ.", "Recall bằng TN/(TN + FP)."),
            ("Ví dụ ưu tiên", 1, "Lọc thư rác cần precision cao để không chặn nhầm thư thật, còn sàng lọc ung thư cần recall cao để không bỏ sót người bệnh.", "Bài toán y tế cần recall cao.", "Bài toán nào cũng chỉ cần accuracy."),
        ]),
    ],
)

CNPM = (
    "Công nghệ phần mềm",
    "CNPM304",
    ["Chương 1. Quy trình phát triển", "Chương 2. Yêu cầu phần mềm", "Chương 3. Thiết kế", "Chương 4. Kiểm thử", "Chương 5. Quản lý dự án"],
    [
        (0, 1, "Mô hình thác nước (waterfall) phù hợp khi nào?", ["Yêu cầu rõ ràng và ít thay đổi", "Yêu cầu thay đổi liên tục", "Khách hàng muốn thấy sản phẩm mỗi tuần", "Chưa biết phải làm gì"], "Mô hình đi tuần tự nên sửa yêu cầu về sau rất tốn kém."),
        (0, 1, "Trong Scrum, một Sprint thường kéo dài bao lâu?", ["1 đến 4 tuần", "1 ngày", "6 tháng", "1 năm"], "Độ dài Sprint cố định và không quá một tháng."),
        (0, 2, "Ai chịu trách nhiệm sắp thứ tự ưu tiên trong Product Backlog?", ["Product Owner", "Scrum Master", "Nhóm phát triển", "Kiểm thử viên"], "Scrum Master hỗ trợ quy trình, không quyết định ưu tiên sản phẩm."),
        (1, 1, "\"Hệ thống phản hồi trong vòng 2 giây\" là loại yêu cầu nào?", ["Yêu cầu phi chức năng", "Yêu cầu chức năng", "Yêu cầu nghiệp vụ", "Ràng buộc pháp lý"], "Yêu cầu phi chức năng nói về chất lượng: hiệu năng, bảo mật, khả dụng."),
        (1, 2, "Biểu đồ UML nào mô tả chức năng của hệ thống từ góc nhìn người dùng?", ["Biểu đồ use case", "Biểu đồ lớp", "Biểu đồ triển khai", "Biểu đồ trạng thái"], "Use case gồm tác nhân và các chức năng họ sử dụng."),
        (1, 3, "Quan hệ «include» giữa hai use case nghĩa là gì?", ["Use case gốc luôn thực hiện use case được bao gồm", "Use case mở rộng chỉ chạy trong một số điều kiện", "Hai use case không liên quan", "Use case này kế thừa use case kia"], "Có điều kiện là quan hệ «extend»."),
        (2, 1, "Thiết kế tốt nên có đặc điểm nào?", ["Kết dính cao, phụ thuộc thấp", "Kết dính thấp, phụ thuộc cao", "Kết dính thấp, phụ thuộc thấp", "Kết dính cao, phụ thuộc cao"], "High cohesion, low coupling giúp dễ sửa và tái sử dụng."),
        (2, 2, "Trong mô hình MVC, thành phần nào nhận yêu cầu của người dùng và điều phối?", ["Controller", "Model", "View", "Database"], "Model giữ dữ liệu và nghiệp vụ, View hiển thị."),
        (2, 2, "Mẫu thiết kế nào bảo đảm một lớp chỉ có duy nhất một đối tượng?", ["Singleton", "Factory Method", "Observer", "Adapter"], "Hàm khởi tạo private và một phương thức tĩnh trả về đối tượng duy nhất."),
        (2, 3, "Chữ S trong SOLID yêu cầu điều gì?", ["Mỗi lớp chỉ nên có một lý do để thay đổi", "Lớp con thay thế được lớp cha", "Mở để mở rộng, đóng để sửa đổi", "Phụ thuộc vào trừu tượng"], "Single Responsibility Principle: nguyên lý đơn trách nhiệm."),
        (3, 1, "Kiểm thử đơn vị (unit test) kiểm tra cái gì?", ["Từng hàm hoặc lớp riêng lẻ", "Toàn bộ hệ thống", "Giao tiếp giữa các hệ thống", "Mức độ hài lòng của khách hàng"], "Kiểm thử tích hợp kiểm tra các thành phần phối hợp với nhau."),
        (3, 2, "Kiểm thử hộp đen dựa vào điều gì?", ["Đặc tả đầu vào, đầu ra", "Cấu trúc mã nguồn", "Số dòng mã", "Sơ đồ luồng điều khiển"], "Kiểm thử hộp trắng mới cần biết mã nguồn."),
        (3, 3, "Ô nhập điểm nhận giá trị từ 0 đến 10. Bộ giá trị nào phù hợp nhất khi phân tích giá trị biên?", ["−1, 0, 1, 9, 10, 11", "1, 2, 3, 4", "5, 6, 7", "0, 5, 10"], "Lỗi thường nằm ngay tại biên và sát hai phía của biên."),
        (3, 2, "Kiểm thử hồi quy được thực hiện khi nào?", ["Sau khi sửa mã, để chắc chức năng cũ không hỏng", "Trước khi viết mã", "Chỉ một lần khi kết thúc dự án", "Khi thu thập yêu cầu"], "Nên tự động hoá và chạy mỗi lần thay đổi mã."),
        (4, 1, "Công cụ nào dùng để quản lý phiên bản mã nguồn?", ["Git", "Photoshop", "Excel", "Postman"], "Git lưu lịch sử thay đổi và cho phép làm việc trên nhiều nhánh."),
        (4, 2, "Đường găng (critical path) của dự án là gì?", ["Chuỗi công việc dài nhất quyết định thời gian hoàn thành dự án", "Chuỗi công việc tốn nhiều tiền nhất", "Chuỗi công việc có rủi ro cao nhất", "Chuỗi công việc ngắn nhất"], "Trễ một việc trên đường găng thì cả dự án trễ theo."),
    ],
    [
        (0, 2, "Những sự kiện nào thuộc Scrum?", ["Sprint Planning", "Daily Scrum", "Sprint Retrospective"], ["Code Freeze", "Thẩm định nhà thầu"], "Sự kiện còn lại là Sprint Review."),
        (1, 2, "Những yêu cầu nào là yêu cầu phi chức năng?", ["Mật khẩu phải được băm trước khi lưu", "Phục vụ được 500 người cùng lúc"], ["Sinh viên xem được điểm", "Giảng viên tạo được đề thi"], "Hai ý sau mô tả chức năng hệ thống cung cấp."),
    ],
    [
        (0, 2, "So sánh mô hình thác nước và phát triển linh hoạt (Agile).", "Thác nước tuần tự, Agile lặp và thích nghi.", [
            ("Cách tổ chức", 1, "Thác nước làm tuần tự từng giai đoạn, xong giai đoạn trước mới sang giai đoạn sau, còn Agile chia thành nhiều vòng lặp ngắn, mỗi vòng có sản phẩm dùng được.", "Thác nước làm tuần tự, Agile làm lặp.", "Agile làm tuần tự còn thác nước làm lặp lại nhiều lần."),
            ("Khả năng thay đổi", 1, "Thác nước khó và tốn kém khi yêu cầu thay đổi, Agile đón nhận thay đổi ở đầu mỗi vòng lặp.", "Agile linh hoạt hơn.", "Thác nước dễ thay đổi yêu cầu hơn Agile."),
            ("Trường hợp phù hợp", 1, "Thác nước hợp với dự án yêu cầu ổn định như phần mềm theo quy định, Agile hợp với sản phẩm mới cần phản hồi thường xuyên của khách hàng.", "Agile hợp với dự án hay thay đổi.", "Agile chỉ dùng cho dự án một người."),
        ]),
        (3, 2, "Phân biệt kiểm thử hộp đen và kiểm thử hộp trắng. Nêu một kỹ thuật của mỗi loại.", "Hộp đen dựa vào đặc tả, hộp trắng dựa vào mã nguồn.", [
            ("Hộp đen", 1, "Kiểm thử hộp đen chỉ dựa vào đặc tả đầu vào và đầu ra, không cần biết mã nguồn, thường do kiểm thử viên thực hiện.", "Hộp đen là không nhìn mã nguồn.", "Hộp đen là kiểm thử khi tắt màn hình."),
            ("Hộp trắng", 1, "Kiểm thử hộp trắng dựa vào cấu trúc bên trong của mã để chạy qua các nhánh, thường do lập trình viên thực hiện.", "Hộp trắng là xem mã nguồn.", "Hộp trắng là khách hàng tự kiểm thử."),
            ("Kỹ thuật", 1, "Hộp đen có phân lớp tương đương và phân tích giá trị biên, hộp trắng có bao phủ câu lệnh và bao phủ nhánh.", "Hộp đen có phân tích giá trị biên.", "Cả hai đều chỉ có kỹ thuật chạy thử ngẫu nhiên."),
        ]),
    ],
)
