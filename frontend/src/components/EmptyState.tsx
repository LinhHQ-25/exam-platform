import type { ReactNode } from "react";

export default function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="empty notebook-faint">
      <svg className="empty-art" viewBox="0 0 120 64" aria-hidden="true">
        <circle cx="16" cy="24" r="9" />
        <circle cx="44" cy="24" r="9" />
        <circle cx="72" cy="24" r="9" />
        <circle cx="100" cy="24" r="9" />
        <path className="empty-pencil" d="M70 58 104 40l6 6-34 18-9 2z" />
      </svg>
      <div>
        <p className="empty-title">{title}</p>
        <p className="empty-text">{children}</p>
      </div>
    </div>
  );
}
