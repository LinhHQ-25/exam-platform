import { Copy, Maximize, Plus, Users } from "lucide-react";
import { useRef, useState } from "react";

import { errorText } from "../../api";
import { joinLink, quickApi, type QuickEntry, type QuickTest } from "../../quick";
import { clockText, useTimeLeft } from "../../useClock";
import Button from "../Button";
import Confirm from "../Confirm";
import CopyButton from "../CopyButton";
import EntryTable from "./EntryTable";
import QrCode from "./QrCode";
import { useShareOrigin } from "../../share";

/** Bảng mã phòng để chiếu lên màn hình hoặc chia sẻ khi dạy trực tuyến. */
function Board({ test, entries }: { test: QuickTest; entries: QuickEntry[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const origin = useShareOrigin();
  const link = joinLink(test.code, origin);
  const starting = useTimeLeft(test.state === "running" && test.mode === "together" ? test.started_at : null, test.server_time);
  const left = useTimeLeft(test.state === "running" ? test.ends_at : null, test.server_time);
  const counting = starting !== null && starting > 0;
  const submitted = entries.filter((entry) => entry.status === "submitted").length;

  return (
    <div ref={ref} className="room-board panel-board">
      <div className="room-code">
        <p>
          Mở <b>{new URL(origin).host}/vao-thi</b> rồi nhập mã
        </p>
        <p className="room-digits" aria-label={`Mã phòng ${test.code.split("").join(" ")}`}>
          {test.code.split("").map((letter, index) => (
            <span key={index} aria-hidden="true">
              {letter}
            </span>
          ))}
        </p>
        <div className="room-tools">
          <CopyButton text={link} label="Sao chép đường dẫn" className="btn btn-small board-secondary" />
          {document.fullscreenEnabled && (
            <button
              type="button"
              className="btn btn-small board-secondary room-full"
              onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : ref.current?.requestFullscreen())?.catch(() => undefined)}
            >
              <Maximize className="ic" aria-hidden="true" /> Chiếu toàn màn hình
            </button>
          )}
        </div>
      </div>
      <div className="room-status">
        {counting ? (
          <p className="room-big" role="status">
            {Math.ceil(starting / 1000)}
          </p>
        ) : left !== null ? (
          <p className="room-big" role="timer">
            {clockText(left)}
          </p>
        ) : (
          <p className="room-big">{entries.length}</p>
        )}
        <p>
          {counting ? "Chuẩn bị bắt đầu" : test.state === "open" ? "người trong phòng" : left !== null ? `${submitted}/${entries.length} đã nộp` : `người đã vào, ${submitted} đã nộp`}
        </p>
        <ul className="room-names" aria-label="Người trong phòng">
          {entries.map((entry) => (
            <li key={entry.id} className={entry.status === "submitted" ? "is-done" : undefined}>
              {entry.name}
            </li>
          ))}
        </ul>
      </div>
      <QrCode text={link} label={`Mã QR vào phòng ${test.code}`} />
      {/^(127\.|localhost)/.test(new URL(origin).hostname) && (
        <p className="room-local">Web đang chạy riêng trên máy này nên điện thoại chưa quét được mã. Chạy tệp mo-wifi.bat để các máy cùng Wi-Fi vào được.</p>
      )}
    </div>
  );
}

export default function Room({
  test,
  entries,
  onChange,
  onEntries,
}: {
  test: QuickTest;
  entries: QuickEntry[];
  onChange: (test: QuickTest) => void;
  onEntries: () => void;
}) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [ending, setEnding] = useState(false);
  const working = entries.filter((entry) => entry.status !== "submitted").length;

  async function run(name: string, action: () => Promise<QuickTest>) {
    setBusy(name);
    setError("");
    try {
      onChange(await action());
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy("");
    }
  }

  return (
    <>
      <Board test={test} entries={entries} />
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      <div className="room-actions">
        {test.state === "open" ? (
          <>
            <Button type="button" className="btn-large" loading={busy === "start"} disabled={entries.length === 0} onClick={() => void run("start", () => quickApi.start(test.id))}>
              {entries.length ? `Bắt đầu cho ${entries.length} người` : "Bắt đầu"}
            </Button>
            <Button type="button" variant="secondary" loading={busy === "back"} onClick={() => void run("back", () => quickApi.back(test.id))}>
              Quay lại sửa đề
            </Button>
            <p>{entries.length === 0 ? "Gửi mã hoặc đường dẫn cho học sinh. Có người vào phòng là bắt đầu được." : `Bấm là cả nhóm cùng làm trong ${test.duration_minutes} phút. Người vào sau vẫn làm được phần thời gian còn lại.`}</p>
          </>
        ) : (
          <>
            {test.mode === "together" && (
              <Button type="button" variant="secondary" loading={busy === "extend"} onClick={() => void run("extend", () => quickApi.extend(test.id, 5))}>
                <Plus className="ic" aria-hidden="true" /> Thêm 5 phút
              </Button>
            )}
            <Button type="button" variant="secondary" onClick={() => setEnding(true)}>
              Kết thúc bài
            </Button>
            <p>
              {test.mode === "together"
                ? "Hết giờ thì máy tự thu bài."
                : test.ends_at
                  ? `Mỗi người có ${test.duration_minutes} phút kể từ lúc vào.`
                  : `Mỗi người có ${test.duration_minutes} phút kể từ lúc vào. Phòng mở tới khi bạn kết thúc.`}
            </p>
          </>
        )}
      </div>
      <section aria-labelledby="trong-phong">
        <h2 id="trong-phong" className="section-title">
          <Users className="ic" aria-hidden="true" /> Trong phòng <span className="chip-count">{entries.length}</span>
        </h2>
        {entries.length + test.roster.length > 0 ? (
          <EntryTable test={test} entries={entries} onChange={onEntries} />
        ) : (
          <p className="room-empty">
            <Copy className="ic" aria-hidden="true" /> Chưa có ai. Học sinh vào bằng tên, không cần tạo tài khoản.
          </p>
        )}
      </section>
      <Confirm
        open={ending}
        title="Kết thúc bài kiểm tra?"
        action="Kết thúc và thu bài"
        busyLabel="Đang thu bài"
        onConfirm={async () => {
          onChange(await quickApi.end(test.id));
          setEnding(false);
        }}
        onClose={() => setEnding(false)}
      >
        <p>{working > 0 ? `Còn ${working} người chưa nộp. Phần đã làm của họ được thu và chấm ngay.` : "Mọi người đã nộp bài."} Sau đó không ai vào làm thêm được.</p>
      </Confirm>
    </>
  );
}
