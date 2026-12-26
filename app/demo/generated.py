"""Câu hỏi tính toán: số liệu ngẫu nhiên, đáp án do chương trình tính, phương án nhiễu là các lỗi sinh viên hay mắc."""

import ipaddress
import math
import sqlite3
from random import Random


def pack(rng: Random, chapter: int, difficulty: int, content: str, answer, mistakes: list, why: str, spread=None):
    """Ghép đáp án đúng với ba phương án nhiễu khác nhau. Thiếu thì lấy số lân cận."""
    options = [str(answer)]
    for mistake in mistakes:
        if str(mistake) not in options:
            options.append(str(mistake))
    step = 0
    while len(options) < 4:
        step += 1
        near = spread(step) if spread else answer + rng.choice([-1, 1]) * step * max(1, abs(int(answer)) // 10)
        if str(near) not in options and not (isinstance(near, (int, float)) and near < 0 <= answer):
            options.append(str(near))
    return (chapter, difficulty, content, options[:4], why)


def vn(value: float, digits: int = 2) -> str:
    return f"{value:.{digits}f}".rstrip("0").rstrip(".").replace(".", ",").replace("-", "−")


# ---------- Mạng máy tính ----------


def subnet_hosts(rng):
    prefix = rng.choice([25, 26, 27, 28, 29, 22, 23])
    hosts = 2 ** (32 - prefix) - 2
    return pack(rng, 3, 2, f"Mạng con có tiền tố /{prefix} có bao nhiêu địa chỉ gán được cho máy?", hosts,
                [hosts + 2, hosts + 1, 2 ** (32 - prefix - 1) - 2], f"2^(32 − {prefix}) − 2 = {hosts}, trừ địa chỉ mạng và địa chỉ quảng bá.")


def subnet_network(rng):
    prefix = rng.choice([26, 27, 28])
    address = ipaddress.ip_address(f"192.168.{rng.randint(1, 60)}.{rng.randint(5, 250)}")
    network = ipaddress.ip_network(f"{address}/{prefix}", strict=False)
    base = str(address).rsplit(".", 1)[0]
    size = network.num_addresses
    wrong = [f"{base}.0", str(network.broadcast_address), str(network.network_address + size), str(network.network_address - size)]
    wrong = [w for w in wrong if w.startswith(base + ".") and w != str(network.network_address)]
    return pack(rng, 3, 3, f"Máy có địa chỉ {address}/{prefix}. Địa chỉ mạng của máy này là gì?", network.network_address, wrong,
                f"Mỗi mạng con /{prefix} gồm {size} địa chỉ, máy này thuộc khối bắt đầu từ {network.network_address}.",
                spread=lambda i: f"{base}.{(int(str(network.network_address).rsplit('.', 1)[1]) + i * 8) % 256}")


def transmission_delay(rng):
    size, rate = rng.choice([1000, 1250, 1500, 500]), rng.choice([1, 2, 5, 10])
    ms = size * 8 / (rate * 1000)
    return pack(rng, 0, 2, f"Gói tin {size} byte gửi qua đường truyền {rate} Mbps. Độ trễ truyền (transmission delay) là bao nhiêu?",
                f"{vn(ms, 3)} ms", [f"{vn(ms / 8, 3)} ms", f"{vn(ms * 10, 3)} ms", f"{vn(ms / 10, 3)} ms"],
                f"{size} × 8 / ({rate} × 10⁶) giây = {vn(ms, 3)} ms. Quên đổi byte sang bit sẽ sai 8 lần.")


# ---------- Cấu trúc dữ liệu ----------


def insert_tree(keys):
    root = None
    for key in keys:
        node = [key, None, None]
        if root is None:
            root = node
            continue
        current = root
        while True:
            side = 1 if key < current[0] else 2
            if current[side] is None:
                current[side] = node
                break
            current = current[side]
    return root


def walk(node, order):
    if node is None:
        return []
    left, right = walk(node[1], order), walk(node[2], order)
    return {"pre": [node[0]] + left + right, "in": left + [node[0]] + right, "post": left + right + [node[0]]}[order]


def tree_height(node):
    return -1 if node is None else 1 + max(tree_height(node[1]), tree_height(node[2]))


def bst_preorder(rng):
    while True:
        keys = rng.sample(range(5, 90), 6)
        tree = insert_tree(keys)
        orders = {kind: ", ".join(map(str, walk(tree, kind))) for kind in ("pre", "in", "post")}
        given = ", ".join(map(str, keys))
        if len({*orders.values(), given}) == 4:
            break
    return pack(rng, 3, 3, f"Chèn lần lượt {given} vào cây nhị phân tìm kiếm rỗng. Duyệt tiền thứ tự (gốc, trái, phải) cho kết quả nào?",
                orders["pre"], [orders["in"], orders["post"], given], "Thăm gốc trước, rồi cây con trái, rồi cây con phải.")


def bst_height(rng):
    keys = rng.sample(range(5, 90), 7)
    height = tree_height(insert_tree(keys))
    return pack(rng, 3, 2, f"Chèn lần lượt {', '.join(map(str, keys))} vào cây nhị phân tìm kiếm rỗng. Chiều cao của cây là bao nhiêu (gốc ở mức 0)?",
                height, [height + 1, height - 1, 6], "Chiều cao là số cạnh trên đường đi dài nhất từ gốc tới lá.")


def stack_pop(rng):
    values = rng.sample(range(1, 30), 5)
    steps, stack, last = [], [], None
    pending = list(values)
    for kind in rng.choice(["PPOPPO", "PPPOPO", "PPOPOP"]):
        if kind == "P":
            stack.append(pending.pop(0))
            steps.append(f"push({stack[-1]})")
        else:
            last = stack.pop()
            steps.append("pop()")
    final = stack[-1]
    return pack(rng, 1, 2, f"Ngăn xếp rỗng thực hiện: {', '.join(steps)}. Phần tử ở đỉnh ngăn xếp lúc này là gì?", final,
                [v for v in (values[0], last, values[1], values[2]) if v != final], "pop() lấy phần tử được đẩy vào gần nhất.")


def binary_search_steps(rng):
    size = rng.choice([100, 500, 1000, 2000, 5000])
    steps = math.floor(math.log2(size)) + 1
    return pack(rng, 2, 2, f"Tìm kiếm nhị phân trên mảng {size} phần tử đã sắp xếp cần tối đa bao nhiêu lần so sánh với phần tử giữa?", steps,
                [size // 2, steps + 3, size], f"⌊log₂ {size}⌋ + 1 = {steps}.")


def hash_probe(rng):
    size = 11
    while True:
        keys = rng.sample(range(10, 99), 4)
        table, place = {}, 0
        for key in keys:
            place = key % size
            while place in table:
                place = (place + 1) % size
            table[place] = key
        if place != keys[-1] % size:
            break
    return pack(rng, 2, 3, f"Bảng băm {size} ô, h(k) = k mod {size}, dò tuyến tính. Chèn lần lượt {', '.join(map(str, keys))}. Khoá {keys[-1]} nằm ở ô nào?",
                place, [keys[-1] % size, (place + 1) % size, (place + 2) % size], f"{keys[-1]} mod {size} = {keys[-1] % size} đã có khoá khác nên dò sang ô kế tiếp còn trống.")


# ---------- Hệ điều hành ----------


def average_wait(rng):
    bursts = rng.sample(range(2, 15), 3)
    fcfs = (bursts[0] + bursts[0] + bursts[1]) / 3
    a, b, _ = sorted(bursts)
    sjf = (a + a + b) / 3
    use_sjf = rng.random() < 0.5
    answer, other = (sjf, fcfs) if use_sjf else (fcfs, sjf)
    name = "SJF không ưu tiên" if use_sjf else "FCFS theo thứ tự P1, P2, P3"
    turnaround = answer + sum(bursts) / 3
    return pack(rng, 1, 3, f"Ba tiến trình P1, P2, P3 đến cùng lúc, thời gian chạy lần lượt {bursts[0]}, {bursts[1]}, {bursts[2]} ms. Thời gian chờ trung bình với {name} là bao nhiêu?",
                f"{vn(answer)} ms", [f"{vn(other)} ms", f"{vn(turnaround)} ms", f"{vn(sum(bursts) / 3)} ms"],
                "Thời gian chờ của mỗi tiến trình bằng tổng thời gian chạy của các tiến trình trước nó.", spread=lambda i: f"{vn(answer + i)} ms")


def page_faults(pages, frames, lru):
    memory, faults = [], 0
    for page in pages:
        if page in memory:
            if lru:
                memory.remove(page)
                memory.append(page)
            continue
        faults += 1
        if len(memory) == frames:
            memory.pop(0)
        memory.append(page)
    return faults


def page_replacement(rng):
    while True:
        pages = [rng.randint(1, 5) for _ in range(10)]
        fifo, lru = page_faults(pages, 3, False), page_faults(pages, 3, True)
        if fifo != lru:
            break
    use_lru = rng.random() < 0.5
    answer, other = (lru, fifo) if use_lru else (fifo, lru)
    return pack(rng, 3, 3, f"Chuỗi truy cập trang {', '.join(map(str, pages))} với 3 khung trang ban đầu rỗng. Giải thuật {'LRU' if use_lru else 'FIFO'} gây bao nhiêu lỗi trang?",
                answer, [other, len(set(pages)), 10], "Đếm cả các lần nạp trang đầu tiên vào khung rỗng.")


def physical_address(rng):
    size = rng.choice([1024, 2048, 4096])
    page, frame, offset = rng.randint(0, 3), rng.randint(5, 12), rng.randint(20, 900)
    logical, physical = page * size + offset, frame * size + offset
    return pack(rng, 3, 2, f"Trang có kích thước {size} byte, trang {page} nằm ở khung {frame}. Địa chỉ logic {logical} ứng với địa chỉ vật lý nào?",
                physical, [logical + frame, frame * size, (frame + page) * size + offset], f"Độ dời = {logical} mod {size} = {offset}; {frame} × {size} + {offset} = {physical}.")


# ---------- Toán rời rạc ----------


def combinations(rng):
    n, k = rng.randint(6, 12), rng.randint(2, 4)
    answer = math.comb(n, k)
    return pack(rng, 2, 2, f"Có bao nhiêu cách chọn {k} sinh viên từ nhóm {n} sinh viên để lập một đội?", answer,
                [math.perm(n, k), n * k, n**k], f"Không kể thứ tự nên dùng tổ hợp C({n}, {k}) = {answer}.")


def inclusion_exclusion(rng):
    a, b, both = rng.randint(20, 35), rng.randint(18, 30), rng.randint(5, 12)
    total = a + b - both + rng.randint(3, 9)
    answer = total - (a + b - both)
    return pack(rng, 2, 3, f"Lớp có {total} sinh viên, {a} người biết Java, {b} người biết Python, {both} người biết cả hai. Bao nhiêu người không biết ngôn ngữ nào?",
                answer, [abs(total - a - b), both, a + b - both], f"Biết ít nhất một: {a} + {b} − {both} = {a + b - both}; còn lại {answer}.")


def power_mod(rng):
    base, exponent, modulus = rng.randint(2, 7), rng.randint(10, 40), rng.choice([7, 11, 13])
    answer = pow(base, exponent, modulus)
    return pack(rng, 3, 3, f"Số dư của {base}^{exponent} khi chia cho {modulus} là bao nhiêu?", answer,
                [base * exponent % modulus, (base + exponent) % modulus, (answer + 1) % modulus], f"Rút gọn số mũ rồi tính: {base}^{exponent} ≡ {answer} (mod {modulus}).",
                spread=lambda i: (answer + i + 1) % modulus)


def gcd_question(rng):
    g = rng.randint(3, 15)
    while True:
        a, b = g * rng.randint(5, 20), g * rng.randint(5, 20)
        if a != b and math.gcd(a, b) == g:
            break
    return pack(rng, 3, 1, f"Ước chung lớn nhất của {a} và {b} là bao nhiêu?", g, [math.lcm(a, b), g * 2, 1], "Dùng thuật toán Euclid: gcd(a, b) = gcd(b, a mod b).")


def edges_from_degrees(rng):
    while True:
        degrees = sorted((rng.randint(1, 4) for _ in range(6)), reverse=True)
        if sum(degrees) % 2 == 0:
            break
    answer = sum(degrees) // 2
    return pack(rng, 4, 1, f"Đồ thị vô hướng có 6 đỉnh với bậc {', '.join(map(str, degrees))}. Đồ thị có bao nhiêu cạnh?", answer, [sum(degrees), 6, 5],
                f"Tổng bậc bằng hai lần số cạnh: {sum(degrees)} / 2 = {answer}.")


# ---------- Học máy ----------


def precision_recall(rng):
    tp, fp, fn, tn = rng.randint(20, 60), rng.randint(5, 30), rng.randint(5, 30), rng.randint(50, 120)
    while fp == fn:
        fn = rng.randint(5, 30)
    p, r = tp / (tp + fp), tp / (tp + fn)
    f1, accuracy = 2 * p * r / (p + r), (tp + tn) / (tp + fp + fn + tn)
    name, answer, others = rng.choice([("Precision", p, [r, accuracy, f1]), ("Recall", r, [p, accuracy, f1]), ("F1", f1, [p, r, accuracy])])
    level = 3 if name == "F1" else 2
    return pack(rng, 3, level, f"Ma trận nhầm lẫn có TP = {tp}, FP = {fp}, FN = {fn}, TN = {tn}. {name} bằng bao nhiêu (làm tròn hai chữ số)?",
                vn(answer), [vn(x) for x in others], "Precision = TP/(TP+FP); Recall = TP/(TP+FN); F1 = 2PR/(P+R).", spread=lambda i: vn(answer - 0.05 * i))


def gini(rng):
    a, b = rng.randint(2, 9), rng.randint(2, 9)
    share = a / (a + b)
    answer = 1 - share**2 - (1 - share) ** 2
    entropy = -(share * math.log2(share) + (1 - share) * math.log2(1 - share))
    return pack(rng, 2, 3, f"Một nút của cây quyết định có {a} mẫu lớp dương và {b} mẫu lớp âm. Chỉ số Gini là bao nhiêu (làm tròn hai chữ số)?",
                vn(answer), [vn(entropy), vn(1 - answer), vn(share)], f"1 − ({a}/{a + b})² − ({b}/{a + b})² = {vn(answer)}.", spread=lambda i: vn(answer + 0.07 * i))


def gradient_step(rng):
    w, rate, gradient = rng.randint(2, 9), rng.choice([0.1, 0.01, 0.5]), rng.choice([-4, -2, 2, 3, 6])
    answer = w - rate * gradient
    return pack(rng, 1, 2, f"Trọng số w = {w}, tốc độ học {vn(rate)}, gradient của hàm mất mát theo w là {gradient}. Sau một bước hạ gradient, w bằng bao nhiêu?".replace("-", "−"),
                vn(answer), [vn(w + rate * gradient), vn(w - gradient), vn(w * (1 - rate))], "w mới = w − tốc độ học × gradient.", spread=lambda i: vn(answer + i * 0.3))


# ---------- Công nghệ phần mềm ----------


def pert(rng):
    o, m = rng.randint(2, 6), rng.randint(7, 10)
    p = m + rng.randint(3, 12)
    answer = (o + 4 * m + p) / 6
    return pack(rng, 4, 2, f"Một công việc có ước lượng lạc quan {o} ngày, khả dĩ {m} ngày, bi quan {p} ngày. Thời gian kỳ vọng theo PERT là bao nhiêu?",
                f"{vn(answer)} ngày", [f"{vn((o + m + p) / 3)} ngày", f"{vn((o + p) / 2)} ngày", f"{m} ngày"], f"({o} + 4 × {m} + {p}) / 6 = {vn(answer)}.", spread=lambda i: f"{vn(answer + i)} ngày")


def cyclomatic(rng):
    nodes = rng.randint(6, 12)
    edges = nodes + rng.randint(1, 5)
    answer = edges - nodes + 2
    return pack(rng, 3, 3, f"Đồ thị luồng điều khiển của một hàm có {nodes} đỉnh và {edges} cạnh, liên thông. Độ phức tạp cyclomatic là bao nhiêu?", answer,
                [edges - nodes, edges - nodes + 1, nodes], f"V(G) = E − N + 2 = {edges} − {nodes} + 2 = {answer}.")


# ---------- Lập trình hướng đối tượng ----------


def java_loop(rng):
    end, step = rng.randint(6, 12), rng.choice([2, 3])
    total = sum(range(0, end, step))
    return pack(rng, 0, 1, f"Đoạn mã Java sau in ra giá trị nào?\nint s = 0;\nfor (int i = 0; i < {end}; i += {step}) s += i;\nSystem.out.println(s);", total,
                [sum(range(0, end + step, step)), sum(range(0, end)), len(range(0, end, step))], f"i lần lượt là {', '.join(map(str, range(0, end, step)))}; tổng bằng {total}.")


def java_division(rng):
    a, b = rng.randint(11, 39), rng.randint(3, 8)
    while a % b == 0:
        a += 1
    answer = f"{a // b} {a % b}"
    return pack(rng, 0, 1, f"Trong Java, System.out.println({a} / {b} + \" \" + {a} % {b}); in ra gì?", answer,
                [f"{vn(a / b).replace(',', '.')} {a % b}", f"{a % b} {a // b}", f"{a // b} 0"], "Phép chia hai số nguyên trong Java lấy phần nguyên.", spread=lambda i: f"{a // b + i} {a % b}")


def java_static(rng):
    count = rng.randint(3, 6)
    return pack(rng, 0, 2, f"Lớp Counter có thuộc tính static int n = 0; và hàm khởi tạo tăng n lên 1. Sau khi tạo {count} đối tượng, Counter.n bằng bao nhiêu?", count,
                [1, 0, count + 1], "Thuộc tính static dùng chung cho mọi đối tượng nên được tăng ở mỗi lần khởi tạo.")


# ---------- Cơ sở dữ liệu ----------


def sql_result(rng):
    names = rng.sample(["An", "Bình", "Chi", "Dũng", "Hà", "Khoa", "Lan", "Minh"], 6)
    rows = [(name, rng.choice(["K1", "K2"]), rng.choice([4, 5, 6, 7, 8, 9])) for name in names]
    rows[rng.randrange(6)] = (names[0] if names[0] not in [r[0] for r in rows[1:]] else rows[0][0], "K1", None)
    rows = list({row[0]: row for row in rows}.values())
    queries = [
        ("SELECT COUNT(Diem) FROM KETQUA", "COUNT(cột) bỏ qua NULL."),
        ("SELECT COUNT(*) FROM KETQUA WHERE Diem >= 6", "So sánh với NULL cho UNKNOWN nên dòng đó bị loại."),
        ("SELECT COUNT(*) FROM KETQUA WHERE Lop = 'K1'", "COUNT(*) đếm cả dòng có Diem là NULL."),
        ("SELECT MAX(Diem) - MIN(Diem) FROM KETQUA", "MAX và MIN bỏ qua NULL."),
    ]
    query, why = rng.choice(queries)
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE KETQUA (Ten TEXT, Lop TEXT, Diem INTEGER)")
    db.executemany("INSERT INTO KETQUA VALUES (?, ?, ?)", rows)
    answer = db.execute(query).fetchone()[0]
    db.close()
    shown = "; ".join(f"({name}, {group}, {'NULL' if score is None else score})" for name, group, score in rows)
    return pack(rng, 2, 3, f"Bảng KETQUA(Ten, Lop, Diem) có các dòng: {shown}. Câu {query}; trả về giá trị nào?", answer, [len(rows), answer + 1, max(answer - 1, 0)], why)


def closure_of(start, rules):
    result = set(start)
    changed = True
    while changed:
        changed = False
        for left, right in rules:
            if set(left) <= result and not set(right) <= result:
                result |= set(right)
                changed = True
    return "".join(sorted(result))


def attribute_closure(rng):
    while True:
        rules = [(rng.choice("AB"), "C"), ("C", rng.choice("DE")), (rng.choice(["AB", "CD", "BD"]), "E"), ("E", "F")]
        start = rng.choice(["A", "B", "AB"])
        answer = closure_of(start, rules)
        if 3 <= len(answer) <= 6:
            break
    shown = ", ".join(f"{left} → {right}" for left, right in rules)
    direct = "".join(sorted(set(start) | {r for left, r in rules if set(left) <= set(start)}))
    return pack(rng, 3, 3, f"R(A, B, C, D, E, F) có tập phụ thuộc hàm {{{shown}}}. Bao đóng của {start} là gì?", answer, [direct, "ABCDEF", start],
                "Thêm dần vế phải của các phụ thuộc hàm có vế trái đã nằm trong bao đóng.", spread=lambda i: "".join(sorted(set(answer) ^ {"ABCDEF"[-i % 6]})) or "A")


GENERATORS = {
    "CSDL301": [sql_result, attribute_closure],
    "MMT302": [subnet_hosts, subnet_network, transmission_delay],
    "CTDL201": [bst_preorder, bst_height, stack_pop, binary_search_steps, hash_probe],
    "HDH303": [average_wait, page_replacement, physical_address],
    "LTHDT202": [java_loop, java_division, java_static],
    "TRR101": [combinations, inclusion_exclusion, power_mod, gcd_question, edges_from_degrees],
    "HM401": [precision_recall, gini, gradient_step],
    "CNPM304": [pert, cyclomatic],
}


def generate(code: str, rng: Random, per_kind: int) -> list[tuple]:
    questions: dict[str, tuple] = {}
    for maker in GENERATORS[code]:
        made = tries = 0
        while made < per_kind and tries < per_kind * 20:
            tries += 1
            question = maker(rng)
            if question[2] not in questions:
                questions[question[2]] = question
                made += 1
    return list(questions.values())
