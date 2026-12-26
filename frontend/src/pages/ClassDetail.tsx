import { UserMinus } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";

import { useAuth } from "../auth";
import CopyButton from "../components/CopyButton";
import AssignmentList from "../components/AssignmentList";
import Avatar from "../components/Avatar";
import EmptyState from "../components/EmptyState";
import PageLoading from "../components/PageLoading";
import { classesApi, formatDay, inviteLink, termText, type ClassDetail, type Member } from "../classes";
import { assignmentsApi } from "../lms";
import { normalize } from "../text";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";
import { ClassForm } from "./Classes";
import Confirm from "../components/Confirm";
import { errorText, shownEmail } from "../api";
import { TextField } from "../components/Field";
import { useShareOrigin } from "../share";

type Tab = "sinh-vien" | "bai-tap" | "cai-dat";


function StudentsTab({ detail, onRemove }: { detail: ClassDetail; onRemove: (member: Member) => void }) {
  const [query, setQuery] = useState("");
  const members = detail.members.filter((member) =>
    normalize(`${member.full_name} ${member.email ?? ""} ${member.student_code ?? ""}`).includes(normalize(query)),
  );

  if (detail.members.length === 0) {
    return (
      <EmptyState title="Lớp chưa có sinh viên">
        Gửi mã <strong>{detail.code}</strong> hoặc đường dẫn mời cho sinh viên. Sinh viên đăng nhập và nhập mã để tham gia lớp.
      </EmptyState>
    );
  }

  return (
    <div className="roster">
      <div className="roster-tools">
        <label className="roster-search">
          <span className="sr-only">Tìm sinh viên</span>
          <input
            type="search"
            className="input"
            placeholder="Tìm theo tên, mã số hoặc email"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <span className="roster-count">{members.length} sinh viên</span>
      </div>
      <table className="table">
        <thead>
          <tr>
            <th scope="col" className="col-number">
              STT
            </th>
            <th scope="col" className="col-code">
              MSSV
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
              <td className="col-code">{member.student_code || <span className="muted">Chưa khai</span>}</td>
              <td>
                <span className="person">
                  <Avatar name={member.full_name} />
                  <span className="person-text">
                    <span className="roster-name">{member.full_name}</span>
                    <span className="roster-email-mobile">{member.student_code || shownEmail(member.email)}</span>
                  </span>
                </span>
              </td>
              <td className="col-email">{shownEmail(member.email)}</td>
              <td className="col-date">{formatDay(member.joined_at)}</td>
              <td className="col-action">
                <button
                  type="button"
                  className="icon-button icon-button-danger"
                  onClick={() => onRemove(member)}
                  aria-label={`Xoá ${member.full_name} khỏi lớp`}
                  title="Xoá khỏi lớp"
                >
                  <UserMinus className="ic" aria-hidden="true" />
                  <span className="sr-only"> {member.full_name}</span>
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {members.length === 0 && <p className="roster-empty">Không có sinh viên nào khớp với “{query}”.</p>}
    </div>
  );
}

function ClassAssignments({ classId, isOwner }: { classId: number; isOwner: boolean }) {
  const { data, error, loading, reload } = useLoad(() => assignmentsApi.list(classId), [classId]);
  if (loading && !data) return <PageLoading inline />;
  if (error)
    return (
      <div className="alert alert-danger" role="alert">
        {error.message}{" "}
        <button type="button" className="text-button" onClick={() => void reload()}>
          Thử lại
        </button>
      </div>
    );
  if (!data || data.length === 0)
    return (
      <EmptyState title={isOwner ? "Chưa giao bài nào cho lớp này" : "Chưa có bài nào được giao"}>
        {isOwner ? (
          <>
            Mở một đề trong mục <Link to="/de-thi">Đề thi</Link> rồi bấm Giao cho lớp.
          </>
        ) : (
          "Bài được giao sẽ hiển thị tại đây kèm thời gian mở và đóng."
        )}
      </EmptyState>
    );
  return <AssignmentList items={data} teacher={isOwner} hideClass />;
}

