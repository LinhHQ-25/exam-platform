"""Mở web cho các máy cùng mạng Wi-Fi: điện thoại của học sinh quét mã QR là vào được phòng kiểm tra nhanh.

    python -m app.wifi

Chỉ dùng trong lớp học hoặc ở nhà. Dữ liệu đi trong mạng nội bộ không mã hoá, và trình duyệt chỉ cho dùng camera
trên trang https, nên bài thi có giám sát camera vẫn cần đưa web lên máy chủ thật.
"""

import os
import socket
import sys

PORT = 8000


def local_address() -> str:
    """Địa chỉ của máy này trong mạng nội bộ. Không gửi gói tin nào đi, chỉ hỏi hệ điều hành sẽ dùng card mạng nào."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
        try:
            probe.connect(("192.0.2.1", 80))
            return probe.getsockname()[0]
        except OSError:
            return ""


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    address = local_address()
    if not address or address.startswith("127."):
        print("Máy này chưa nối mạng. Bật Wi-Fi hoặc phát điểm truy cập từ điện thoại rồi chạy lại.")
        return 1
    with socket.socket() as probe:
        probe.settimeout(1)
        if probe.connect_ex(("127.0.0.1", PORT)) == 0:
            print("Web đang chạy ở cửa sổ khác. Vào cửa sổ đó bấm Ctrl+C để dừng, rồi chạy lại tệp này.")
            return 1
    url = f"http://{address}:{PORT}"
    os.environ["PUBLIC_URL"] = url  # mã QR và đường dẫn mời dùng địa chỉ này
    print(f"\n  Bạn mở:        http://127.0.0.1:{PORT}")
    print(f"  Học sinh mở:   {url}/vao-thi")
    print("\n  Mọi máy phải cùng mạng Wi-Fi. Windows hỏi tường lửa thì chọn Allow cho mạng Private.")
    print("  Bấm Ctrl+C để dừng.\n")
    import uvicorn

    # Lắng nghe trên mọi card mạng là chủ ý: người dùng tự chạy lệnh này để mở cho cả lớp.
    uvicorn.run("app.main:app", host="0.0.0.0", port=PORT, server_header=False)  # nosec B104
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
