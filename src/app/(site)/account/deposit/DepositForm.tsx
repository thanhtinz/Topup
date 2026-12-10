"use client";
import { useState } from "react";
import { createDepositAction } from "../../../actions";
import { fmtMoney, type Cur } from "@/lib/moneyfmt";
import type { WDict } from "@/lib/i18n-parts/w";

export type WalletMethod = { code: string; tab: string };

const fmtVND = (n: number) => "₫" + n.toLocaleString("vi-VN");
const USD_CHIPS = [10, 20, 50, 100, 200, 500];
const MIN_USD = 10;
const MAX_USD = 5000;

export default function DepositForm({ methods, rate, cur, lang, t, minVnd = 130000, maxVnd = 13000000 }: { methods: WalletMethod[]; rate: number; cur: Cur; lang: string; t: WDict; minVnd?: number; maxVnd?: number }) {
  const CHIPS = [minVnd, minVnd * 2, minVnd * 5, minVnd * 10, minVnd * 20].filter((v) => v <= maxVnd);
  const [method, setMethod] = useState(methods[0]?.code ?? "");
  const [vnd, setVnd] = useState(String(minVnd * 2));
  const [usd, setUsd] = useState("20");
  const isVnd = method === "SEPAY";
  const vndNum = parseInt(vnd.replace(/\D/g, ""), 10) || 0;
  const usdNum = Number(usd.replace(/[^0-9.]/g, "")) || 0;
  const approxUsd = isVnd ? (rate > 0 && vndNum > 0 ? vndNum / rate : 0) : usdNum;
  if (!methods.length) {
    return <div className="wl-notice">{t.w_maintenance}</div>;
  }
  return (
    <form action={createDepositAction}>
      <div className="wl-methods" role="tablist" aria-label={t.w_methods_aria}>
        {methods.map((m) => (
          <button key={m.code} type="button" role="tab" aria-selected={method === m.code} className={`wl-method ${method === m.code ? "on" : ""}`} onClick={() => setMethod(m.code)}>
            {m.tab}
          </button>
        ))}
      </div>
      {isVnd ? (
        <>
          <div className="wl-amounts">
            {CHIPS.map((v) => (
              <button key={v} type="button" className={`wl-amt ${vndNum === v ? "on" : ""}`} onClick={() => setVnd(String(v))}>
                {fmtVND(v)}
              </button>
            ))}
          </div>
          <div className="wl-label">{t.w_custom_amount}</div>
          <input className="wl-input" name="amountVnd" inputMode="numeric" placeholder={`${minVnd} – ${maxVnd}`} value={vnd} onChange={(e) => setVnd(e.target.value.replace(/[^\d]/g, ""))} required aria-label={t.w_amount_aria} />
        </>
      ) : (
        <>
          <div className="wl-amounts">
            {USD_CHIPS.map((v) => (
              <button key={v} type="button" className={`wl-amt ${usdNum === v ? "on" : ""}`} onClick={() => setUsd(String(v))}>
                ${v}
              </button>
            ))}
          </div>
          <div className="wl-label">{t.w_custom_amount_usd}</div>
          <input className="wl-input" name="amount" inputMode="decimal" placeholder={`${MIN_USD} – ${MAX_USD}`} value={usd} onChange={(e) => setUsd(e.target.value.replace(/[^0-9.]/g, ""))} required aria-label={t.w_amount_usd_aria} />
        </>
      )}
      {approxUsd > 0 && <div className="wl-approx">≈ {fmtMoney(Math.round(approxUsd * 100), cur, lang)} {t.w_will_credit}</div>}
      <input type="hidden" name="method" value={method} />
      <button className="wl-cta" type="submit">
        {method === "PAYMEGATE" ? (
          <>
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></svg>
            {t.w_pay_card}
          </>
        ) : method === "BNTPAY" ? (
          <>
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="M12 6v12M9 9.5c0-1 1.3-1.5 3-1.5s3 .5 3 1.5-1 1.6-3 2-3 1-3 2 1.3 1.5 3 1.5 3-.5 3-1.5" /></svg>
            {t.w_pay_usdt}
          </>
        ) : (
          <>
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 21h18" /><path d="M5 18v-7M9.5 18v-7M14.5 18v-7M19 18v-7" /><path d="m12 3 9 5H3l9-5Z" /></svg>
            {t.w_pay_bank}
          </>
        )}
      </button>
    </form>
  );
}
