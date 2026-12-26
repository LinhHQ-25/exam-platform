import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

import { adminApi, type AdminUser } from "../admin";
import { closedAccount, errorText, ROLE_LABEL, shownEmail, type Role } from "../api";
import Avatar from "../components/Avatar";
import Button from "../components/Button";
import Confirm from "../components/Confirm";
import CopyButton from "../components/CopyButton";
import EmptyState from "../components/EmptyState";
import Modal from "../components/Modal";
import PageLoading from "../components/PageLoading";
import { dateTime, relative } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";

const PAGE = 30;
const FILTERS: { id: string; label: string; role?: Role; locked?: boolean }[] = [
  { id: "all", label: "Tất cả" },
  { id: "student", label: "Sinh viên", role: "student" },
  { id: "teacher", label: "Giảng viên", role: "teacher" },
  { id: "tutor", label: "Gia sư", role: "tutor" },
  { id: "locked", label: "Đang khoá", locked: true },
];
const ROLES: Exclude<Role, "admin">[] = ["student", "teacher", "tutor"];

function Status() {
  const { data } = useLoad(() => adminApi.status());
  if (!data) return null;
  const size = (bytes: number) => `${(bytes / 1024 / 1024).toLocaleString("vi-VN", { maximumFractionDigits: 0 })} MB`;
  return (
    <>
      <dl className="stat-tiles stat-tiles-plain">
        <div>
          <dt>Đang hoạt động</dt>
          <dd>
            {data.online}
            <small> phiên</small>
          </dd>
        </div>
        <div>
          <dt>Đang làm bài</dt>
          <dd>{data.working}</dd>
        </div>
        <div>
          <dt>Tài khoản</dt>
          <dd>{(data.students + data.teachers + data.tutors).toLocaleString("vi-VN")}</dd>
        </div>
        <div className={data.open_requests ? "is-attention" : ""}>
          <dt>Chờ duyệt giảng viên</dt>
          <dd>{data.open_requests}</dd>
          {data.open_requests > 0 && (
            <Link className="stat-link" to="/duyet-giang-vien">
              Xem yêu cầu
            </Link>
          )}
        </div>
      </dl>
      <ul className="system-line">
        <li className={data.mail ? "is-on" : undefined}>{data.mail ? "Gửi thư đang bật" : "Chưa bật gửi thư"}</li>
        <li className={data.ai ? "is-on" : undefined}>{data.ai ? `AI đang bật${data.waiting_ai ? `, ${data.waiting_ai} câu chờ chấm` : ""}` : "Chưa bật AI"}</li>
        {data.database_bytes !== null && <li>Dữ liệu {size(data.database_bytes)}</li>}
      </ul>
    </>
  );
}

type Task = "lock" | "unlock" | "link" | "role" | "email" | "factor";

