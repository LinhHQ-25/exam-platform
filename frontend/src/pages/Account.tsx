import { Laptop, Smartphone } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";

import { api, ApiError, errorText, items, ROLE_LABEL, STUDENT_CODE_PATTERN, type DeviceSession, type User } from "../api";
import { useAuth } from "../auth";
import Button from "../components/Button";
import Confirm from "../components/Confirm";
import { PasswordField, TextField } from "../components/Field";
import PageLoading from "../components/PageLoading";
import TeacherRequestPanel from "../components/TeacherRequestPanel";
import { relative } from "../lms";
import { useDocumentTitle } from "../useDocumentTitle";
import { useLoad } from "../useLoad";
import EmailPanel from "../components/EmailPanel";
import PersonalDataPanel from "../components/PersonalDataPanel";
import SecondFactorPanel from "../components/SecondFactorPanel";

/** "Chrome trên Windows" từ chuỗi User-Agent. Chỉ để người dùng nhận ra máy của mình. */
function deviceName(agent: string): string {
  const system = /iPhone|iPad/.test(agent)
    ? "iPhone hoặc iPad"
    : /Android/.test(agent)
      ? "Android"
      : /Windows/.test(agent)
        ? "Windows"
        : /Mac OS X/.test(agent)
          ? "máy Mac"
          : /Linux/.test(agent)
            ? "Linux"
            : "";
  const browser = /Edg\//.test(agent)
    ? "Edge"
    : /OPR\//.test(agent)
      ? "Opera"
      : /Firefox\/|FxiOS/.test(agent)
        ? "Firefox"
        : /Chrome\/|CriOS/.test(agent)
          ? "Chrome"
          : /Safari\//.test(agent)
            ? "Safari"
            : "";
  if (browser && system) return `${browser} trên ${system}`;
  return browser || system || "Thiết bị khác";
}

