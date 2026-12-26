import { useEffect, useState } from "react";

import { errorText } from "../api";

const PAUSE = 45;

/** Nút gửi lại mã, chờ một lúc giữa hai lần để thư kịp tới và không ai bấm dồn dập. */
export default function ResendCode({ send }: { send: () => Promise<unknown> }) {
  const [left, setLeft] = useState(PAUSE);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (left <= 0) return;
    const timer = window.setTimeout(() => setLeft(left - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [left]);

  async function again() {
    setLeft(PAUSE);
    setNote("");
    try {
      await send();
      setNote("Đã gửi mã mới. Mã trong thư cũ không dùng được nữa.");
    } catch (caught) {
      setNote(errorText(caught, "Chưa gửi được. Thử lại sau ít phút."));
    }
  }

  return (
    <div className="resend">
      <p>
        Không thấy thư? Xem cả mục thư rác.{" "}
        {left > 0 ? (
          <span>Gửi lại sau {left} giây</span>
        ) : (
          <button type="button" className="text-button" onClick={() => void again()}>
            Gửi lại mã
          </button>
        )}
      </p>
      {note && <p role="status">{note}</p>}
    </div>
  );
}
