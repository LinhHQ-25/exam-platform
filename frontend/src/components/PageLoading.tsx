export default function PageLoading({ inline = false }: { inline?: boolean }) {
  return (
    <div className={inline ? "page-loading page-loading-inline" : "page-loading"} role="status">
      <span className="spinner" aria-hidden="true" />
      <span className="sr-only">Đang tải</span>
    </div>
  );
}
