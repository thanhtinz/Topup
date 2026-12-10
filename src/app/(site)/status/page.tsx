import type { Metadata } from "next";
import { getSystemStatus, stateLabel, type CompState } from "@/lib/status";
import { getPrefs } from "@/lib/prefs";
import { dict } from "@/lib/i18n";
import { pPart } from "@/lib/i18n-parts/p";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const prefs = await getPrefs();
  const t = { ...dict(prefs.lang), ...pPart(prefs.lang) };
  return { title: t.p_st_meta_title, description: t.p_st_meta_desc };
}

const DOT: Record<CompState, string> = { operational: "status-ok", degraded: "status-degraded", down: "status-down", off: "status-off" };

export default async function StatusPage() {
  const prefs = await getPrefs();
  const t = { ...dict(prefs.lang), ...pPart(prefs.lang) };
  const locale = prefs.lang === "en" ? "en-US" : "vi-VN";
  const { components, incident, overall } = await getSystemStatus(prefs.lang);
  return (
    <main className="bsx">
      <div className="container" style={{ maxWidth: 760, paddingTop: 28, paddingBottom: 52 }}>
        <h1 style={{ fontSize: 26, marginBottom: 6 }}>{t.p_st_title}</h1>
        <p className="muted" style={{ marginBottom: 20 }}>{t.p_st_updated.replace("{time}", new Date().toLocaleString(locale))}</p>

        <div className="crt-card" style={{ marginBottom: 14, display: "flex", alignItems: "center", gap: 6 }}>
          <span className={`status-dot ${DOT[overall]}`} />
          <strong style={{ fontSize: 16 }}>{overall === "operational" ? t.p_st_all_ok : stateLabel(overall, prefs.lang)}</strong>
        </div>

        {incident && (
          <div className="crt-card" style={{ marginBottom: 14, borderColor: "#F3C2C0", background: "#FFF8F7" }}>
            <strong style={{ color: "#B3261E", display: "block", marginBottom: 4 }}>{incident.title}</strong>
            {incident.body && <p style={{ fontSize: 14.5, lineHeight: 1.6 }}>{incident.body}</p>}
          </div>
        )}

        <div className="crt-card">
          {components.map((c, i) => (
            <div key={c.key} style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 6, padding: "13px 0", borderTop: i === 0 ? "none" : "1px solid #EEF3F9" }}>
              <div>
                <strong style={{ fontSize: 15 }}>{c.name}</strong>
                <br />
                <span className="muted" style={{ fontSize: 13.5 }}>{c.detail}</span>
              </div>
              <span style={{ fontSize: 14, fontWeight: 600 }}>
                <span className={`status-dot ${DOT[c.state]}`} />
                {stateLabel(c.state, prefs.lang)}
              </span>
            </div>
          ))}
        </div>

        <p className="muted" style={{ marginTop: 14, fontSize: 13.5 }}>
          {t.p_st_footer}
        </p>
      </div>
    </main>
  );
}
