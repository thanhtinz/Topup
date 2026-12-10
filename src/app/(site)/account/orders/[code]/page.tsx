import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getPrefs } from "@/lib/prefs";
import { dict, type Dict } from "@/lib/i18n";
import { fmtMoney } from "@/lib/moneyfmt";
import { ClearClientRefs } from "@/components/ClientRefInput";
import AutoReload from "@/components/AutoReload";
import { publicOrderNote } from "@/lib/orders";
import { estimateDeliveryMinutes, etaDate, isDelayed } from "@/lib/tracking";
import { createTicketAction } from "@/app/actions";

export const dynamic = "force-dynamic";

function statusLabel(t: Dict): Record<string, string> {
  return {
    PENDING: t.a_od_pending,
    PROCESSING: t.a_od_processing,
    PARTIAL: t.a_od_partial,
    DELIVERED: t.a_od_delivered,
    FAILED: t.a_od_failed,
    REFUNDED: t.a_od_refunded,
    CANCELLED: t.a_od_cancelled,
  };
}

type Step = { label: string; at: Date | null; state: "done" | "on" | "bad" | "" ; note?: string };

export default async function OrderTrackingPage({ params }: { params: Promise<{ code: string }> }) {
  const user = await requireUser();
  const prefs = await getPrefs();
  const t = dict(prefs.lang);
  const loc = prefs.lang === "en" ? "en-US" : "vi-VN";
  const STATUS_LABEL = statusLabel(t);
  const { code } = await params;
  const order = await prisma.order.findFirst({
    where: { code: { equals: code, mode: "insensitive" }, userId: user.id },
    include: { game: { select: { id: true, name: true, slug: true, cover: true } }, items: { include: { package: { select: { name: true } } } }, review: { select: { id: true } } },
  });
  if (!order) notFound();

  const active = order.status === "PENDING" || order.status === "PROCESSING" || order.status === "PARTIAL";
  const handedOff = order.items.some((i) => i.providerRef || i.fulfillProvider);
  const etaMin = active ? await estimateDeliveryMinutes(order.game.id) : 0;
  const eta = active ? etaDate(order.createdAt, etaMin) : null;
  const delayed = active && isDelayed(order.createdAt, etaMin);

  const steps: Step[] = [
    { label: t.a_od_step_paid, at: order.createdAt, state: "done", note: `${t.a_od_code} ${order.code}` },
  ];
  if (order.status === "PENDING" || order.status === "PROCESSING") {
    steps.push({ label: t.a_od_processing, at: order.updatedAt, state: handedOff ? "done" : "on", note: handedOff ? undefined : t.a_od_step_processing_note });
    steps.push({ label: t.a_od_step_delivering, at: handedOff ? order.updatedAt : null, state: handedOff ? "on" : "" });
    steps.push({ label: t.a_od_step_done, at: null, state: "" });
  } else if (order.status === "PARTIAL") {
    steps.push({ label: t.a_od_processing, at: order.updatedAt, state: "done" });
    steps.push({ label: t.a_od_step_delivering, at: order.updatedAt, state: "on", note: t.a_od_step_partial_note });
    steps.push({ label: t.a_od_step_done, at: null, state: "" });
  } else if (order.status === "DELIVERED") {
    steps.push({ label: t.a_od_processing, at: order.updatedAt, state: "done" });
    steps.push({ label: t.a_od_step_delivering, at: order.updatedAt, state: "done" });
    steps.push({ label: t.a_od_step_done, at: order.updatedAt, state: "done", note: t.a_od_step_delivered_note });
  } else if (order.status === "FAILED") {
    steps.push({ label: t.a_od_step_failed, at: order.updatedAt, state: "bad", note: t.a_od_step_failed_note });
  } else if (order.status === "REFUNDED") {
    steps.push({ label: t.a_od_step_refunded, at: order.updatedAt, state: "bad", note: t.a_od_step_refunded_note });
  } else if (order.status === "CANCELLED") {
    steps.push({ label: t.a_od_step_cancelled, at: order.updatedAt, state: "bad" });
  }

  return (
    <main className="bsx">
      <ClearClientRefs />
      {active && <AutoReload seconds={20} />}
      <div className="container" style={{ maxWidth: 760, paddingTop: 28, paddingBottom: 52 }}>
        <p style={{ marginBottom: 10 }}><Link href="/account/orders" style={{ fontWeight: 600 }}>{t.a_od_all_orders}</Link></p>
        <div style={{ display: "flex", gap: 14, alignItems: "center", marginBottom: 16, flexWrap: "wrap" }}>
          {order.game.cover ? <img src={order.game.cover} alt="" style={{ width: 56, height: 56, borderRadius: 12, objectFit: "cover" }} referrerPolicy="no-referrer" /> : null}
          <div style={{ flex: 1, minWidth: 200 }}>
            <h1 style={{ fontSize: 22 }}>{order.game.name}</h1>
            <span className="muted">{t.a_od_code} {order.code} · {order.createdAt.toLocaleString(loc)}</span>
          </div>
          <span className={`crt-badge ${order.status === "DELIVERED" ? "green" : order.status === "REFUNDED" || order.status === "FAILED" ? "red" : "amber"}`} style={{ fontSize: 13.5 }}>
            {STATUS_LABEL[order.status] ?? order.status}
          </span>
        </div>

        <div className="crt-card" style={{ marginBottom: 14 }}>
          <h3 style={{ marginBottom: 8 }}>{t.a_od_progress}</h3>
          <div className="tl">
            {steps.map((s, i) => (
              <div key={i} className={`tl-step ${s.state}`}>
                <b>{s.label}</b>
                {s.at && <span>{s.at.toLocaleString(loc)}</span>}
                {s.note && <span style={{ display: "block" }}>{s.note}</span>}
              </div>
            ))}
          </div>
          {publicOrderNote(order.note) && <p className="muted" style={{ marginTop: 4 }}>{t.a_oc_note}: {publicOrderNote(order.note)}</p>}
          {active && eta && !delayed && (
            <p style={{ marginTop: 8, fontWeight: 600 }}>{t.a_od_eta.replace("{time}", eta.toLocaleString(loc)).replace("{mins}", String(etaMin))}</p>
          )}
          {active && delayed && (
            <p style={{ marginTop: 8, fontWeight: 600, color: "#B45309" }}>{t.a_od_delayed}</p>
          )}
          {active && <p className="muted" style={{ marginTop: 4, fontSize: 13 }}>{t.a_od_autorefresh}</p>}
        </div>

        {(order.status === "FAILED" || order.status === "PARTIAL") && (
          <div className="crt-card" style={{ marginBottom: 14, borderColor: "#F3D9A4", background: "#FFFDF5" }}>
            <h3 style={{ marginBottom: 8 }}>{t.a_help_title}</h3>
            <p className="muted" style={{ marginBottom: 12 }}>{order.status === "FAILED" ? t.a_help_failed : t.a_help_partial}</p>
            <form action={createTicketAction}>
              <input type="hidden" name="orderCode" value={order.code} />
              <input type="hidden" name="subject" value={t.a_help_ticket_subject.replace("{code}", order.code)} />
              <input type="hidden" name="body" value={t.a_help_ticket_body.replace("{code}", order.code).replace("{status}", STATUS_LABEL[order.status] ?? order.status)} />
              <button className="btn btn-primary" type="submit">{t.a_help_ticket_btn}</button>
            </form>
          </div>
        )}

        <div className="crt-card" style={{ marginBottom: 14 }}>
          <h3 style={{ marginBottom: 8 }}>{t.a_prot_title}</h3>
          <p className="muted" style={{ marginBottom: 6 }}>{t.a_prot_proof}</p>
          <p className="muted" style={{ marginBottom: 6 }}>{t.a_prot_uid}</p>
          <p className="muted" style={{ marginBottom: 12 }}>{t.a_prot_refund} <Link href="/purchase-protection" style={{ fontWeight: 600 }}>{t.a_prot_policy_link}</Link></p>
          <form action={createTicketAction}>
            <input type="hidden" name="orderCode" value={order.code} />
            <input type="hidden" name="subject" value={t.a_help_ticket_subject.replace("{code}", order.code)} />
            <input type="hidden" name="body" value={t.a_help_ticket_body.replace("{code}", order.code).replace("{status}", STATUS_LABEL[order.status] ?? order.status)} />
            <button className="btn btn-outline" type="submit">{t.a_prot_dispute}</button>
          </form>
        </div>

        <div className="crt-card" style={{ marginBottom: 14 }}>
          <h3 style={{ marginBottom: 10 }}>{t.a_od_items}</h3>
          {order.items.map((it) => {
            const fields = (it.fieldsJson && typeof it.fieldsJson === "object" ? (it.fieldsJson as Record<string, string>) : {});
            return (
              <div key={it.id} style={{ padding: "8px 0", borderTop: "1px solid #EEF3F9" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                  <strong>{it.package.name} × {it.qty}</strong>
                  <span>{fmtMoney(it.priceCents * it.qty, prefs.cur, prefs.lang)}</span>
                </div>
                {Object.entries(fields).filter(([, v]) => v).map(([k, v]) => (
                  <span key={k} className="muted" style={{ display: "block", fontSize: 13.5 }}>{k}: {v}</span>
                ))}
                <span className="muted" style={{ fontSize: 13 }}>{t.a_od_item_status}: {STATUS_LABEL[it.status] ?? it.status}</span>
                {Array.isArray(it.deliveredJson) && (it.deliveredJson as unknown[]).length > 0 && (
                  <div className="gift-links">
                    <span style={{ fontSize: 13.5, fontWeight: 700 }}>{t.a_od_gift_title}</span>
                    {(it.deliveredJson as unknown[]).map((l, i) => {
                      const href = String(l);
                      // Lớp phòng thủ thứ hai ở tầng render: chỉ http(s) mới
                      // thành link bấm được, còn lại hiện dạng chữ (audit P2-12).
                      return (
                        <span key={i} className="gift-link">{/^https?:\/\//i.test(href) ? <a href={href} target="_blank" rel="noreferrer">{href}</a> : href}</span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
          <div style={{ borderTop: "1px solid #E6EDF6", marginTop: 10, paddingTop: 10, display: "flex", flexDirection: "column", gap: 4, fontSize: 14.5 }}>
            {order.discountCents > 0 && <div style={{ display: "flex", justifyContent: "space-between" }}><span className="muted">{t.a_od_discount_promo}{order.promoCode ? ` (${order.promoCode})` : ""}</span><span>-{fmtMoney(order.discountCents, prefs.cur, prefs.lang)}</span></div>}
            {order.vipDiscountCents > 0 && <div style={{ display: "flex", justifyContent: "space-between" }}><span className="muted">{t.a_od_discount_vip} {order.vipTierName ?? ""}</span><span>-{fmtMoney(order.vipDiscountCents, prefs.cur, prefs.lang)}</span></div>}
            {order.userDiscountCents > 0 && <div style={{ display: "flex", justifyContent: "space-between" }}><span className="muted">{t.a_od_discount_user}</span><span>-{fmtMoney(order.userDiscountCents, prefs.cur, prefs.lang)}</span></div>}
            {order.pointsUsed > 0 && <div style={{ display: "flex", justifyContent: "space-between" }}><span className="muted">{t.a_od_use_points}</span><span>-{fmtMoney(order.pointsUsed, prefs.cur, prefs.lang)}</span></div>}
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800, fontSize: 16 }}><span>{t.a_od_total}</span><span>{fmtMoney(order.totalCents, prefs.cur, prefs.lang)}</span></div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link className="btn btn-primary" href={`/game/${order.game.slug}?quick=1`}>{t.a_od_reorder}</Link>
          {order.status === "DELIVERED" && !order.review && <Link className="btn btn-outline" href={`/game/${order.game.slug}`}>{t.a_od_rate_game}</Link>}
          <Link className="btn btn-outline" href="/support">{t.a_od_support}</Link>
        </div>
      </div>
    </main>
  );
}
