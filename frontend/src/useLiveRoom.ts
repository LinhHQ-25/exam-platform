import { useEffect, useRef, useState } from "react";

export type LiveStatus = "connecting" | "live" | "offline";

export interface LiveMessage {
  type: string;
  student_id?: number;
  student_name?: string;
  kind?: string;
  label?: string;
  at?: string;
}

// Kết nối WebSocket theo dõi một bài giao ("assignments/5") hoặc một phòng kiểm tra nhanh ("quick-tests/5"), tự kết nối lại khi rớt mạng.
export function useLiveRoom(room: string, onMessage: (message: LiveMessage) => void): LiveStatus {
  const [status, setStatus] = useState<LiveStatus>("connecting");
  const handler = useRef(onMessage);
  handler.current = onMessage;

  useEffect(() => {
    let socket: WebSocket | null = null;
    let retry = 0;
    let stopped = false;
    let reconnectTimer = 0;
    let pingTimer = 0;

    function connect() {
      if (stopped) return;
      setStatus("connecting");
      const scheme = window.location.protocol === "https:" ? "wss" : "ws";
      socket = new WebSocket(`${scheme}://${window.location.host}/api/ws/${room}`);
      socket.onopen = () => {
        retry = 0;
        setStatus("live");
        pingTimer = window.setInterval(() => socket?.readyState === WebSocket.OPEN && socket.send("ping"), 25000);
      };
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data) as LiveMessage;
          if (message.type !== "pong" && message.type !== "hello") handler.current(message);
        } catch {
          // Bỏ qua tin nhắn không đúng định dạng.
        }
      };
      socket.onclose = () => {
        window.clearInterval(pingTimer);
        if (stopped) return;
        setStatus("offline");
        retry += 1;
        reconnectTimer = window.setTimeout(connect, Math.min(15000, 1000 * 2 ** retry));
      };
    }

    connect();
    return () => {
      stopped = true;
      window.clearTimeout(reconnectTimer);
      window.clearInterval(pingTimer);
      socket?.close();
    };
  }, [room]);

  return status;
}