function ProfileForm({ user, onSaved }: { user: User; onSaved: (user: User) => void }) {
  const [name, setName] = useState(user.full_name);
  const [code, setCode] = useState(user.student_code);
  const [errors, setErrors] = useState<{ name?: string; code?: string; form?: string }>({});
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const isStudent = user.role === "student";

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaved(false);
    const next: typeof errors = {};
    if (name.trim().length < 2) next.name = "Nhập họ và tên.";
    if (isStudent && !STUDENT_CODE_PATTERN.test(code.trim())) next.code = "Nhập mã số trên thẻ sinh viên, từ 4 đến 20 chữ và số.";
    setErrors(next);
    if (next.name || next.code) return;
    setBusy(true);
    try {
      onSaved(await api<User>("/auth/me", { method: "PATCH", json: { full_name: name.trim(), student_code: isStudent ? code.trim() : null } }));
      setSaved(true);
    } catch (caught) {
      setErrors({ form: errorText(caught, "Không lưu được. Thử lại.") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form-narrow" onSubmit={submit} noValidate>
      {errors.form && (
        <div className="alert alert-danger" role="alert">
          {errors.form}
        </div>
      )}
      <TextField label="Họ và tên" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} error={errors.name} />
      {isStudent && (
        <TextField
          label="Mã số sinh viên"
          autoComplete="off"
          hint="Giảng viên dùng mã này để đối chiếu danh sách lớp và bảng điểm."
          value={code}
          onChange={(event) => setCode(event.target.value)}
          error={errors.code}
        />
      )}
      <div className="form-actions">
        <Button type="submit" loading={busy}>
          Lưu thông tin
        </Button>
        <p className="form-status" role="status">
          {saved ? "Đã lưu." : ""}
        </p>
      </div>
    </form>
  );
}

type FieldName = "current" | "next" | "confirm";
type Errors = Partial<Record<FieldName, string>>;

function PasswordForm({ onChanged }: { onChanged: () => void }) {
  const [values, setValues] = useState({ current: "", next: "", confirm: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [saved, setSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const refs = {
    current: useRef<HTMLInputElement>(null),
    next: useRef<HTMLInputElement>(null),
    confirm: useRef<HTMLInputElement>(null),
  };

  function update(name: FieldName, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
    setSaved(false);
  }

  function showErrors(next: Errors) {
    setErrors(next);
    const first = (["current", "next", "confirm"] as FieldName[]).find((name) => next[name]);
    if (first) refs[first].current?.focus();
    return Boolean(first);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError("");
    setSaved(false);

    const next: Errors = {};
    if (!values.current) next.current = "Nhập mật khẩu hiện tại.";
    if (values.next.length < 8) next.next = "Mật khẩu mới cần ít nhất 8 ký tự.";
    else if (values.next === values.current) next.next = "Mật khẩu mới phải khác mật khẩu hiện tại.";
    if (values.confirm !== values.next) next.confirm = "Hai mật khẩu mới chưa khớp nhau.";
    if (showErrors(next)) return;

    setSubmitting(true);
    try {
      await api("/auth/change-password", {
        json: { current_password: values.current, new_password: values.next },
      });
      setValues({ current: "", next: "", confirm: "" });
      setSaved(true);
      onChanged();
    } catch (error) {
      if (error instanceof ApiError && error.status === 400) showErrors({ current: error.message });
      else setFormError(errorText(error, "Đổi mật khẩu không thành công. Thử lại."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="form-narrow" onSubmit={handleSubmit} noValidate>
      {formError && (
        <div className="alert alert-danger" role="alert">
          {formError}
        </div>
      )}
      <PasswordField
        ref={refs.current}
        label="Mật khẩu hiện tại"
        autoComplete="current-password"
        value={values.current}
        onChange={(event) => update("current", event.target.value)}
        error={errors.current}
      />
      <PasswordField
        ref={refs.next}
        label="Mật khẩu mới"
        autoComplete="new-password"
        hint="Ít nhất 8 ký tự. Các thiết bị khác sẽ bị đăng xuất."
        value={values.next}
        onChange={(event) => update("next", event.target.value)}
        error={errors.next}
      />
      <PasswordField
        ref={refs.confirm}
        label="Nhập lại mật khẩu mới"
        autoComplete="new-password"
        value={values.confirm}
        onChange={(event) => update("confirm", event.target.value)}
        error={errors.confirm}
      />
      <div className="form-actions">
        <Button type="submit" loading={submitting}>
          {submitting ? "Đang đổi mật khẩu" : "Đổi mật khẩu"}
        </Button>
        <p className="form-status" role="status">
          {saved ? "Đã đổi mật khẩu." : ""}
        </p>
      </div>
    </form>
  );
}

export default function AccountPage() {
  useDocumentTitle("Tài khoản");
  const { user, updateUser } = useAuth();
  const { data: sessions, error, reload } = useLoad(() => items<DeviceSession>("/auth/sessions"));
  const [closing, setClosing] = useState<DeviceSession | "others" | null>(null);
  const [params, setParams] = useSearchParams();
  const tab = params.get("muc") === "bao-mat" ? "bao-mat" : "ho-so";
  if (!user) return null;
  const others = (sessions ?? []).filter((item) => !item.current);

  return (
    <div className="page page-wide">
      <header className="page-header">
        <h1 className="page-title">Tài khoản</h1>
        <p className="page-intro">
          {ROLE_LABEL[user.role]}, {user.email}
        </p>
      </header>

      <div className="tabs" role="tablist" aria-label="Nội dung tài khoản">
        {(["ho-so", "bao-mat"] as const).map((id) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setParams(id === "ho-so" ? {} : { muc: id }, { replace: true })}>
            {id === "ho-so" ? "Hồ sơ" : "Mật khẩu và bảo mật"}
          </button>
        ))}
      </div>

      {tab === "ho-so" ? (
        <div className="account-grid">
          <section className="panel" aria-labelledby="thong-tin">
            <h2 id="thong-tin" className="panel-title">
              Thông tin
            </h2>
            <ProfileForm user={user} onSaved={updateUser} />
          </section>
          <div className="account-column">
            <EmailPanel user={user} onChanged={updateUser} />
            {user.role === "tutor" && <TeacherRequestPanel />}
            <PersonalDataPanel role={user.role} />
          </div>
        </div>
      ) : (
        <div className="account-grid">
          <section className="panel" aria-labelledby="doi-mat-khau">
            <h2 id="doi-mat-khau" className="panel-title">
              Đổi mật khẩu
            </h2>
            <PasswordForm onChanged={() => void reload()} />
          </section>
          <div className="account-column">
          <SecondFactorPanel onChanged={() => void reload()} />
        <section className="panel account-devices" aria-labelledby="thiet-bi">
          <div className="panel-head">
            <h2 id="thiet-bi" className="panel-title">
              Thiết bị đang đăng nhập
            </h2>
            {others.length > 0 && (
              <button type="button" className="text-button" onClick={() => setClosing("others")}>
                Đăng xuất máy khác
              </button>
            )}
          </div>
          {error ? (
            <p className="panel-empty">
              {error.message}{" "}
              <button type="button" className="text-button" onClick={() => void reload()}>
                Thử lại
              </button>
            </p>
          ) : !sessions ? (
            <PageLoading inline />
          ) : (
            <ul className="device-list">
              {sessions.map((item) => (
                <li key={item.id}>
                  <span className="device-icon" aria-hidden="true">
                    {/iPhone|iPad|Android/.test(item.user_agent) ? <Smartphone className="ic" /> : <Laptop className="ic" />}
                  </span>
                  <span className="device-text">
                    <b>{deviceName(item.user_agent)}</b>
                    <small>
                      {item.current ? "Thiết bị này" : `Hoạt động ${relative(item.last_seen_at, "sau")}`}
                      {item.ip ? `, IP ${item.ip}` : ""}
                    </small>
                  </span>
                  {!item.current && (
                    <button type="button" className="btn btn-secondary btn-small" onClick={() => setClosing(item)}>
                      Đăng xuất
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
          </div>
        </div>
      )}

      <Confirm
        open={closing !== null}
        title={closing === "others" ? "Đăng xuất các thiết bị khác?" : "Đăng xuất thiết bị này?"}
        action="Đăng xuất"
        busyLabel="Đang đăng xuất"
        onClose={() => setClosing(null)}
        onConfirm={async () => {
          if (closing === "others") await api("/auth/logout-others", { method: "POST" });
          else if (closing) await api(`/auth/sessions/${closing.id}`, { method: "DELETE" });
          setClosing(null);
          await reload();
        }}
      >
        {closing === "others"
          ? `${others.length} thiết bị khác phải đăng nhập lại mới dùng tiếp được.`
          : closing
            ? `${deviceName(closing.user_agent)} phải đăng nhập lại mới dùng tiếp được.`
            : ""}
      </Confirm>
    </div>
  );
}
