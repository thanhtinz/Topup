"use client";
import { useState } from "react";
import { CopyCode } from "@/components/GiftcodeBits";

export default function GiftcodeCard({ codes, expired, guide, title, emptyText, guideTitle, expiredTitle, copyLabel, copiedLabel }: {
  codes: string[];
  expired: string[];
  guide: string;
  title: string;
  emptyText: string;
  guideTitle: string;
  expiredTitle: string;
  copyLabel: string;
  copiedLabel: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className="desc-card">
      <button type="button" className="desc-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <h2>{title}{codes.length ? ` (${codes.length})` : ""}</h2>
        <svg className={open ? "desc-chev open" : "desc-chev"} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && (
        <div className="desc-body">
          {codes.length ? (
            <>
              {guide ? (
                <p style={{ margin: "0 0 12px" }}><b>{guideTitle}:</b> {guide}</p>
              ) : null}
              <div className="gc-code-list" style={{ maxWidth: "none" }}>
                {codes.map((code) => (
                  <div key={code} className="gc-code-row">
                    <code>{code}</code>
                    <CopyCode code={code} copyLabel={copyLabel} copiedLabel={copiedLabel} />
                  </div>
                ))}
              </div>
              {expired.length ? (
                <>
                  <p style={{ margin: "14px 0 8px", fontWeight: 700 }}>{expiredTitle} ({expired.length})</p>
                  <div className="gc-code-list" style={{ maxWidth: "none" }}>
                    {expired.map((code) => (
                      <div key={code} className="gc-code-row off">
                        <code>{code}</code>
                        <CopyCode code={code} copyLabel={copyLabel} copiedLabel={copiedLabel} />
                      </div>
                    ))}
                  </div>
                </>
              ) : null}
            </>
          ) : (
            <p style={{ margin: 0 }}>{emptyText}</p>
          )}
        </div>
      )}
    </section>
  );
}
