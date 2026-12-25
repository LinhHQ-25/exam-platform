import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";

import { ApiError } from "../api";
import { useAuth } from "../auth";
import Button from "../components/Button";
import CopyButton from "../components/CopyButton";
import { subjectStyle } from "../components/ElementTile";
import EmptyState from "../components/EmptyState";
import Modal from "../components/Modal";
import PageLoading from "../components/PageLoading";
import { classesApi, formatDay, formatSchoolYear, inviteLink, type ClassDetail, type Member } from "../classes";
import { subjectOf } from "../data/library";
import { normalize } from "../text";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";
import { ClassForm } from "./Classes";

type Tab = "hoc-sinh" | "bai-tap" | "cai-dat";

function Confirm({
  open,
  title,
  children,
  action,
  busyLabel,
  danger = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  children: React.ReactNode;
  action: string;
  busyLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Modal
      open={open}
      title={title}
      onClose={() => {
        setError("");
        onClose();
      }}
    >
      <div className="confirm-body">{children}</div>
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      <div className="form-actions form-actions-end">
        <button type="button" className="btn btn-quiet" onClick={onClose}>
          Huỷ
        </button>
        <Button
          type="button"
          className={danger ? "btn-danger" : ""}
          loading={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              await onConfirm();
            } catch (caught) {
              setError(caught instanceof ApiError ? caught.message : "Không thực hiện được. Thử lại.");
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? busyLabel : action}
        </Button>
      </div>
    </Modal>
  );
}