function UserDialog({ user, onClose, onChanged }: { user: AdminUser; onClose: () => void; onChanged: (user: AdminUser) => void }) {
  const [task, setTask] = useState<Task | null>(null);
  const [reason, setReason] = useState("");
  const [role, setRole] = useState<Exclude<Role, "admin">>(ROLES.find((item) => item !== user.role)!);
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const closed = closedAccount(user.email);

  async function lock(event: FormEvent) {
    event.preventDefault();
    if (reason.trim().length < 5) return setError("Ghi lý do khoá, để sau này còn đối chiếu.");
    try {
      onChanged(await adminApi.lock(user.id, reason.trim()));
      setTask(null);
    } catch (caught) {
      setError(errorText(caught));
    }
  }

  const done = (next: AdminUser) => {
    onChanged(next);
    setTask(null);
  };

  return (
    <>
      <dl className="request-facts admin-facts">
        <div>
          <dt>Email</dt>
          <dd>
            {shownEmail(user.email)}
            {!closed && (user.waiting_code ? ", chưa nhập mã xác nhận" : user.email_verified_at ? ", đã xác nhận" : "")}
          </dd>
        </div>
        <div>
          <dt>Vai trò</dt>
          <dd>
            {ROLE_LABEL[user.role]}
            {user.student_code && `, mã số ${user.student_code}`}
            {user.teaching > 0 && `, phụ trách ${user.teaching} lớp`}
            {user.attempts > 0 && `, đã làm ${user.attempts} bài`}
          </dd>
        </div>
        <div>
          <dt>Tạo lúc</dt>
          <dd>{dateTime(user.created_at)}</dd>
        </div>
        <div>
          <dt>Hoạt động</dt>
          <dd>{user.last_seen_at ? relative(user.last_seen_at, "sau") : "Không có phiên nào đang mở"}</dd>
        </div>
        {user.locked_at && (
          <div>
            <dt>Khoá từ</dt>
            <dd>{dateTime(user.locked_at)}</dd>
          </div>
        )}
      </dl>
      {link && (
        <div className="alert alert-success" role="status">
          <p>Đưa đường dẫn này tận tay chủ tài khoản. Dùng được một lần trong 30 phút, và chỉ hiện lúc này.</p>
          <p className="reset-link">{link}</p>
          <CopyButton text={link} label="Sao chép đường dẫn" />
        </div>
      )}
      {task === "lock" ? (
        <form className="assign-form" onSubmit={lock} noValidate>
          <label className="filter">
            <span>Lý do khoá</span>
            <input className="input" autoFocus maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
          {error && <p className="field-error">{error}</p>}
          <p className="filter-hint">Người này bị đăng xuất ngay và không đăng nhập được. Dữ liệu giữ nguyên, mở khoá lúc nào cũng được.</p>
          <div className="form-actions form-actions-end">
            <button type="button" className="btn btn-quiet" onClick={() => setTask(null)}>
              Huỷ
            </button>
            <Button type="submit" className="btn-danger">
              Khoá tài khoản
            </Button>
          </div>
        </form>
      ) : (
        user.role !== "admin" &&
        !closed && (
          <div className="admin-actions">
            <button type="button" className="btn btn-secondary btn-small" disabled={user.locked_at !== null} onClick={() => setTask("link")}>
              Cấp đường dẫn đặt lại mật khẩu
            </button>
            {user.waiting_code && (
              <button type="button" className="btn btn-secondary btn-small" onClick={() => setTask("email")}>
                Xác nhận hộ email
              </button>
            )}
            {user.second_factor && (
              <button type="button" className="btn btn-secondary btn-small" onClick={() => setTask("factor")}>
                Tắt xác thực hai lớp
              </button>
            )}
            {user.teaching + user.attempts === 0 && (
              <button type="button" className="btn btn-secondary btn-small" onClick={() => setTask("role")}>
                Đổi vai trò
              </button>
            )}
            <Link className="btn btn-secondary btn-small" to={`/quan-tri/nhat-ky?nguoi=${user.id}`}>
              Xem nhật ký
            </Link>
            {user.locked_at ? (
              <button type="button" className="btn btn-secondary btn-small" onClick={() => setTask("unlock")}>
                Mở khoá
              </button>
            ) : (
              <button type="button" className="btn btn-quiet btn-small btn-quiet-danger" onClick={() => setTask("lock")}>
                Khoá tài khoản
              </button>
            )}
          </div>
        )
      )}
      {user.role === "admin" && <p className="filter-hint">Tài khoản quản trị viên chỉ thay đổi được từ máy chủ.</p>}
      <div className="form-actions form-actions-end">
        <button type="button" className="btn btn-quiet" onClick={onClose}>
          Đóng
        </button>
      </div>

      <Confirm
        open={task === "link"}
        title="Cấp đường dẫn đặt lại mật khẩu?"
        action="Cấp đường dẫn"
        busyLabel="Đang tạo"
        onClose={() => setTask(null)}
        onConfirm={async () => {
          setLink((await adminApi.resetLink(user.id)).link);
          setTask(null);
        }}
      >
        <p>Chỉ cấp khi bạn chắc chắn đang nói chuyện với {user.full_name}. Ai có đường dẫn này đều đặt được mật khẩu mới.</p>
      </Confirm>
      <Confirm open={task === "unlock"} title="Mở khoá tài khoản?" action="Mở khoá" busyLabel="Đang mở khoá" onClose={() => setTask(null)} onConfirm={async () => done(await adminApi.unlock(user.id))}>
        <p>{user.full_name} đăng nhập lại được bằng mật khẩu cũ.</p>
      </Confirm>
      <Confirm open={task === "email"} title="Xác nhận hộ email?" action="Xác nhận" busyLabel="Đang lưu" onClose={() => setTask(null)} onConfirm={async () => done(await adminApi.confirmEmail(user.id))}>
        <p>
          {user.full_name} đăng nhập được mà không cần mã trong thư. Chỉ làm khi bạn đã gặp trực tiếp và biết {user.email} là của người này.
        </p>
      </Confirm>
      <Confirm open={task === "factor"} title="Tắt xác thực hai lớp?" action="Tắt" busyLabel="Đang tắt" danger onClose={() => setTask(null)} onConfirm={async () => done(await adminApi.dropSecondFactor(user.id))}>
        <p>Dùng khi {user.full_name} mất điện thoại và hết mã khôi phục. Mọi thiết bị của người này bị đăng xuất.</p>
      </Confirm>
      <Confirm open={task === "role"} title="Đổi vai trò" action="Đổi vai trò" busyLabel="Đang đổi" onClose={() => setTask(null)} onConfirm={async () => done(await adminApi.role(user.id, role))}>
        <p>Dùng khi chọn nhầm vai trò lúc đăng ký. Người này phải đăng nhập lại.</p>
        <label className="filter">
          <span>Vai trò mới</span>
          <select value={role} onChange={(event) => setRole(event.target.value as Exclude<Role, "admin">)}>
            {ROLES.filter((item) => item !== user.role).map((item) => (
              <option key={item} value={item}>
                {ROLE_LABEL[item]}
              </option>
            ))}
          </select>
        </label>
      </Confirm>
    </>
  );
}

