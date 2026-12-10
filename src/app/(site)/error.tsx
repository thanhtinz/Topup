"use client";
import { useEffect, useState } from "react";
import { dict, type Lang } from "@/lib/i18n";

export default function SiteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // Error boundary không nhận prop từ server: đọc lang từ cookie tp_lang phía client.
  const [lang, setLang] = useState<Lang>("vi");
  useEffect(() => {
    const m = document.cookie.match(/(?:^|;\s*)tp_lang=(en|vi)/);
    if (m) setLang(m[1] as Lang);
  }, []);
  const t = dict(lang);
  return (
    <main style={{ minHeight: "60vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "48px 20px" }}>
      <div style={{ textAlign: "center", maxWidth: 520 }}>
        <h1 style={{ fontSize: 24, margin: "0 0 8px" }}>{t.x_error_title}</h1>
        <p style={{ color: "#5B6B7C", lineHeight: 1.6, margin: "0 0 22px" }}>
          {t.x_error_body}
        </p>
        <p style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap", margin: 0 }}>
          <button onClick={() => reset()} style={{ background: "#171E2C", color: "#fff", padding: "11px 20px", borderRadius: 10, fontWeight: 600, border: 0, cursor: "pointer", fontSize: 15 }}>{t.x_retry}</button>
          <a href="/" style={{ background: "#EEF2F7", color: "#1F2A37", padding: "11px 20px", borderRadius: 10, fontWeight: 600, textDecoration: "none" }}>{t.x_back_home}</a>
        </p>
      </div>
    </main>
  );
}
