/*
  Dữ liệu minh hoạ cho thư viện đề công khai.
  Tên giáo viên, trường và đề đều là tự đặt. Khi có API thư viện,
  các hàm ở cuối file sẽ được thay bằng lời gọi tới máy chủ.
*/

export interface Subject {
  id: string;
  name: string;
  symbol: string;
  color: string;
  tint: string;
}

export const SUBJECTS: Subject[] = [
  { id: "toan", name: "Toán", symbol: "T", color: "#2f5bd3", tint: "#e8eefc" },
  { id: "ngu-van", name: "Ngữ văn", symbol: "Nv", color: "#c2410c", tint: "#fdeee5" },
  { id: "tieng-anh", name: "Tiếng Anh", symbol: "Ta", color: "#0f766e", tint: "#e2f4f1" },
  { id: "vat-li", name: "Vật lí", symbol: "Vl", color: "#b45309", tint: "#fdf1dc" },
  { id: "hoa-hoc", name: "Hoá học", symbol: "Hh", color: "#7c3aed", tint: "#f1eafe" },
  { id: "sinh-hoc", name: "Sinh học", symbol: "Sh", color: "#15803d", tint: "#e5f5e9" },
  { id: "lich-su", name: "Lịch sử", symbol: "Ls", color: "#9f1239", tint: "#fce7ec" },
  { id: "tin-hoc", name: "Tin học", symbol: "Th", color: "#0369a1", tint: "#e0f0fa" },
];

export const GRADES = [6, 7, 8, 9, 10, 11, 12];

export const BOOKS = ["Kết nối tri thức", "Chân trời sáng tạo", "Cánh diều"];

export const KINDS = ["Ôn tập chương", "Kiểm tra 15 phút", "Giữa học kì I", "Cuối học kì I"];

export interface Teacher {
  id: string;
  name: string;
  subjectId: string;
  school: string;
  province: string;
}

export const TEACHERS: Teacher[] = [
  { id: "nguyen-minh-anh", name: "Nguyễn Minh Anh", subjectId: "toan", school: "THPT Bình Minh", province: "TP. Hồ Chí Minh" },
  { id: "tran-thu-ha", name: "Trần Thu Hà", subjectId: "tieng-anh", school: "THPT Sông Hàn", province: "Đà Nẵng" },
  { id: "le-quoc-bao", name: "Lê Quốc Bảo", subjectId: "vat-li", school: "THPT Bình Minh", province: "TP. Hồ Chí Minh" },
  { id: "pham-ngoc-lan", name: "Phạm Ngọc Lan", subjectId: "hoa-hoc", school: "THPT Hồng Lĩnh", province: "Nghệ An" },
  { id: "vo-thanh-tam", name: "Võ Thanh Tâm", subjectId: "sinh-hoc", school: "THPT Tây Đô", province: "Cần Thơ" },
  { id: "do-hai-yen", name: "Đỗ Hải Yến", subjectId: "ngu-van", school: "THCS Hoà Bình", province: "Hà Nội" },
  { id: "bui-duc-trung", name: "Bùi Đức Trung", subjectId: "lich-su", school: "THPT Hồng Lĩnh", province: "Nghệ An" },
  { id: "hoang-gia-huy", name: "Hoàng Gia Huy", subjectId: "tin-hoc", school: "THPT Sông Hàn", province: "Đà Nẵng" },
];

export interface Question {
  text: string;
  options: [string, string, string, string];
  answer: number;
  explanation: string;
}

export interface QuestionSet {
  id: string;
  title: string;
  subjectId: string;
  grade: number;
  book: string;
  chapter: string;
  kind: string;
  minutes: number;
  teacherId: string;
  publishedAt: string;
  description: string;
  questions: Question[];
}

