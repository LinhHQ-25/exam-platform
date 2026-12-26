import { Component, type ReactNode } from "react";

/** Lỗi ngoài dự kiến ở một trang không được làm trắng cả màn hình, nhất là khi đang làm bài. */
export default class CrashGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="not-found">
        <h1 className="page-title">Trang này vừa gặp lỗi</h1>
        <p>Câu trả lời đã lưu không bị mất. Tải lại trang để tiếp tục.</p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          Tải lại trang
        </button>
      </main>
    );
  }
}
