"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Dict, Lang } from "@/lib/i18n";

export type KeyRow = { id: number; name: string; prefix: string; createdAt: string; lastUsedAt: string | null; revokedAt: string | null };

export default function KeysClient({ initial, t, lang }: { initial: KeyRow[]; t: Dict; lang: Lang }) {
  const router = useRouter();
  const loc = lang === "en" ? "en-US" : "vi-VN";
  const [keys, setKeys] = useState(initial);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [freshKey, setFreshKey] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);

  async function create() {
    setBusy(true); setErr(""); setFreshKey(null); setCopied(false);
    try {
      const res = await fetch("/api/account/keys", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
      const data = await res.json();
      if (!res.ok || !data.ok) { setErr(data.message ?? t.a_kc_create_failed); return; }
      setFreshKey(data.key as string);
      setKeys((prev) => [{ id: data.id, name, prefix: data.prefix, createdAt: new Date().toISOString(), lastUsedAt: null, revokedAt: null }, ...prev]);
      setName("");
      router.refresh();
    } catch { setErr(t.a_kc_create_failed_retry); }
    finally { setBusy(false); }
  }

  async function revoke(id: number) {
    if (!window.confirm(t.a_kc_revoke_confirm)) return;
    setBusy(true); setErr("");
    try {
      const res = await fetch("/api/account/keys", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      const data = await res.json();
      if (!res.ok || !data.ok) { setErr(t.a_kc_revoke_failed); return; }
      setKeys((prev) => prev.map((k) => (k.id === id ? { ...k, revokedAt: new Date().toISOString() } : k)));
      router.refresh();
    } catch { setErr(t.a_kc_revoke_failed_retry); }
    finally { setBusy(false); }
  }

  return (
    <div>
      <div className="crt-card" style={{ marginBottom: 18 }}>
        <h3 style={{ marginBottom: 6 }}>{t.a_kc_create_title}</h3>
        <p className="muted" style={{ marginBottom: 12 }}>{t.a_kc_create_desc}</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "stretch" }}>
          <div className="field" style={{ flex: "1 1 240px", margin: 0 }}>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t.a_kc_name_ph} maxLength={60} />
          </div>
          <button type="button" className="btn btn-primary" onClick={create} disabled={busy}>{busy ? t.a_kc_creating : t.a_kc_create_btn}</button>
        </div>
        {err && <p className="form-err" style={{ marginTop: 10 }}>{err}</p>}
        {freshKey && (
          <div style={{ marginTop: 14, background: "#FFF7E8", border: "1px solid #F2D492", borderRadius: 12, padding: "12px 14px" }}>
            <p style={{ fontWeight: 700, marginBottom: 6 }}>{t.a_kc_fresh_title}</p>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <code style={{ background: "#fff", border: "1px solid #EAD9AC", borderRadius: 8, padding: "8px 10px", fontSize: 14, wordBreak: "break-all" }}>{freshKey}</code>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => { navigator.clipboard?.writeText(freshKey).catch(() => null); setCopied(true); }}>{copied ? t.a_kc_copied : t.a_kc_copy}</button>
            </div>
            <p className="muted" style={{ marginTop: 8 }}>{t.a_kc_secret_note}</p>
          </div>
        )}
      </div>

      <div className="crt-card">
        <h3 style={{ marginBottom: 10 }}>{t.a_kc_yours.replace("{n}", String(keys.length))}</h3>
        {keys.length === 0 ? <p className="muted">{t.a_kc_empty}</p> : keys.map((k) => (
          <div key={k.id} className="key-row">
            <div className="key-main">
              <div className="key-name">
                <strong>{k.name || t.a_kc_unnamed}</strong>
                {k.revokedAt ? <span className="crt-badge red">{t.a_kc_revoked}</span> : <span className="crt-badge green">{t.a_kc_active}</span>}
              </div>
              <code className="key-prefix">{k.prefix}••••••••••</code>
              <p className="key-meta">
                {t.a_kc_created} {new Date(k.createdAt).toLocaleDateString(loc)}
                {k.lastUsedAt
                  ? ` · ${t.a_kc_last_used} ${new Date(k.lastUsedAt).toLocaleString(loc, { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" })}`
                  : ` · ${t.a_kc_never_used}`}
              </p>
            </div>
            {!k.revokedAt && <button type="button" className="btn btn-danger btn-sm" onClick={() => revoke(k.id)} disabled={busy}>{t.a_kc_revoke}</button>}
          </div>
        ))}
      </div>
    </div>
  );
}
