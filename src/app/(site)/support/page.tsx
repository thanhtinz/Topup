import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createTicketAction } from "@/app/actions";
import { ticketStatusLabel } from "@/lib/tickets";
import { getPrefs } from "@/lib/prefs";
import { dict } from "@/lib/i18n";
import { pPart } from "@/lib/i18n-parts/p";

export const dynamic = "force-dynamic";

const STATUS_COLOR: Record<string, string> = {
  OPEN: "#B45309",
  ANSWERED: "#15803D",
  CLOSED: "#6B7280",
};

export default async function SupportPage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { msg, err } = await searchParams;
  const prefs = await getPrefs();
  const t = { ...dict(prefs.lang), ...pPart(prefs.lang) };
  const locale = prefs.lang === "en" ? "en-US" : "vi-VN";
  const s = await getSettings();
  const user = await getCurrentUser();
  const items = (s.support_faq ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const i = l.indexOf("|");
      return i > 0 ? { q: l.slice(0, i).trim(), a: l.slice(i + 1).trim() } : { q: l, a: "" };
    })
    .filter((x) => x.q);
  const myTickets = user
    ? await prisma.ticket.findMany({
        where: { userId: user.id },
        orderBy: { updatedAt: "desc" },
        take: 10,
        include: { _count: { select: { messages: true } } },
      })
    : [];
  return (
    <main className="section">
      <div className="container" style={{ maxWidth: 760 }}>
        <h1 className="page-title">{t.p_sup_title}</h1>
        {msg && <div className="form-ok">{msg}</div>}
        {err && <div className="form-err">{err}</div>}
        <div className="steps" style={{ gridTemplateColumns: "1fr" }}>
          {items.map((it, i) => (
            <div className="step" key={i}>
              <h3>{it.q}</h3>
              {it.a && <p>{it.a}</p>}
            </div>
          ))}
        </div>

        <h2 style={{ margin: "34px 0 6px", fontSize: 22 }}>{t.p_sup_ticket_h}</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          {t.p_sup_ticket_sub}
        </p>
        {user ? (
          <>
            <form action={createTicketAction} className="step" style={{ display: "grid", gap: 12, marginTop: 14 }}>
              <div className="field" style={{ margin: 0 }}>
                <label htmlFor="tk-subject">{t.p_sup_subject}</label>
                <input id="tk-subject" name="subject" required maxLength={120} placeholder={t.p_sup_subject_ph} />
              </div>
              <div className="field" style={{ margin: 0 }}>
                <label htmlFor="tk-order">{t.p_sup_order_code}</label>
                <input id="tk-order" name="orderCode" maxLength={40} placeholder={t.p_sup_order_ph} />
              </div>
              <div className="field" style={{ margin: 0 }}>
                <label htmlFor="tk-body">{t.p_sup_body}</label>
                <textarea id="tk-body" name="body" required maxLength={4000} rows={5} placeholder={t.p_sup_body_ph} style={{ width: "100%", border: "1px solid var(--line)", borderRadius: 12, padding: "11px 13px", fontFamily: "inherit", fontSize: 15, resize: "vertical" }} />
              </div>
              <div>
                <button className="btn btn-primary" type="submit">{t.p_sup_send}</button>
              </div>
            </form>

            {myTickets.length > 0 && (
              <>
                <h3 style={{ margin: "28px 0 10px", fontSize: 17 }}>{t.p_sup_mine}</h3>
                <div style={{ display: "grid", gap: 10 }}>
                  {myTickets.map((tk) => (
                    <Link key={tk.id} href={`/account/tickets/${tk.code}`} className="step" style={{ display: "block", color: "inherit" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                        <b>{tk.subject}</b>
                        <span style={{ fontSize: 12.5, fontWeight: 700, color: STATUS_COLOR[tk.status] ?? "#333" }}>{ticketStatusLabel(tk.status, prefs.lang)}</span>
                      </div>
                      <p style={{ margin: "5px 0 0" }}>
                        {tk.code}
                        {tk.orderCode ? ` · ${t.p_sup_order_ref.replace("{code}", tk.orderCode)}` : ""} · {t.p_sup_messages.replace("{n}", String(tk._count.messages))} · {t.p_sup_updated.replace("{time}", tk.updatedAt.toLocaleString(locale, { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" }))}
                      </p>
                    </Link>
                  ))}
                </div>
              </>
            )}
          </>
        ) : (
          <div className="step" style={{ marginTop: 14 }}>
            <p style={{ margin: 0 }}>
              <Link href="/?auth=login&next=/support" style={{ fontWeight: 700, color: "var(--accent)" }}>{t.login}</Link>{t.p_sup_login_rest}
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