export default function ClassDetailPage() {
  const { id } = useParams();
  const classId = Number(id);
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>("sinh-vien");
  const [confirm, setConfirm] = useState<"code" | "delete" | "leave" | Member | null>(null);
  const [saved, setSaved] = useState(false);
  const [archiveError, setArchiveError] = useState("");
  const { data, setData, error, loading, reload } = useLoad(() => classesApi.get(classId), [classId]);
  const origin = useShareOrigin();
  const [typed, setTyped] = useState("");
  useDocumentTitle(data ? `Lớp ${data.name}` : "Lớp học phần");

  if (!user) return null;
  if (loading && !data) return <PageLoading inline />;
  if (error?.status === 404 || !data) {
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

  async function archive(archived: boolean) {
    setArchiveError("");
    try {
      setData(await classesApi.update(classId, { archived }));
    } catch (caught) {
      setArchiveError(errorText(caught));
    }
  }
  const justCreated = params.get("moi") === "1";
  const removing = confirm && typeof confirm === "object" ? confirm : null;

  const tabs: { id: Tab; label: string }[] = isOwner
    ? [
        { id: "sinh-vien", label: `Sinh viên (${data.student_count})` },
        { id: "bai-tap", label: "Bài đã giao" },
        { id: "cai-dat", label: "Cài đặt lớp" },
      ]
    : [
        { id: "bai-tap", label: "Bài được giao" },
        { id: "sinh-vien", label: `Bạn cùng lớp (${data.student_count})` },
      ];
  const activeTab = tabs.some((item) => item.id === tab) ? tab : tabs[0].id;

  return (
    <div className="page page-wide">
      <nav className="breadcrumb" aria-label="Vị trí">
        <Link to="/lop-hoc">Lớp học phần</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{data.name}</span>
      </nav>

      {justCreated && (
        <div className="alert alert-success alert-dismissible" role="status">
          <span>Đã tạo lớp {data.name}. Gửi mã lớp bên dưới cho sinh viên để tự vào lớp.</span>
          <button type="button" className="text-button" onClick={() => setParams({}, { replace: true })}>
            Ẩn
          </button>
        </div>
      )}

      <header className="class-hero">
        <div className="class-hero-text">
          <p className="class-hero-subject">
            {data.course_name ?? "Chưa gắn học phần"}, {termText(data).toLowerCase()}
          </p>
          <h1 className="page-title">
            Lớp {data.name} {data.archived && <span className="status-pill status-muted">Đã lưu trữ</span>}
          </h1>
          <p className="page-intro">
            {isOwner ? `${data.student_count} sinh viên` : `Giảng viên ${data.teacher_name}`}
          </p>
        </div>
        {isOwner && data.archived ? (
          <div className="share share-student">
            <button type="button" className="btn btn-secondary btn-small" onClick={() => void archive(false)}>
              Mở lại lớp
            </button>
          </div>
        ) : isOwner ? (
          <div className="share">
            <p className="share-label">Mã lớp</p>
            <p className="share-code">{data.code}</p>
            <div className="share-actions">
              <CopyButton text={data.code!} label="Sao chép mã" />
              <CopyButton text={inviteLink(data.code!, origin)} label="Sao chép đường dẫn mời" />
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
        {activeTab === "sinh-vien" &&
          (isOwner ? (
            <StudentsTab detail={data} onRemove={(member) => setConfirm(member)} />
          ) : (
            <ul className="classmates">
              {data.members.map((member) => (
                <li key={member.id} className={member.id === user.id ? "is-me" : ""}>
                  <Avatar name={member.full_name} size={26} />
                  {member.full_name}
                  {member.id === user.id && <span className="me-tag">Bạn</span>}
                </li>
              ))}
            </ul>
          ))}

        {activeTab === "bai-tap" && <ClassAssignments classId={data.id} isOwner={isOwner} />}

        {activeTab === "cai-dat" && isOwner && (
          <div className="settings">
            <section className="settings-block" aria-labelledby="thong-tin-lop">
              <h2 id="thong-tin-lop" className="section-title">
                Thông tin lớp
              </h2>
              <ClassForm
                key={data.id}
                initial={{ name: data.name, course_id: data.course_id, term: data.term, school_year: data.school_year }}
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
            <section className="settings-block" aria-labelledby="luu-tru-lop">
              <h2 id="luu-tru-lop" className="section-title">
                {data.archived ? "Lớp đang lưu trữ" : "Lưu trữ lớp"}
              </h2>
              <p>
                {data.archived
                  ? "Lớp không nằm trong danh sách đang dạy và không nhận thêm sinh viên. Bài làm và điểm vẫn xem được."
                  : "Dùng khi hết học kỳ. Lớp rời khỏi danh sách đang dạy và không nhận thêm sinh viên; bài làm và điểm giữ nguyên, mở lại lúc nào cũng được."}
              </p>
              <button type="button" className="btn btn-secondary" onClick={() => void archive(!data.archived)}>
                {data.archived ? "Mở lại lớp" : "Lưu trữ lớp"}
              </button>
              {archiveError && (
                <p className="field-error" role="alert">
                  {archiveError}
                </p>
              )}
            </section>
            <section className="settings-block danger-zone" aria-labelledby="xoa-lop">
              <h2 id="xoa-lop" className="section-title">
                Xoá lớp
              </h2>
              <p>
                {data.submission_count > 0
                  ? `Xoá lớp là xoá luôn ${data.submission_count} bài đã nộp cùng điểm của chúng, không lấy lại được. Muốn giữ điểm thì dùng Lưu trữ lớp.`
                  : "Sinh viên sẽ không còn thấy lớp này. Thao tác này không hoàn tác được."}
              </p>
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
        Mã {data.code} sẽ không dùng được nữa. Sinh viên đã trong lớp vẫn ở lại lớp.
      </Confirm>

      <Confirm
        open={removing !== null}
        title="Xoá sinh viên khỏi lớp?"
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
        {removing?.full_name} sẽ không còn thấy lớp {data.name}. Sinh viên vào lại được nếu có mã lớp.
      </Confirm>

      <Confirm
        open={confirm === "delete"}
        title={`Xoá lớp ${data.name}?`}
        action="Xoá lớp"
        busyLabel="Đang xoá lớp"
        danger
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          await classesApi.remove(data.id, typed);
          navigate("/lop-hoc", { replace: true });
        }}
      >
        <p>
          Lớp, danh sách {data.student_count} sinh viên và các bài đã giao
          {data.submission_count > 0 && (
            <>
              , cùng <b>{data.submission_count} bài đã nộp</b>
            </>
          )}{" "}
          sẽ bị xoá vĩnh viễn. Không thể hoàn tác.
        </p>
        {data.submission_count > 0 && (
          <TextField label={`Gõ “${data.name}” để xác nhận`} autoComplete="off" value={typed} onChange={(event) => setTyped(event.target.value)} />
        )}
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
        Bạn sẽ không còn thấy bài được giao của lớp này. Muốn vào lại, bạn cần mã lớp từ giảng viên.
      </Confirm>
    </div>
  );
}
