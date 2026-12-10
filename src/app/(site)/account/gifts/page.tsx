import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fmtMoney } from "@/lib/moneyfmt";
import { getPrefs } from "@/lib/prefs";
import { dict } from "@/lib/i18n";
import { getSettings } from "@/lib/settings";
import { giftTemplate } from "@/lib/gift-templates";
import { cancelGiftAction, cancelGiftLinkAction } from "@/app/actions";
import CopyGiftLink from "./CopyGiftLink";

export const dynamic = "force-dynamic";

const PER = 30;

export default async function GiftsPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string; page?: string }>;
}) {
  const user = await requireUser();
  const s = await getSettings();
  if (s.module_gifts === "0") notFound();
  const { msg, err, page: pageRaw } = await searchParams;
  const prefs = await getPrefs();
  const t = dict(prefs.lang);
  const en = prefs.lang === "en";
  const loc = en ? "en-US" : "vi-VN";

  const h = await headers();
  const proto = h.get("x-forwarded-proto") || "https";
  const host = h.get("x-forwarded-host") || h.get("host") || "";
  const origin = host ? `${proto}://${host}` : "";

  const [linkTotal, giftTotal] = await Promise.all([
    prisma.giftLink.count({ where: { userId: user.id } }),
    prisma.scheduledGift.count({ where: { userId: user.id } }),
  ]);
  const pages = Math.max(1, Math.ceil(linkTotal / PER));
  const page = Math.min(pages, Math.max(1, parseInt(pageRaw ?? "1", 10) || 1));
  const [links, gifts] = await Promise.all([
    prisma.giftLink.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PER,
      take: PER,
      include: { package: { select: { name: true, game: { select: { name: true } } } } },
    }),
    giftTotal > 0
      ? prisma.scheduledGift.findMany({
          where: { userId: user.id },
          orderBy: { createdAt: "desc" },
          take: PER,
          include: { package: { select: { name: true, priceCents: true, game: { select: { name: true } } } } },
        })
      : Promise.resolve([]),
  ]);
  const orderIds = [...links, ...gifts].map((g) => g.orderId).filter((x): x is number => x !== null);
  const orders = orderIds.length
    ? await prisma.order.findMany({ where: { id: { in: orderIds } }, select: { id: true, code: true } })
    : [];
  const orderCode = new Map(orders.map((o) => [o.id, o.code]));

  const linkStatus: Record<string, { label: string; color: string }> = {
    UNCLAIMED: { label: t.a_gift_link_unclaimed, color: "#92400E" },
    CLAIMING: { label: t.a_gift_link_unclaimed, color: "#92400E" },
    CLAIMED: { label: t.a_gift_link_claimed, color: "#14663A" },
    EXPIRED: { label: t.a_gift_link_expired, color: "#667085" },
    CANCELLED: { label: t.a_gift_link_cancelled, color: "#667085" },
  };
  const statusLabel: Record<string, string> = {
    PENDING: t.a_gift_status_pending,
    SENDING: t.a_gift_status_sending,
    SENT: t.a_gift_status_sent,
    FAILED: t.a_gift_status_failed,
    CANCELLED: t.a_gift_status_cancelled,
  };
  const statusColor: Record<string, string> = {
    PENDING: "#92400E",
    SENDING: "#1D4ED8",
    SENT: "#14663A",
    FAILED: "#B42318",
    CANCELLED: "#667085",
  };

  return (
    <main className="pf-wrap">
      <div className="pf-col" style={{ maxWidth: 860 }}>
        <p className="crumb"><Link href="/account">← {t.a_profile}</Link></p>
        {msg && <div className="form-ok">{msg}</div>}
        {err && <div className="form-err">{err}</div>}

        <section className="pf-card">
          <div className="pf-orders-head">
            <span className="bar" />
            <h2>{t.a_gift_title}</h2>
          </div>
          <p className="muted" style={{ marginTop: 0 }}>{t.a_gift_sub}</p>
        </section>

        <section className="pf-card">
          <div className="pf-orders-head">
            <span className="bar" />
            <h2>{t.a_gift_links_title}</h2>
          </div>
          {links.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>{t.a_gift_links_empty}</p>
          ) : (
            <div style={{ display: "grid", gap: 12 }}>
              {links.map((g) => {
                const tpl = giftTemplate(g.template);
                const st = linkStatus[g.status] ?? linkStatus.UNCLAIMED;
                return (
                  <div key={g.id} style={{ border: "1px solid var(--line)", borderRadius: 14, padding: "14px 16px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                      <div>
                        <b>{g.package.name}</b> <span className="muted">({g.package.game.name})</span>
                        <span
                          style={{
                            marginLeft: 8, fontSize: 12, fontWeight: 700, color: tpl.accent,
                            border: `1.5px solid ${tpl.accent}`, borderRadius: 99, padding: "2px 9px",
                          }}
                        >
                          {en ? tpl.nameEn : tpl.nameVi}
                        </span>
                        <div className="muted" style={{ fontSize: 13, marginTop: 3 }}>
                          {g.recipientName && <>→ {g.recipientName} · </>}
                          {g.sendAt && g.status === "UNCLAIMED" && (
                            <>{g.sentAt ? (en ? "Emailed" : "Đã gửi email") : (en ? "Scheduled" : "Hẹn gửi")} {g.sendAt.toLocaleString(loc)}{g.recipientEmail ? ` → ${g.recipientEmail}` : ""} · </>
                          )}
                          {fmtMoney(g.priceCents, prefs.cur, prefs.lang)} · {t.a_gift_expires} {g.expiresAt.toLocaleDateString(loc)}
                          {g.message && <> · “{g.message}”</>}
                          {g.thanksMessage && <> · {en ? "Thanks:" : "Lời cảm ơn:"} “{g.thanksMessage}”</>}
                          {g.orderId && orderCode.get(g.orderId) && (
                            <> · {t.a_gift_order} <Link href={`/account/orders/${orderCode.get(g.orderId)}`}>{orderCode.get(g.orderId)}</Link></>
                          )}
                        </div>
                      </div>
                      <span style={{ fontWeight: 700, fontSize: 13, color: st.color }}>{st.label}</span>
                    </div>
                    {g.status === "UNCLAIMED" && (
                      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginTop: 12 }}>
                        <CopyGiftLink url={`${origin}/gift/${g.token}`} copyLabel={t.a_gift_copy} copiedLabel={t.a_gift_copied} />
                        <form action={cancelGiftLinkAction}>
                          <input type="hidden" name="id" value={g.id} />
                          <button type="submit" className="btn btn-ghost btn-sm">{t.a_gift_cancel_refund}</button>
                        </form>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {pages > 1 && (
            <div className="svc-pager" style={{ marginTop: 16 }}>
              {page > 1 && <Link className="pg-btn" href={`/account/gifts?page=${page - 1}`}>‹</Link>}
              <span className="pg-btn on">{page} / {pages}</span>
              {page < pages && <Link className="pg-btn" href={`/account/gifts?page=${page + 1}`}>›</Link>}
            </div>
          )}
        </section>

        {gifts.length > 0 && (
          <section className="pf-card">
            <div className="pf-orders-head">
              <span className="bar" />
              <h2>{t.a_gift_history_title}</h2>
            </div>
            <div style={{ display: "grid", gap: 10 }}>
              {gifts.map((g) => (
                <div key={g.id} style={{ border: "1px solid var(--line)", borderRadius: 12, padding: "12px 14px", display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                  <div>
                    <b>{g.package.name}</b> <span className="muted">({g.package.game.name})</span>
                    <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>
                      → {g.recipientName} · {fmtMoney(g.package.priceCents, prefs.cur, prefs.lang)} · {t.a_gift_send_at} {g.sendAt.toLocaleString(loc)}
                      {g.message && <> · “{g.message}”</>}
                      {g.orderId && orderCode.get(g.orderId) && (
                        <> · {t.a_gift_order} <Link href={`/account/orders/${orderCode.get(g.orderId)}`}>{orderCode.get(g.orderId)}</Link></>
                      )}
                      {g.errorNote && <> · {g.errorNote}</>}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <span style={{ fontWeight: 700, fontSize: 13, color: statusColor[g.status] ?? "#667085" }}>
                      {statusLabel[g.status] ?? g.status}
                    </span>
                    {g.status === "PENDING" && (
                      <form action={cancelGiftAction}>
                        <input type="hidden" name="id" value={g.id} />
                        <button type="submit" className="btn btn-ghost btn-sm">{t.a_gift_cancel}</button>
                      </form>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
