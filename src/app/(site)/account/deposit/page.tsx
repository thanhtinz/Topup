import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fmtMoney } from "@/lib/moneyfmt";
import { getPrefs } from "@/lib/prefs";
import { getSepayConfig, getBntpayConfig, getPaymegateConfig, currentVndRate, depositCheckout } from "@/lib/gateways";
import { getSettings } from "@/lib/settings";
import { dict } from "@/lib/i18n";
import { wPart } from "@/lib/i18n-parts/w";
import DepositForm, { type WalletMethod } from "./DepositForm";
import DepositHistory, { type DepRow } from "./DepositHistory";

export const dynamic = "force-dynamic";

const TAB_KEYS = ["nap", "lichsu", "giaodich"] as const;

export default async function WalletPage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string; tab?: string }> }) {
  const user = await requireUser();
  const { msg, err, tab } = await searchParams;
  const activeTab = (TAB_KEYS as readonly string[]).includes(tab ?? "") ? (tab as (typeof TAB_KEYS)[number]) : "nap";
  const prefs = await getPrefs();
  const t = { ...dict(prefs.lang), ...wPart(prefs.lang) };
  const locale = prefs.lang === "en" ? "en-US" : "vi-VN";
  const TABS = [
    { key: "nap", label: t.w_tab_deposit },
    { key: "lichsu", label: t.w_tab_history },
    { key: "giaodich", label: t.w_tab_txns },
  ] as const;
  const METHOD_LABEL: Record<string, string> = { SEPAY: t.w_method_sepay, BNTPAY: "USDT", PAYMEGATE: t.w_method_card, PAY402: t.w_method_card };
  const KIND_LABEL: Record<string, string> = {
    deposit: t.w_kind_deposit,
    purchase: t.w_kind_purchase,
    refund: t.w_kind_refund,
    admin_adjust: t.w_kind_admin_adjust,
    bonus: t.w_kind_bonus,
  };
  const [sepay, bntpay, paymegate, rate, s] = await Promise.all([getSepayConfig(), getBntpayConfig(), getPaymegateConfig(), currentVndRate(), getSettings()]);
  const methods: WalletMethod[] = [
    ...(sepay.enabled ? [{ code: "SEPAY", tab: t.w_method_sepay }] : []),
    ...(bntpay.enabled ? [{ code: "BNTPAY", tab: "USDT" }] : []),
    ...(paymegate.enabled ? [{ code: "PAYMEGATE", tab: t.w_method_card }] : []),
  ];
  const [deposits, txns] = await Promise.all([
    activeTab === "lichsu" ? prisma.depositRequest.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 30 }) : Promise.resolve([]),
    activeTab === "giaodich" ? prisma.walletTxn.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 30 }) : Promise.resolve([]),
  ]);
  const balanceMain = fmtMoney(user.balanceCents, prefs.cur, prefs.lang);

  return (
    <main className="pf-wrap">
      <div className="pf-col">
        {msg && <div className="form-ok">{msg}</div>}
        {err && <div className="form-err">{err}</div>}

        <section className="pf-card wl-card">
          <div className="wl-badge">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path d="m9 12 2 2 4-4" /></svg>
            {t.w_secure_payment}
          </div>
          <div className="wl-title">
            {t.w_my_wallet}
            <span className="info">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></svg>
            </span>
          </div>
          <div className="wl-balance">
            <b>{balanceMain}</b>
          </div>
          <span className="wl-watermark">
            <svg width="168" height="168" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" /><path d="M3 5v14a2 2 0 0 0 2 2h16v-5" /><path d="M18 12a2 2 0 0 0 0 4h4v-4Z" /></svg>
          </span>
        </section>

        <div className="wl-tabs" role="tablist" aria-label={t.w_wallet_aria}>
          {TABS.map((tb) => (
            <Link key={tb.key} role="tab" aria-selected={activeTab === tb.key} className={`wl-tab ${activeTab === tb.key ? "on" : ""}`} href={tb.key === "nap" ? "/account/deposit" : `/account/deposit?tab=${tb.key}`}>
              {tb.label}
            </Link>
          ))}
        </div>
        <section className="wl-panel">
          {activeTab === "nap" && <DepositForm methods={methods} rate={rate} cur={prefs.cur} lang={prefs.lang} t={t} minVnd={parseInt(s.deposit_min_vnd ?? "", 10) || 130000} maxVnd={parseInt(s.deposit_max_vnd ?? "", 10) || 13000000} />}

          {activeTab === "lichsu" && (
            <DepositHistory
              emptyText={t.w_no_deposits}
              texts={{ created: t.w_pop_created, expires: t.w_expires, amount: t.w_pop_amount, continuePay: t.w_pop_continue, detail: t.w_pop_detail, detailShort: t.w_pop_detail_short, qr: t.w_pop_qr, expired: t.w_pop_expired }}
              rows={deposits.map((d): DepRow => {
                const co = depositCheckout(d);
                return {
                  code: d.code,
                  methodLabel: METHOD_LABEL[d.method] ?? d.method,
                  amountText: fmtMoney(d.amountCents, prefs.cur, prefs.lang),
                  status: d.status,
                  statusLabel: d.status === "APPROVED" ? t.w_status_credited : d.status === "REJECTED" ? t.w_status_rejected : t.w_status_pending,
                  createdText: d.createdAt.toLocaleString(locale),
                  expiresText: co.expiresAt ? co.expiresAt.toLocaleString(locale) : null,
                  expired: co.expired,
                  hasCheckout: d.status === "PENDING" && !!co.url && !co.expired,
                  isSepay: d.method === "SEPAY",
                  note: d.status === "REJECTED" ? d.note : null,
                };
              })}
            />
          )}

          {activeTab === "giaodich" && (
            <div>
              {txns.map((x) => (
                <div key={x.id} className="wl-row">
                  <div className="r-main">
                    <div className="r-title">{KIND_LABEL[x.kind.toLowerCase()] ?? x.kind}</div>
                    <div className="r-sub">{x.createdAt.toLocaleString(locale)}{x.note ? ` · ${x.note}` : ""}</div>
                  </div>
                  <div>
                    <div className="r-amt" style={{ color: x.deltaCents >= 0 ? "#177245" : "#B3261E" }}>{x.deltaCents >= 0 ? "+" : ""}{fmtMoney(x.deltaCents, prefs.cur, prefs.lang)}</div>
                    <div className="r-sub" style={{ textAlign: "right" }}>{t.w_balance_prefix} {fmtMoney(x.balanceAfter, prefs.cur, prefs.lang)}</div>
                  </div>
                </div>
              ))}
              {!txns.length && <p className="muted">{t.w_no_txns}</p>}
            </div>
          )}
        </section>

        <p style={{ textAlign: "center" }}>
          <Link href="/account" style={{ color: "var(--ink-2)", fontSize: 14.5, fontWeight: 600 }}>{t.w_back_profile}</Link>
        </p>
      </div>
    </main>
  );
}
