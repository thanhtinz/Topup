import { getPrefs } from "@/lib/prefs";
import { dict } from "@/lib/i18n";

export default async function SiteLoading() {
  const prefs = await getPrefs();
  const t = dict(prefs.lang);
  return (
    <main className="bsx" aria-busy="true" aria-label={t.x_loading}>
      <div className="container" style={{ paddingTop: 28, paddingBottom: 52 }}>
        <div className="skl" style={{ height: 190, borderRadius: 20 }} />
        <div className="skl" style={{ height: 26, width: 240, margin: "28px 0 14px" }} />
        <div className="skl-grid">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i}>
              <div className="skl" style={{ aspectRatio: "1 / 1" }} />
              <div className="skl" style={{ height: 14, marginTop: 10, width: "82%" }} />
              <div className="skl" style={{ height: 12, marginTop: 7, width: "55%" }} />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