export default function AdminUsersPage() {
  useDocumentTitle("Tài khoản người dùng");
  const [filter, setFilter] = useState("all");
  const [typed, setTyped] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState<AdminUser | null>(null);
  const { role, locked } = FILTERS.find((item) => item.id === filter)!;
  const { data, setData, error, loading, reload } = useLoad(
    () => adminApi.users({ q: query, role, locked, offset: page * PAGE, limit: PAGE }),
    [query, filter, page],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(typed.trim());
      setPage(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [typed]);

  function change(user: AdminUser) {
    setPicked(user);
    if (data) setData({ ...data, items: data.items.map((item) => (item.id === user.id ? user : item)) });
  }

  return (
    <div className="page page-wide">
      <header className="page-header">
        <h1 className="page-title">Tài khoản người dùng</h1>
        <p className="page-intro">Tìm tài khoản để giúp người quên mật khẩu, khoá hoặc mở khoá. Quản trị viên không xem được bài làm và điểm của lớp nào.</p>
      </header>
      <Status />
      <div className="roster-tools">
        <label className="roster-search">
          <span className="sr-only">Tìm tài khoản</span>
          <input type="search" className="input" placeholder="Tìm theo tên, email hoặc mã số" value={typed} onChange={(event) => setTyped(event.target.value)} />
        </label>
        <div className="chip-row is-scroll" role="group" aria-label="Lọc tài khoản">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="chip"
              aria-pressed={filter === item.id}
              onClick={() => {
                setFilter(item.id);
                setPage(0);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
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
        <EmptyState title="Không có tài khoản nào khớp">Thử tìm bằng một phần tên hoặc email.</EmptyState>
      ) : (
        <>
          <table className="table monitor-table admin-table" aria-busy={loading}>
            <thead>
              <tr>
                <th scope="col">Người dùng</th>
                <th scope="col">Vai trò</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Tạo lúc</th>
                <th scope="col">
                  <span className="sr-only">Thao tác</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((user) => (
                <tr key={user.id}>
                  <td data-label="Người dùng">
                    <span className="person">
                      <Avatar name={user.full_name} />
                      <span className="person-text">
                        <span className="roster-name">{user.full_name}</span>
                        <span className="roster-email">{shownEmail(user.email)}</span>
                      </span>
                    </span>
                  </td>
                  <td data-label="Vai trò">{ROLE_LABEL[user.role]}</td>
                  <td data-label="Trạng thái">
                    {closedAccount(user.email) ? (
                      <span className="status-pill status-muted">Đã đóng</span>
                    ) : user.locked_at ? (
                      <span className="status-pill status-warn">Đang khoá</span>
                    ) : user.waiting_code ? (
                      <span className="status-pill status-info">Chưa xác nhận email</span>
                    ) : (
                      <span className="status-pill status-done">Hoạt động</span>
                    )}
                  </td>
                  <td data-label="Tạo lúc">{dateTime(user.created_at)}</td>
                  <td className="col-action">
                    <button type="button" className="btn btn-secondary btn-small" onClick={() => setPicked(user)}>
                      Mở<span className="sr-only"> tài khoản {user.full_name}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pager page={page} size={PAGE} total={data.total} onChange={setPage} />
        </>
      )}
      <Modal open={picked !== null} title={picked?.full_name ?? ""} sticky onClose={() => setPicked(null)}>
        {picked && <UserDialog key={picked.id} user={picked} onClose={() => setPicked(null)} onChanged={change} />}
      </Modal>
    </div>
  );
}

export function Pager({ page, size, total, onChange }: { page: number; size: number; total: number; onChange: (page: number) => void }) {
  if (total <= size) return null;
  const last = Math.ceil(total / size) - 1;
  return (
    <nav className="pager" aria-label="Phân trang">
      <button type="button" className="btn btn-secondary btn-small" disabled={page === 0} onClick={() => onChange(page - 1)}>
        Trang trước
      </button>
      <span>
        {page * size + 1}–{Math.min(total, (page + 1) * size)} trong {total.toLocaleString("vi-VN")}
      </span>
      <button type="button" className="btn btn-secondary btn-small" disabled={page >= last} onClick={() => onChange(page + 1)}>
        Trang sau
      </button>
    </nav>
  );
}
