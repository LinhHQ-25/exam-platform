import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { ACTION_LABEL, adminApi, type LogRow } from "../admin";
import { ROLE_LABEL, type Role } from "../api";
import EmptyState from "../components/EmptyState";
import PageLoading from "../components/PageLoading";
import { dateTime } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";
import { Pager } from "./AdminUsers";

const PAGE = 50;
const DETAIL: Record<string, string> = { reason: "lý do", workplace: "nơi công tác", title: "tên", name: "tên", filename: "tệp", file: "tệp", count: "số lượng", rows: "số dòng", minutes: "số phút" };

/** Phần chi tiết đáng đọc của một dòng nhật ký; mã số nội bộ thì bỏ qua. */
function detailText(row: LogRow): string {
  const { detail } = row;
  if (row.action === "role_changed") return `${ROLE_LABEL[detail.old as Role] ?? detail.old} thành ${ROLE_LABEL[detail.new as Role] ?? detail.new}`;
  if (row.action === "email_changed") return `${detail.old} thành ${detail.new}`;
  return Object.entries(DETAIL)
    .filter(([key]) => detail[key] !== undefined && detail[key] !== null && detail[key] !== "")
    .map(([key, label]) => `${label}: ${String(detail[key])}`)
    .join(", ");
}

export default function AdminLogsPage() {
  useDocumentTitle("Nhật ký");
  const [params, setParams] = useSearchParams();
  const userId = Number(params.get("nguoi")) || undefined;
  const [action, setAction] = useState("");
  const [page, setPage] = useState(0);
  const { data, error, loading, reload } = useLoad(() => adminApi.logs({ user_id: userId, action, offset: page * PAGE, limit: PAGE }), [userId, action, page]);
  const name = userId ? data?.items.find((row) => row.actor_id === userId)?.actor ?? data?.items.find((row) => row.entity_id === userId && row.subject)?.subject : null;

  return (
    <div className="page page-wide">
      <header className="page-header">
        <h1 className="page-title">Nhật ký</h1>
        <p className="page-intro">Các thao tác quan trọng trong 24 tháng gần đây. Chỉ xem được, không sửa hay xoá được.</p>
      </header>
      <div className="roster-tools">
        <label className="filter filter-inline">
          <span>Thao tác</span>
          <select
            value={action}
            onChange={(event) => {
              setAction(event.target.value);
              setPage(0);
            }}
          >
            <option value="">Tất cả</option>
            {Object.entries(ACTION_LABEL)
              .sort((a, b) => a[1].localeCompare(b[1], "vi"))
              .map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
          </select>
        </label>
        {userId && (
          <p className="log-scope">
            Chỉ xem {name ?? `tài khoản số ${userId}`}.{" "}
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setParams({}, { replace: true });
                setPage(0);
              }}
            >
              Xem mọi người
            </button>
          </p>
        )}
      </div>
      {error ? (
        <div className="alert alert-danger" role="alert">
          {error.message}{" "}
          <button type="button" className="text-button" onClick={() => void reload()}>
            Thử lại
          </button>
        </div>
      ) : !data ? (
        <PageLoading inline />
      ) : data.items.length === 0 ? (
        <EmptyState title="Chưa có dòng nào">Thử bỏ bớt điều kiện lọc.</EmptyState>
      ) : (
        <>
          <table className="table monitor-table log-table" aria-busy={loading}>
            <thead>
              <tr>
                <th scope="col">Lúc</th>
                <th scope="col">Người làm</th>
                <th scope="col">Thao tác</th>
                <th scope="col">Địa chỉ IP</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((row) => {
                const detail = detailText(row);
                return (
                  <tr key={row.id}>
                    <td data-label="Lúc">{dateTime(row.at)}</td>
                    <td data-label="Người làm">{row.actor_id ? <Link to={`/quan-tri/nhat-ky?nguoi=${row.actor_id}`} onClick={() => setPage(0)}>{row.actor}</Link> : <span className="muted">Hệ thống</span>}</td>
                    <td data-label="Thao tác">
                      <span>
                        <b>{ACTION_LABEL[row.action] ?? row.action}</b>
                        {row.subject && row.entity_id !== row.actor_id && `: ${row.subject}`}
                        {detail && <small>{detail}</small>}
                      </span>
                    </td>
                    <td data-label="Địa chỉ IP">{row.ip || <span className="muted">Không có</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Pager page={page} size={PAGE} total={data.total} onChange={setPage} />
        </>
      )}
    </div>
  );
}
