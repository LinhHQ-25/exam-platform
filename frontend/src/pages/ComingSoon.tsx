import { Link } from "react-router-dom";

import { useDocumentTitle } from "../useDocumentTitle";

export interface ComingSoonProps {
  title: string;
  description: string;
  items: string[];
}

export default function ComingSoonPage({ title, description, items }: ComingSoonProps) {
  useDocumentTitle(title);
  return (
    <div className="page">
      <header className="page-header">
        <h1 className="page-title">
          {title} <span className="soon-badge">Sắp có</span>
        </h1>
        <p className="page-intro">{description}</p>
      </header>
      <section className="soon-panel notebook-faint" aria-label="Sẽ có trong mục này">
        <p className="soon-panel-title">Mục này đang được xây dựng và sẽ gồm:</p>
        <ul className="check-list">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p className="soon-panel-note">
          Trong lúc chờ, bạn có thể <Link to="/thu-vien">ôn tập trong thư viện đề</Link>.
        </p>
      </section>
    </div>
  );
}
