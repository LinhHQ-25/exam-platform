import type { ReactNode } from "react";

import AnimatedSheet from "./AnimatedSheet";
import Countdown from "./Countdown";
import Wordmark from "./Wordmark";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <aside className="auth-aside notebook">
        <Wordmark />
        <p className="auth-lead">Bài kiểm tra trắc nghiệm cho lớp học, chấm điểm ngay khi học sinh nộp bài.</p>
        <div className="auth-stage">
          <AnimatedSheet compact />
          <span className="sticky-note auth-note">
            Mã lớp
            <strong>7K2Q9</strong>
          </span>
          <Countdown />
        </div>
      </aside>
      <main className="auth-main">
        <div className="auth-mobile-brand">
          <Wordmark />
        </div>
        {children}
      </main>
    </div>
  );
}
