"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

export type DepRow = {
  code: string;
  methodLabel: string;
  amountText: string;
  status: string;
  statusLabel: string;
  createdText: string;
  expiresText: string | null;
  expired: boolean;
  hasCheckout: boolean;
  isSepay: boolean;
  note: string | null;
};

export type DepTexts = {
  created: string;
  expires: string;
  amount: string;
  continuePay: string;
  detail: string;
  detailShort: string;
  qr: string;
  expired: string;
};

export default function DepositHistory({ rows, texts, emptyText }: { rows: DepRow[]; texts: DepTexts; emptyText: string }) {
  const [sel, setSel] = useState<DepRow | null>(null);

  useEffect(() => {
    if (!sel) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSel(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sel]);

  if (!rows.length) return <p className="muted">{emptyText}</p>;

  return (
    <div>
      {rows.map((d) => (
        <div key={d.code} className="wl-row" role="button" tabIndex={0} style={{ cursor: "pointer", flexDirection: "column", alignItems: "stretch", gap: 7 }} onClick={() => setSel(d)} onKeyDown={(e) => { if (e.key === "Enter") setSel(d); }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <div style={{ flex: 1, minWidth: 0, fontWeight: 700, fontSize: 14.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              <span style={{ color: "var(--accent)" }}>{d.code}</span>
              <span style={{ fontWeight: 600 }}> · {d.methodLabel}</span>
            </div>
            <div className="r-amt">{d.amountText}</div>
          </div>
          <div className="r-sub" style={{ marginTop: 0, whiteSpace: "nowrap" }}>{d.createdText}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className={`badge ${d.status === "APPROVED" ? "green" : d.status === "REJECTED" ? "red" : ""}`} style={{ whiteSpace: "nowrap" }}>{d.statusLabel}</span>
            <Link
              href={`/account/deposit/${d.code}`}
              onClick={(e) => e.stopPropagation()}
              style={{ display: "inline-flex", alignItems: "center", height: 30, padding: "0 14px", marginLeft: "auto", border: "1px solid var(--line)", borderRadius: 999, fontSize: 13, fontWeight: 600, color: "var(--ink)", background: "var(--surface)", whiteSpace: "nowrap", textDecoration: "none" }}
            >{texts.detailShort}</Link>
          </div>
        </div>
      ))}

      {sel && (
        <div className="modal-backdrop" onClick={() => setSel(null)}>
          <div className="modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <b>{sel.code}</b>
              <button type="button" className="modal-x" aria-label="Close" onClick={() => setSel(null)}>×</button>
            </div>
            <div className="sum-row"><span className="muted">{sel.methodLabel}</span><span className={`badge ${sel.status === "APPROVED" ? "green" : sel.status === "REJECTED" ? "red" : ""}`}>{sel.statusLabel}</span></div>
            <div className="sum-row"><span className="muted">{texts.amount}</span><b>{sel.amountText}</b></div>
            <div className="sum-row"><span className="muted">{texts.created}</span><span>{sel.createdText}</span></div>
            {sel.expiresText && <div className="sum-row"><span className="muted">{texts.expires}</span><span>{sel.expiresText}</span></div>}
            {sel.note && <div className="sum-row"><span className="muted">—</span><span>{sel.note}</span></div>}
            {sel.status === "PENDING" && sel.expired && <p className="muted" style={{ marginTop: 10 }}>{texts.expired}</p>}
            <div style={{ display: "grid", gap: 10, marginTop: 16 }}>
              {sel.hasCheckout && (
                <a className="btn btn-primary" style={{ width: "100%" }} href={`/checkout/${sel.code}`} target="_blank" rel="noreferrer">{texts.continuePay}</a>
              )}
              {sel.status === "PENDING" && sel.isSepay && (
                <Link className="btn btn-primary" style={{ width: "100%" }} href={`/account/deposit/${sel.code}`}>{texts.qr}</Link>
              )}
              <Link className="btn btn-outline" style={{ width: "100%" }} href={`/account/deposit/${sel.code}`}>{texts.detail}</Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
