import type { ReactNode } from "react";
import { Link } from "react-router-dom";

export interface SummaryRow {
  label: string;
  value: ReactNode;
}

export interface Step {
  label: string;
  done: boolean;
  to?: string;
}

/** Khối số liệu tổng hợp ở cột phụ: nhãn bên trái, số bên phải. */
export function SideSummary({ title, rows, children }: { title: string; rows: SummaryRow[]; children?: ReactNode }) {
  return (
    <section className="panel side-summary">
      <h2 className="panel-title">{title}</h2>
      <dl>
        {rows.map((row) => (
          <div key={row.label}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
      {children}
    </section>
  );
}

/** Danh sách bước có ô tô: bước đã xong được tô kín như trên phiếu trả lời. */
export function StepList({ title, steps }: { title: string; steps: Step[] }) {
  const done = steps.filter((step) => step.done).length;
  return (
    <section className="panel step-list">
      <h2 className="panel-title">
        {title}
        <span className="panel-count">
          {done}/{steps.length}
        </span>
      </h2>
      <ol>
        {steps.map((step) => (
          <li key={step.label} className={step.done ? "is-done" : undefined}>
            <i aria-hidden="true" />
            {step.to && !step.done ? <Link to={step.to}>{step.label}</Link> : <span>{step.label}</span>}
            <span className="sr-only">{step.done ? ", đã xong" : ", chưa xong"}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Danh sách ghi chú ngắn ở cột phụ. */
export function SideNotes({ title, items }: { title: string; items: ReactNode[] }) {
  return (
    <section className="panel side-notes">
      <h2 className="panel-title">{title}</h2>
      <ul>
        {items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
    </section>
  );
}