export const SETS: QuestionSet[] = [
  {
    id: "toan-12-cuc-tri",
    title: "Đạo hàm và cực trị của hàm số",
    subjectId: "toan",
    grade: 12,
    book: "Kết nối tri thức",
    chapter: "Chương I. Ứng dụng đạo hàm để khảo sát hàm số",
    kind: "Kiểm tra 15 phút",
    minutes: 15,
    teacherId: "nguyen-minh-anh",
    publishedAt: "2026-12-20",
    description: "Ôn lại cách tìm cực trị, giá trị nhỏ nhất và tiệm cận trước bài kiểm tra 15 phút.",
    questions: [
      {
        text: "Hàm số y = x³ − 3x có bao nhiêu điểm cực trị?",
        options: ["0", "1", "2", "3"],
        answer: 2,
        explanation: "y′ = 3x² − 3 = 0 khi x = 1 hoặc x = −1, và y′ đổi dấu tại cả hai điểm nên hàm số có 2 điểm cực trị.",
      },
      {
        text: "Hàm số y = x³ − 3x đạt cực đại tại",
        options: ["x = −1", "x = 0", "x = 1", "x = 3"],
        answer: 0,
        explanation: "y″ = 6x. Tại x = −1 thì y″ = −6 < 0 nên hàm số đạt cực đại tại x = −1.",
      },
      {
        text: "Đạo hàm của hàm số y = e²ˣ là",
        options: ["e²ˣ", "2e²ˣ", "2xe²ˣ", "e²ˣ / 2"],
        answer: 1,
        explanation: "Theo quy tắc đạo hàm hàm hợp, (eᵘ)′ = u′eᵘ với u = 2x nên y′ = 2e²ˣ.",
      },
      {
        text: "Đường tiệm cận đứng của đồ thị hàm số y = (2x + 1) / (x − 1) là",
        options: ["x = −1", "x = 1", "y = 2", "y = 1"],
        answer: 1,
        explanation: "Mẫu bằng 0 khi x = 1, còn tử khác 0 tại đó, nên x = 1 là tiệm cận đứng. y = 2 là tiệm cận ngang.",
      },
      {
        text: "Giá trị nhỏ nhất của hàm số y = x² − 4x + 5 trên ℝ là",
        options: ["0", "1", "2", "5"],
        answer: 1,
        explanation: "y = (x − 2)² + 1 ≥ 1, dấu bằng xảy ra khi x = 2.",
      },
    ],
  },
  {
    id: "anh-12-thi-cau-truc",
    title: "Thì của động từ và các cấu trúc thường gặp",
    subjectId: "tieng-anh",
    grade: 12,
    book: "Kết nối tri thức",
    chapter: "Ôn tập ngữ pháp học kì I",
    kind: "Cuối học kì I",
    minutes: 10,
    teacherId: "tran-thu-ha",
    publishedAt: "2026-12-18",
    description: "Câu hỏi ngắn về thì quá khứ hoàn thành, hiện tại hoàn thành, câu điều kiện và câu bị động.",
    questions: [
      {
        text: "By the time we arrived, the film ___.",
        options: ["starts", "has started", "had started", "was starting"],
        answer: 2,
        explanation: "Hành động xảy ra trước một mốc trong quá khứ (by the time we arrived) dùng thì quá khứ hoàn thành.",
      },
      {
        text: "She has lived in this city ___ 2019.",
        options: ["for", "since", "in", "from"],
        answer: 1,
        explanation: "Since đi với một mốc thời gian, for đi với một khoảng thời gian.",
      },
      {
        text: "If I ___ you, I would accept the offer.",
        options: ["am", "was being", "were", "had been"],
        answer: 2,
        explanation: "Câu điều kiện loại 2 dùng were cho mọi ngôi trong mệnh đề if.",
      },
      {
        text: "He suggested ___ to the museum on Sunday.",
        options: ["go", "going", "to go", "went"],
        answer: 1,
        explanation: "Suggest đi với V-ing khi không có chủ ngữ phía sau.",
      },
      {
        text: "The letter ___ yesterday morning.",
        options: ["sent", "is sent", "was sent", "has sent"],
        answer: 2,
        explanation: "Lá thư được gửi (bị động) vào một thời điểm xác định trong quá khứ nên dùng was sent.",
      },
    ],
  },
  {
    id: "li-11-dao-dong",
    title: "Dao động điều hoà",
    subjectId: "vat-li",
    grade: 11,
    book: "Kết nối tri thức",
    chapter: "Chương I. Dao động",
    kind: "Ôn tập chương",
    minutes: 15,
    teacherId: "le-quoc-bao",
    publishedAt: "2026-12-15",
    description: "Biên độ, chu kì, vận tốc và gia tốc trong dao động điều hoà; con lắc lò xo.",
    questions: [
      {
        text: "Một vật dao động theo phương trình x = 5cos(4πt + π/3) cm. Biên độ dao động là",
        options: ["4 cm", "5 cm", "10 cm", "π/3 cm"],
        answer: 1,
        explanation: "Phương trình có dạng x = Acos(ωt + φ) nên A = 5 cm.",
      },
      {
        text: "Với phương trình x = 5cos(4πt + π/3) cm, chu kì dao động là",
        options: ["0,25 s", "0,5 s", "2 s", "4 s"],
        answer: 1,
        explanation: "ω = 4π rad/s nên T = 2π/ω = 0,5 s.",
      },
      {
        text: "Khi vật dao động điều hoà đi qua vị trí cân bằng thì tốc độ của vật",
        options: ["bằng 0", "cực đại", "bằng một nửa giá trị cực đại", "cực tiểu nhưng khác 0"],
        answer: 1,
        explanation: "Tại vị trí cân bằng động năng lớn nhất nên tốc độ đạt cực đại, v = ωA.",
      },
      {
        text: "Trong dao động điều hoà, gia tốc của vật",
        options: ["cùng pha với li độ", "ngược pha với li độ", "sớm pha π/2 so với li độ", "luôn không đổi"],
        answer: 1,
        explanation: "a = −ω²x nên gia tốc luôn ngược pha với li độ.",
      },
      {
        text: "Con lắc lò xo có k = 100 N/m, vật nặng m = 0,25 kg. Tần số góc của con lắc là",
        options: ["4 rad/s", "10 rad/s", "20 rad/s", "400 rad/s"],
        answer: 2,
        explanation: "ω = √(k/m) = √(100 / 0,25) = √400 = 20 rad/s.",
      },
    ],
  },
  {
    id: "hoa-10-nguyen-tu",
    title: "Cấu tạo nguyên tử và bảng tuần hoàn",
    subjectId: "hoa-hoc",
    grade: 10,
    book: "Cánh diều",
    chapter: "Chủ đề 1. Cấu tạo nguyên tử",
    kind: "Giữa học kì I",
    minutes: 15,
    teacherId: "pham-ngoc-lan",
    publishedAt: "2026-11-02",
    description: "Thành phần nguyên tử, đồng vị, cấu hình electron và xu hướng biến đổi trong bảng tuần hoàn.",
    questions: [
      {
        text: "Hạt mang điện tích dương trong hạt nhân nguyên tử là",
        options: ["electron", "proton", "neutron", "photon"],
        answer: 1,
        explanation: "Hạt nhân gồm proton (mang điện dương) và neutron (không mang điện).",
      },
      {
        text: "Nguyên tử sodium (Z = 11) có bao nhiêu electron ở lớp ngoài cùng?",
        options: ["1", "2", "3", "8"],
        answer: 0,
        explanation: "Cấu hình electron 1s²2s²2p⁶3s¹, các lớp lần lượt có 2, 8, 1 electron.",
      },
      {
        text: "Nguyên tố có Z = 17 thuộc nhóm nào?",
        options: ["IA", "VA", "VIA", "VIIA"],
        answer: 3,
        explanation: "Cấu hình 1s²2s²2p⁶3s²3p⁵ có 7 electron lớp ngoài cùng, thuộc nhóm VIIA (chlorine).",
      },
      {
        text: "Đồng vị là những nguyên tử",
        options: [
          "có cùng số neutron, khác số proton",
          "có cùng số proton, khác số neutron",
          "có cùng số khối",
          "có cùng số electron lớp ngoài cùng",
        ],
        answer: 1,
        explanation: "Đồng vị của một nguyên tố có cùng số proton nhưng khác số neutron, nên khác số khối.",
      },
      {
        text: "Trong một chu kì, theo chiều tăng điện tích hạt nhân, bán kính nguyên tử",
        options: ["tăng dần", "giảm dần", "không đổi", "tăng rồi giảm"],
        answer: 1,
        explanation: "Số lớp electron không đổi nhưng điện tích hạt nhân tăng, lực hút mạnh hơn nên bán kính giảm.",
      },
    ],
  },
  {
    id: "sinh-12-di-truyen",
    title: "Cơ chế di truyền ở cấp phân tử",
    subjectId: "sinh-hoc",
    grade: 12,
    book: "Chân trời sáng tạo",
    chapter: "Chương 1. Di truyền phân tử",
    kind: "Ôn tập chương",
    minutes: 10,
    teacherId: "vo-thanh-tam",
    publishedAt: "2026-12-10",
    description: "Mã di truyền, nhân đôi DNA, phiên mã và quy luật phân li.",
    questions: [
      {
        text: "Mã di truyền là mã bộ mấy?",
        options: ["Bộ hai", "Bộ ba", "Bộ bốn", "Bộ sáu"],
        answer: 1,
        explanation: "Cứ ba nucleotide liên tiếp mã hoá một amino acid.",
      },
      {
        text: "Codon mở đầu trên mRNA là",
        options: ["UAA", "UAG", "AUG", "UGA"],
        answer: 2,
        explanation: "AUG là codon mở đầu và mã hoá methionine. UAA, UAG, UGA là codon kết thúc.",
      },
      {
        text: "Sản phẩm của quá trình phiên mã là",
        options: ["DNA", "RNA", "protein", "amino acid"],
        answer: 1,
        explanation: "Phiên mã tổng hợp RNA dựa trên mạch khuôn của gene.",
      },
      {
        text: "Enzyme nối các đoạn Okazaki trong quá trình nhân đôi DNA là",
        options: ["helicase", "DNA polymerase", "ligase", "RNA polymerase"],
        answer: 2,
        explanation: "Ligase nối các đoạn Okazaki trên mạch được tổng hợp gián đoạn.",
      },
      {
        text: "Phép lai Aa × Aa cho tỉ lệ kiểu gene ở đời con là",
        options: ["1 : 1", "3 : 1", "1 : 2 : 1", "9 : 3 : 3 : 1"],
        answer: 2,
        explanation: "Đời con gồm 1 AA : 2 Aa : 1 aa. Tỉ lệ 3 : 1 là tỉ lệ kiểu hình khi A trội hoàn toàn.",
      },
    ],
  },
  {
    id: "su-12-moc-lich-su",
    title: "Các mốc lịch sử Việt Nam và thế giới",
    subjectId: "lich-su",
    grade: 12,
    book: "Kết nối tri thức",
    chapter: "Ôn tập học kì I",
    kind: "Cuối học kì I",
    minutes: 10,
    teacherId: "bui-duc-trung",
    publishedAt: "2026-12-12",
    description: "Ghi nhớ mốc thời gian của các sự kiện tiêu biểu trong chương trình Lịch sử 12.",
    questions: [
      {
        text: "Tổ chức Liên hợp quốc chính thức được thành lập vào năm",
        options: ["1919", "1945", "1949", "1955"],
        answer: 1,
        explanation: "Hiến chương Liên hợp quốc có hiệu lực ngày 24/10/1945.",
      },
      {
        text: "Ngày 2/9/1945 gắn với sự kiện nào?",
        options: [
          "Chủ tịch Hồ Chí Minh đọc Tuyên ngôn Độc lập",
          "Kí Hiệp định Giơ-ne-vơ",
          "Kết thúc chiến dịch Điện Biên Phủ",
          "Việt Nam gia nhập Liên hợp quốc",
        ],
        answer: 0,
        explanation: "Tại Quảng trường Ba Đình, Chủ tịch Hồ Chí Minh đọc Tuyên ngôn Độc lập, khai sinh nước Việt Nam Dân chủ Cộng hoà.",
      },
      {
        text: "Chiến dịch Điện Biên Phủ kết thúc thắng lợi vào năm",
        options: ["1950", "1953", "1954", "1975"],
        answer: 2,
        explanation: "Chiến dịch kết thúc ngày 7/5/1954.",
      },
      {
        text: "Hiệp định Pa-ri về chấm dứt chiến tranh, lập lại hoà bình ở Việt Nam được kí năm",
        options: ["1968", "1972", "1973", "1975"],
        answer: 2,
        explanation: "Hiệp định được kí ngày 27/1/1973.",
      },
      {
        text: "Việt Nam trở thành thành viên của ASEAN vào năm",
        options: ["1986", "1995", "2000", "2007"],
        answer: 1,
        explanation: "Việt Nam gia nhập ASEAN ngày 28/7/1995.",
      },
    ],
  },
  {
    id: "toan-10-tap-hop",
    title: "Mệnh đề và tập hợp",
    subjectId: "toan",
    grade: 10,
    book: "Kết nối tri thức",
    chapter: "Chương I. Mệnh đề và tập hợp",
    kind: "Kiểm tra 15 phút",
    minutes: 15,
    teacherId: "nguyen-minh-anh",
    publishedAt: "2026-10-05",
    description: "Phép giao, hợp, hiệu của tập hợp và mệnh đề phủ định.",
    questions: [
      {
        text: "Cho A = {1; 2; 3} và B = {2; 3; 4}. Tập A ∩ B là",
        options: ["{1}", "{2; 3}", "{1; 2; 3; 4}", "{4}"],
        answer: 1,
        explanation: "A ∩ B gồm các phần tử thuộc cả A và B.",
      },
      {
        text: "Với A = {1; 2; 3} và B = {2; 3; 4}, tập A ∪ B là",
        options: ["{2; 3}", "{1; 4}", "{1; 2; 3; 4}", "{1; 2; 3}"],
        answer: 2,
        explanation: "A ∪ B gồm các phần tử thuộc A hoặc thuộc B.",
      },
      {
        text: "Với A = {1; 2; 3} và B = {2; 3; 4}, tập A \\ B là",
        options: ["{1}", "{4}", "{2; 3}", "∅"],
        answer: 0,
        explanation: "A \\ B gồm các phần tử thuộc A nhưng không thuộc B.",
      },
      {
        text: "Một tập hợp có 3 phần tử thì có bao nhiêu tập con?",
        options: ["3", "6", "8", "9"],
        answer: 2,
        explanation: "Tập có n phần tử có 2ⁿ tập con, với n = 3 là 8 tập con (kể cả ∅ và chính nó).",
      },
      {
        text: "Mệnh đề phủ định của \u201c∀x ∈ ℝ, x² ≥ 0\u201d là",
        options: ["∀x ∈ ℝ, x² < 0", "∃x ∈ ℝ, x² < 0", "∃x ∈ ℝ, x² ≥ 0", "∀x ∈ ℝ, x² ≤ 0"],
        answer: 1,
        explanation: "Phủ định của \u201cvới mọi x, P(x)\u201d là \u201ctồn tại x, không P(x)\u201d.",
      },
    ],
  },
  {
    id: "van-8-tac-gia",
    title: "Tác giả và tác phẩm văn học Việt Nam",
    subjectId: "ngu-van",
    grade: 8,
    book: "Kết nối tri thức",
    chapter: "Ôn tập học kì I",
    kind: "Ôn tập chương",
    minutes: 10,
    teacherId: "do-hai-yen",
    publishedAt: "2026-11-20",
    description: "Nối tác phẩm với tác giả, giúp ghi nhớ trước khi làm phần đọc hiểu.",
    questions: [
      {
        text: "Truyện Kiều là tác phẩm của",
        options: ["Nguyễn Trãi", "Nguyễn Du", "Hồ Xuân Hương", "Nguyễn Đình Chiểu"],
        answer: 1,
        explanation: "Truyện Kiều (Đoạn trường tân thanh) do Nguyễn Du sáng tác bằng chữ Nôm.",
      },
      {
        text: "Tiểu thuyết Tắt đèn là của nhà văn",
        options: ["Nam Cao", "Ngô Tất Tố", "Vũ Trọng Phụng", "Nguyễn Công Hoan"],
        answer: 1,
        explanation: "Tắt đèn của Ngô Tất Tố viết về cuộc sống của người nông dân trước Cách mạng tháng Tám.",
      },
      {
        text: "Truyện ngắn Lão Hạc là của nhà văn",
        options: ["Nam Cao", "Tô Hoài", "Kim Lân", "Nguyên Hồng"],
        answer: 0,
        explanation: "Lão Hạc là truyện ngắn tiêu biểu của Nam Cao.",
      },
      {
        text: "Bình Ngô đại cáo do ai viết?",
        options: ["Lý Thường Kiệt", "Trần Quốc Tuấn", "Nguyễn Trãi", "Lê Lợi"],
        answer: 2,
        explanation: "Nguyễn Trãi viết Bình Ngô đại cáo thay lời Lê Lợi năm 1428.",
      },
      {
        text: "Hồi kí Những ngày thơ ấu là của nhà văn",
        options: ["Nguyên Hồng", "Thạch Lam", "Nam Cao", "Tô Hoài"],
        answer: 0,
        explanation: "Những ngày thơ ấu là tập hồi kí của Nguyên Hồng, trong đó có đoạn trích Trong lòng mẹ.",
      },
    ],
  },
  {
    id: "tin-10-co-ban",
    title: "Dữ liệu, hệ nhị phân và lập trình Python cơ bản",
    subjectId: "tin-hoc",
    grade: 10,
    book: "Cánh diều",
    chapter: "Chủ đề F. Giải quyết vấn đề với sự trợ giúp của máy tính",
    kind: "Giữa học kì I",
    minutes: 10,
    teacherId: "hoang-gia-huy",
    publishedAt: "2026-11-12",
    description: "Đơn vị dữ liệu, đổi số nhị phân và đọc kết quả của câu lệnh Python đơn giản.",
    questions: [
      {
        text: "1 byte bằng bao nhiêu bit?",
        options: ["2", "4", "8", "16"],
        answer: 2,
        explanation: "1 byte = 8 bit.",
      },
      {
        text: "Số nhị phân 101 có giá trị thập phân là",
        options: ["3", "5", "6", "101"],
        answer: 1,
        explanation: "1·2² + 0·2¹ + 1·2⁰ = 4 + 0 + 1 = 5.",
      },
      {
        text: "Trong Python, kết quả của biểu thức 7 // 2 là",
        options: ["3", "3.5", "4", "1"],
        answer: 0,
        explanation: "// là phép chia lấy phần nguyên, 7 // 2 = 3.",
      },
      {
        text: "Câu lệnh print(len(\"hello\")) in ra",
        options: ["4", "5", "6", "hello"],
        answer: 1,
        explanation: "len trả về số kí tự của xâu, \"hello\" có 5 kí tự.",
      },
      {
        text: "Thiết bị nào sau đây là thiết bị vào?",
        options: ["Màn hình", "Máy in", "Bàn phím", "Loa"],
        answer: 2,
        explanation: "Bàn phím đưa dữ liệu vào máy tính. Màn hình, máy in, loa là thiết bị ra.",
      },
    ],
  },
];

export function subjectOf(id: string): Subject {
  return SUBJECTS.find((subject) => subject.id === id) ?? SUBJECTS[0];
}

export function teacherOf(id: string): Teacher | undefined {
  return TEACHERS.find((teacher) => teacher.id === id);
}

export function findSet(id: string | undefined): QuestionSet | undefined {
  return SETS.find((set) => set.id === id);
}

export function sortedByDate(sets: QuestionSet[] = SETS): QuestionSet[] {
  return [...sets].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export function formatDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${Number(day)}/${Number(month)}/${year}`;
}

export function countBy<T>(items: T[], key: (item: T) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
  return counts;
}

export function setProvince(set: QuestionSet): string {
  return teacherOf(set.teacherId)?.province ?? "";
}

export function setSchool(set: QuestionSet): string {
  return teacherOf(set.teacherId)?.school ?? "";
}
