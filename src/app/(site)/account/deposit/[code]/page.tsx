import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fmtUSD } from "@/lib/money";
import { getSepayConfig, sepayQrUrl, parseProviderData, depositCheckout, sepayTransferContent } from "@/lib/gateways";
import { getPrefs } from "@/lib/prefs";
import { dict } from "@/lib/i18n";
import { wPart } from "@/lib/i18n-parts/w";
import { checkBntpayStatusAction, checkPaymegateStatusAction } from "../../../../actions";

export const dynamic = "force-dynamic";

const fmtVND = (n: number) => n.toLocaleString("vi-VN") + " ₫";

export default async function DepositDetail({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const user = await requireUser();
  const { code } = await params;
  const { msg, err } = await searchParams;
  const dep = await prisma.depositRequest.findFirst({ where: { code, userId: user.id } });
  if (!dep) notFound();
  const data = parseProviderData(dep.providerData);
  const checkout = depositCheckout(dep);
  const sepay = dep.method === "SEPAY" ? await getSepayConfig() : null;
  const transferContent = dep.method === "SEPAY" ? await sepayTransferContent(dep.code) : dep.code;
  const prefs = await getPrefs();
  const t = { ...dict(prefs.lang), ...wPart(prefs.lang) };
  const locale = prefs.lang === "en" ? "en-US" : "vi-VN";
  const METHOD_LABEL: Record<string, string> = { SEPAY: t.w_detail_method_sepay, BNTPAY: t.w_detail_method_bntpay, PAYMEGATE: t.w_detail_method_card, PAY402: t.w_detail_method_card };

  return (
    <main className="pf-wrap">
    <div className="pf-col">
      <p className="crumb"><Link href="/account/deposit">{t.w_back_wallet}</Link></p>
      {msg && <div className="form-ok">{msg}</div>}
      {err && <div className="form-err">{err}</div>}
      {dep.status === "PENDING" && <div className="dep-banner wait"><b>{t.w_banner_pending_t}</b> — {t.w_banner_pending_d}</div>}
      {dep.status === "APPROVED" && <div className="dep-banner ok"><b>{t.w_banner_ok_t}</b> — {t.w_banner_ok_d}</div>}
      {dep.status === "REJECTED" && <div className="dep-banner err"><b>{t.w_banner_err_t}</b>{dep.note ? ` — ${dep.note}` : ""}</div>}

      <div className="acct-card">
        <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
          <h2 style={{ margin: 0 }}>{t.w_deposit_order} {dep.code}</h2>
          <span className="muted">{METHOD_LABEL[dep.method] ?? dep.method}</span>
        </div>
        <div className="sum-row" style={{ marginTop: 10 }}><span className="muted">{t.w_amount_to_wallet}</span><b style={{ fontSize: 16 }}>{fmtUSD(dep.amountCents)}</b></div>

        {dep.status === "PENDING" && dep.method === "SEPAY" && sepay && dep.vndAmount != null && (
          <div style={{ marginTop: 8 }}>
            <div className="sum-row"><span className="muted">{t.w_bank}</span><b>{sepay.bankName || "—"}</b></div>
            <div className="sum-row"><span className="muted">{t.w_account_number}</span><b>{sepay.accountNumber}</b></div>
            <div className="sum-row"><span className="muted">{t.w_account_name}</span><b>{sepay.accountName}</b></div>
            <div className="sum-row"><span className="muted">{t.w_transfer_amount}</span><b style={{ color: "var(--accent)", fontSize: 16 }}>{fmtVND(dep.vndAmount)}</b></div>
            <div className="sum-row"><span className="muted">{t.w_transfer_content}</span><b>{transferContent}</b></div>
            {sepay.bankBin && (
              <img src={sepayQrUrl(sepay, dep.vndAmount, transferContent)} alt={t.w_qr_alt} style={{ width: 250, height: 250, objectFit: "contain", display: "block", margin: "18px auto", border: "1px solid var(--line)", borderRadius: 14 }} />
            )}
            <p className="muted" style={{ textAlign: "center" }}>{t.w_sepay_note}</p>
          </div>
        )}

        {dep.status === "PENDING" && dep.method === "BNTPAY" && (
          <div style={{ marginTop: 8 }}>
            <div className="sum-row"><span className="muted">{t.w_network}</span><b>{String(data.network ?? "")}</b></div>
            {typeof data.cryptoAmount === "string" && <div className="sum-row"><span className="muted">{t.w_usdt_to_pay}</span><b style={{ color: "var(--accent)", fontSize: 16 }}>{data.cryptoAmount} USDT</b></div>}
            {typeof data.paymentAddress === "string" && <div className="sum-row"><span className="muted">{t.w_receive_address}</span><b style={{ wordBreak: "break-all" }}>{data.paymentAddress}</b></div>}
            {typeof data.expiresAt === "string" && <div className="sum-row"><span className="muted">{t.w_expires}</span><span>{new Date(data.expiresAt).toLocaleString(locale)}</span></div>}
            {checkout.url && !checkout.expired && (
              <a className="btn btn-primary" style={{ width: "100%", marginTop: 14 }} href={`/checkout/${dep.code}`} target="_blank" rel="noreferrer">{t.w_open_bntpay}</a>
            )}
            {checkout.url && checkout.expired && <p className="muted" style={{ marginTop: 12 }}>{t.w_pop_expired}</p>}
            <form action={checkBntpayStatusAction} style={{ marginTop: 10 }}>
              <input type="hidden" name="code" value={dep.code} />
              <button className="btn btn-outline" style={{ width: "100%" }} type="submit">{t.w_check_status}</button>
            </form>
          </div>
        )}

        {dep.status === "PENDING" && dep.method === "PAYMEGATE" && (
          <div style={{ marginTop: 8 }}>
            <p className="muted">{t.w_paymegate_note}</p>
            {checkout.expiresAt && <div className="sum-row"><span className="muted">{t.w_expires}</span><span>{checkout.expiresAt.toLocaleString(locale)}</span></div>}
            {checkout.url && !checkout.expired && (
              <a className="btn btn-primary" style={{ width: "100%", marginTop: 14 }} href={`/checkout/${dep.code}`} target="_blank" rel="noreferrer">{t.w_continue_card}</a>
            )}
            {checkout.url && checkout.expired && <p className="muted" style={{ marginTop: 12 }}>{t.w_pop_expired}</p>}
            <form action={checkPaymegateStatusAction} style={{ marginTop: 10 }}>
              <input type="hidden" name="code" value={dep.code} />
              <button className="btn btn-outline" style={{ width: "100%" }} type="submit">{t.w_check_status}</button>
            </form>
          </div>
        )}
      </div>
    </div>
    </main>
  );
}
