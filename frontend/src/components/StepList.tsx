import { Link } from "react-router-dom";

export interface Step {
  label: string;
  done: boolean;
  to?: string;
}

/** Danh sách bước có ô tô: bước đã xong được tô kín như trên phiếu trả lời. */
export function StepList({ title, steps }: { title: string; steps: Step[] }) {
  return (
    <section className="panel step-list">
      <h2 className="panel-title">{title}</h2>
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
