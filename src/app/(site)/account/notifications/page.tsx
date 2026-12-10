import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { markAllNotificationsReadAction } from "../engage-actions";
import { getPrefs } from "@/lib/prefs";
import { dict, type Dict } from "@/lib/i18n";

export const dynamic = "force-dynamic";

function kinds(t: Dict): Array<[string, string]> {
  return [
    ["", t.a_nt_all],
    ["ORDER", t.a_nt_order],
    ["DEPOSIT", t.a_nt_deposit],
    ["SYSTEM", t.a_nt_system],
    ["REFUND", t.a_nt_refund],
  ];
}

const PER = 30;

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ msg?: string; kind?: string; page?: string }> }) {
  const user = await requireUser();
  const prefs = await getPrefs();
  const t = dict(prefs.lang);
  const loc = prefs.lang === "en" ? "en-US" : "vi-VN";
  const KINDS = kinds(t);
  const KIND_LABEL: Record<string, string> = Object.fromEntries(KINDS.filter(([k]) => k));
  const { msg, kind, page } = await searchParams;
  const where = { userId: user.id, kind: kind || undefined };
  const total = await prisma.notification.count({ where });
  const pages = Math.max(1, Math.ceil(total / PER));
  const pageNum = Math.min(pages, Math.max(1, parseInt(page ?? "1", 10) || 1));
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (pageNum - 1) * PER,
      take: PER,
    }),
    prisma.notification.count({ where: { userId: user.id, readAt: null } }),
  ]);
  const pageHref = (n: number) => {
    const p = new URLSearchParams();
    if (kind) p.set("kind", kind);
    if (n > 1) p.set("page", String(n));
    const qs = p.toString();
    return "/account/notifications" + (qs ? `?${qs}` : "");
  };

  return (
    <main className="bsx">
      <div className="container" style={{ maxWidth: 880, paddingTop: 28, paddingBottom: 52 }}>
        <h1 style={{ fontSize: 24, marginBottom: 14 }}>{t.a_menu_notifications}</h1>
        {msg && <div className="form-ok" style={{ marginBottom: 12 }}>{msg}</div>}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14, alignItems: "center" }}>
          {KINDS.map(([k, label]) => (
            <Link key={k} className={`btn btn-sm ${(kind ?? "") === k ? "btn-dark" : "btn-outline"}`} href={k ? `/account/notifications?kind=${k}` : "/account/notifications"}>{label}</Link>
          ))}
          {unread > 0 && (
            <form action={markAllNotificationsReadAction} style={{ marginLeft: "auto" }}>
              <button className="btn btn-outline btn-sm" type="submit">{t.a_nt_mark_all.replace("{n}", String(unread))}</button>
            </form>
          )}
        </div>
        {items.length === 0 ? (
          <div className="crt-card" style={{ textAlign: "center", padding: "30px 20px" }}>
            <p className="muted">{t.a_nt_empty}</p>
          </div>
        ) : (
          <div className="crt-card">
            {items.map((n) => {
              const inner = (
                <>
                  <strong style={{ display: "block", fontSize: 14.5 }}>{n.title}</strong>
                  <span className="muted" style={{ display: "block", fontSize: 13.5, marginTop: 2 }}>{n.body}</span>
                  <span className="muted" style={{ fontSize: 12.5 }}>{n.createdAt.toLocaleString(loc)} · {KIND_LABEL[n.kind] ?? n.kind}</span>
                </>
              );
              const style: React.CSSProperties = { display: "block", padding: "11px 4px", borderTop: "1px solid #EEF3F9", background: n.readAt ? undefined : "#F5F9FE", borderRadius: 8, paddingLeft: 10, paddingRight: 10 };
              return n.link ? (
                <Link key={n.id} href={n.link} style={style}>{inner}</Link>
              ) : (
                <div key={n.id} style={style}>{inner}</div>
              );
            })}
          </div>
        )}
        {pages > 1 && (
          <nav className="svc-pager" aria-label="Pagination">
            {pageNum > 1 ? <Link className="pg-btn" href={pageHref(pageNum - 1)} aria-label={t.a_ord_prev}>‹</Link> : <span className="pg-btn off">‹</span>}
            {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
              <Link key={n} className={n === pageNum ? "pg-btn on" : "pg-btn"} href={pageHref(n)} aria-current={n === pageNum ? "page" : undefined}>{n}</Link>
            ))}
            {pageNum < pages ? <Link className="pg-btn" href={pageHref(pageNum + 1)} aria-label={t.a_ord_next}>›</Link> : <span className="pg-btn off">›</span>}
          </nav>
        )}
      </div>
    </main>
  );
}
