import Link from "next/link";
import Toast from "./Toast";
export function Msg({ msg, err }: { msg?: string; err?: string }) {
  return <Toast msg={msg} err={err} />;
}
export const ADMIN_PER = 30;
export function pageNum(raw: string | undefined, total: number): { page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(total / ADMIN_PER));
  return { page: Math.min(pages, Math.max(1, parseInt(raw ?? "1", 10) || 1)), pages };
}
export function Pager({ page, pages, href }: { page: number; pages: number; href: (n: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav style={{ display: "flex", gap: 6, justifyContent: "center", alignItems: "center", marginTop: 18, flexWrap: "wrap" }} aria-label="Pagination">
      {page > 1 ? <Link className="btn btn-outline btn-sm" href={href(page - 1)}>‹</Link> : <span className="btn btn-outline btn-sm" style={{ opacity: 0.4 }}>‹</span>}
      {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
        <Link key={n} className={n === page ? "btn btn-primary btn-sm" : "btn btn-outline btn-sm"} href={href(n)} aria-current={n === page ? "page" : undefined}>{n}</Link>
      ))}
      {page < pages ? <Link className="btn btn-outline btn-sm" href={href(page + 1)}>›</Link> : <span className="btn btn-outline btn-sm" style={{ opacity: 0.4 }}>›</span>}
    </nav>
  );
}
export function Top({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="admin-top-row">
      <h1>{title}</h1>
      <div className="spacer" />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", minWidth: 0 }}>{children}</div>
    </div>
  );
}