function StudentsTab({ detail, onRemove }: { detail: ClassDetail; onRemove: (member: Member) => void }) {
  const [query, setQuery] = useState("");
  const members = detail.members.filter((member) =>
    normalize(`${member.full_name} ${member.email ?? ""}`).includes(normalize(query)),
  );

  if (detail.members.length === 0) {
    return (
      <EmptyState title="Lớp chưa có học sinh">
        Gửi mã <strong>{detail.code}</strong> hoặc đường dẫn mời cho học sinh. Các em đăng nhập, nhập mã là vào lớp.
      </EmptyState>
    );
  }

  return (
    <div className="roster">
      <div className="roster-tools">
        <label className="roster-search">
          <span className="sr-only">Tìm học sinh</span>
          <input
            type="search"
            className="input"
            placeholder="Tìm theo tên hoặc email"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <span className="roster-count">{members.length} học sinh</span>
      </div>
      <table className="table">
        <thead>
          <tr>
            <th scope="col" className="col-number">
              STT
            </th>
            <th scope="col">Họ và tên</th>
            <th scope="col" className="col-email">
              Email
            </th>
            <th scope="col" className="col-date">
              Ngày vào lớp
            </th>
            <th scope="col">
              <span className="sr-only">Thao tác</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {members.map((member, index) => (
            <tr key={member.id}>
              <td className="col-number">{index + 1}</td>
              <td>
                <span className="roster-name">{member.full_name}</span>
                <span className="roster-email-mobile">{member.email}</span>
              </td>
              <td className="col-email">{member.email}</td>
              <td className="col-date">{formatDay(member.joined_at)}</td>
              <td className="col-action">
                <button type="button" className="btn btn-quiet btn-small btn-quiet-danger" onClick={() => onRemove(member)}>
                  Xoá khỏi lớp
                  <span className="sr-only"> {member.full_name}</span>
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {members.length === 0 && <p className="roster-empty">Không có học sinh nào khớp với \u201c{query}\u201d.</p>}
    </div>
  );
}

export default function ClassDetailPage() {
  const { id } = useParams();
  const classId = Number(id);
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>("hoc-sinh");
  const [confirm, setConfirm] = useState<"code" | "delete" | "leave" | Member | null>(null);
  const [saved, setSaved] = useState(false);
  const { data, setData, error, loading, reload } = useLoad(() => classesApi.get(classId), [classId]);
  useDocumentTitle(data ? `Lớp ${data.name}` : "Lớp học");

  if (!user) return null;
  if (loading && !data) return <PageLoading inline />;
  if (error || !data) {
    return (
      <div className="page">
        <EmptyState title={error?.status === 404 ? "Không tìm thấy lớp" : "Không tải được lớp"}>
          {error?.status === 404 ? "Lớp có thể đã bị xoá hoặc bạn không còn trong lớp này." : error?.message}{" "}
          {error?.status === 404 ? (
            <Link to="/lop-hoc">Về danh sách lớp</Link>
          ) : (
            <button type="button" className="text-button" onClick={() => void reload()}>
              Thử lại
            </button>
          )}
        </EmptyState>
      </div>
    );
  }

  const isOwner = data.code !== null;
  const subject = subjectOf(data.subject_id);
  const justCreated = params.get("moi") === "1";
  const removing = confirm && typeof confirm === "object" ? confirm : null;

  const tabs: { id: Tab; label: string }[] = isOwner
    ? [
        { id: "hoc-sinh", label: `Học sinh (${data.student_count})` },
        { id: "bai-tap", label: "Bài đã giao" },
        { id: "cai-dat", label: "Cài đặt lớp" },
      ]
    : [
        { id: "bai-tap", label: "Bài được giao" },
        { id: "hoc-sinh", label: `Bạn cùng lớp (${data.student_count})` },
      ];
  const activeTab = tabs.some((item) => item.id === tab) ? tab : tabs[0].id;

  return (
    <div className="page page-wide">
      <nav className="breadcrumb" aria-label="Vị trí">
        <Link to="/lop-hoc">Lớp học</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{data.name}</span>
      </nav>

      {justCreated && (
        <div className="alert alert-success alert-dismissible" role="status">
          <span>Đã tạo lớp {data.name}. Gửi mã lớp bên dưới cho học sinh để các em tự vào lớp.</span>
          <button type="button" className="text-button" onClick={() => setParams({}, { replace: true })}>
            Ẩn
          </button>
        </div>
      )}

      <header className="class-hero" style={subjectStyle(subject)}>
        <div className="class-hero-cover" aria-hidden="true" />
        <div className="class-hero-text">
          <p className="class-hero-subject">
            {subject.name}, khối {data.grade}, năm học {formatSchoolYear(data.school_year)}
          </p>
          <h1 className="page-title">Lớp {data.name}</h1>
          <p className="page-intro">
            {isOwner ? `${data.student_count} học sinh` : `Giáo viên ${data.teacher_name}`}
          </p>
        </div>
        {isOwner ? (
          <div className="share">
            <p className="share-label">Mã lớp</p>
            <p className="share-code">{data.code}</p>
            <div className="share-actions">
              <CopyButton text={data.code!} label="Sao chép mã" />
              <CopyButton text={inviteLink(data.code!)} label="Sao chép đường dẫn mời" />
              <button type="button" className="btn btn-quiet btn-small" onClick={() => setConfirm("code")}>
                Đổi mã
              </button>
            </div>
          </div>
        ) : (
          <div className="share share-student">
            <button type="button" className="btn btn-secondary btn-small" onClick={() => setConfirm("leave")}>
              Rời lớp
            </button>
          </div>
        )}
      </header>

      <div className="tabs" role="tablist" aria-label="Nội dung lớp">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`tab-${item.id}`}
            aria-selected={activeTab === item.id}
            aria-controls={`panel-${item.id}`}
            onClick={() => {
              setTab(item.id);
              setSaved(false);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <section className="tab-panel" role="tabpanel" id={`panel-${activeTab}`} aria-labelledby={`tab-${activeTab}`}>
        {activeTab === "hoc-sinh" &&
          (isOwner ? (
            <StudentsTab detail={data} onRemove={(member) => setConfirm(member)} />
          ) : (
            <ul className="classmates">
              {data.members.map((member) => (
                <li key={member.id} className={member.id === user.id ? "is-me" : ""}>
                  <span className="avatar avatar-small" aria-hidden="true">
                    {member.full_name.trim().split(/\s+/).pop()?.charAt(0)}
                  </span>
                  {member.full_name}
                  {member.id === user.id && <span className="me-tag">Bạn</span>}
                </li>
              ))}
            </ul>
          ))}

        {activeTab === "bai-tap" && (
          <EmptyState title={isOwner ? "Chưa giao bài nào cho lớp này" : "Chưa có bài nào được giao"}>
            {isOwner
              ? "Mục Giao bài đang được xây dựng. Khi xong, bài bạn giao cho lớp sẽ hiện ở đây kèm số học sinh đã nộp."
              : "Khi giáo viên giao bài kiểm tra hoặc bài tập, bài sẽ hiện ở đây kèm hạn nộp."}
          </EmptyState>
        )}

        {activeTab === "cai-dat" && isOwner && (
          <div className="settings">
            <section className="settings-block" aria-labelledby="thong-tin-lop">
              <h2 id="thong-tin-lop" className="section-title">
                Thông tin lớp
              </h2>
              <ClassForm
                key={data.id}
                initial={{ name: data.name, subject_id: data.subject_id, grade: data.grade, school_year: data.school_year }}
                submitLabel="Lưu thay đổi"
                busyLabel="Đang lưu"
                onSubmit={async (values) => {
                  setData(await classesApi.update(data.id, values));
                  setSaved(true);
                }}
              />
              <p className="form-status" role="status">
                {saved ? "Đã lưu thay đổi." : ""}
              </p>
            </section>
            <section className="settings-block danger-zone" aria-labelledby="xoa-lop">
              <h2 id="xoa-lop" className="section-title">
                Xoá lớp
              </h2>
              <p>Học sinh sẽ không còn thấy lớp này. Thao tác này không hoàn tác được.</p>
              <button type="button" className="btn btn-danger-outline" onClick={() => setConfirm("delete")}>
                Xoá lớp {data.name}
              </button>
            </section>
          </div>
        )}
      </section>

      <Confirm
        open={confirm === "code"}
        title="Đổi mã lớp?"
        action="Đổi mã"
        busyLabel="Đang đổi mã"
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          setData(await classesApi.renewCode(data.id));
          setConfirm(null);
        }}
      >
        Mã {data.code} sẽ không dùng được nữa. Học sinh đã trong lớp vẫn ở lại lớp.
      </Confirm>

      <Confirm
        open={removing !== null}
        title="Xoá học sinh khỏi lớp?"
        action="Xoá khỏi lớp"
        busyLabel="Đang xoá"
        danger
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          if (!removing) return;
          await classesApi.removeMember(data.id, removing.id);
          setConfirm(null);
          await reload();
        }}
      >
        {removing?.full_name} sẽ không còn thấy lớp {data.name}. Em có thể vào lại nếu có mã lớp.
      </Confirm>

      <Confirm
        open={confirm === "delete"}
        title={`Xoá lớp ${data.name}?`}
        action="Xoá lớp"
        busyLabel="Đang xoá lớp"
        danger
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          await classesApi.remove(data.id);
          navigate("/lop-hoc", { replace: true });
        }}
      >
        Lớp và danh sách {data.student_count} học sinh sẽ bị xoá vĩnh viễn. Không thể hoàn tác.
      </Confirm>

      <Confirm
        open={confirm === "leave"}
        title={`Rời lớp ${data.name}?`}
        action="Rời lớp"
        busyLabel="Đang rời lớp"
        danger
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          await classesApi.leave(data.id);
          navigate("/lop-hoc", { replace: true });
        }}
      >
        Bạn sẽ không còn thấy bài được giao của lớp này. Muốn vào lại, bạn cần mã lớp từ giáo viên.
      </Confirm>
    </div>
  );
}
