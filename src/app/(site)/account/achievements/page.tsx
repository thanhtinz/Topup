import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { fmtMoney } from "@/lib/moneyfmt";
import { getPrefs } from "@/lib/prefs";
import { dict } from "@/lib/i18n";
import { getSettings } from "@/lib/settings";
import { achievementsForUser, evaluateAchievements } from "@/lib/achievements";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

const MEDAL_COLORS = ["#B45309", "#0B63E5", "#0B8457", "#7C3AED", "#C2410C", "#0E7490", "#BE185D", "#4D7C0F"];

export default async function AchievementsPage() {
  const user = await requireUser();
  const s = await getSettings();
  if (s.module_achievements === "0") notFound();
  await evaluateAchievements(user.id).catch(() => {});
  const prefs = await getPrefs();
  const t = dict(prefs.lang);
  const en = prefs.lang === "en";
  const loc = en ? "en-US" : "vi-VN";
  const list = await achievementsForUser(user.id);

  const progressText = (a: (typeof list)[number]) => {
    if (a.metric === "SPENT") return `${fmtMoney(Math.min(a.current, a.threshold), prefs.cur, prefs.lang)} / ${fmtMoney(a.threshold, prefs.cur, prefs.lang)}`;
    const unit = a.metric === "GAMES" ? t.a_ach_progress_games : t.a_ach_progress_orders;
    return `${Math.min(a.current, a.threshold).toLocaleString(loc)} / ${a.threshold.toLocaleString(loc)} ${unit}`;
  };

  return (
    <main className="pf-wrap">
      <div className="pf-col" style={{ maxWidth: 860 }}>
        <p className="crumb"><Link href="/account">← {t.a_profile}</Link></p>
        <section className="pf-card">
          <div className="pf-orders-head">
            <span className="bar" />
            <h2>{t.a_ach_title}</h2>
          </div>
          {list.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>{t.a_ach_empty}</p>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(240px,1fr))", gap: 14 }}>
              {list.map((a, i) => {
                const pct = Math.min(100, Math.round((a.current / Math.max(1, a.threshold)) * 100));
                const color = MEDAL_COLORS[i % MEDAL_COLORS.length];
                return (
                  <div key={a.id} style={{ border: "1px solid #E6EDF6", borderRadius: 16, padding: 18, opacity: a.unlocked ? 1 : 0.75, background: a.unlocked ? "#FFFDF5" : "#fff" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      {a.iconUrl ? (
                        <img src={a.iconUrl} alt="" style={{ width: 52, height: 52, borderRadius: "50%", objectFit: "cover", flex: "none", filter: a.unlocked ? "none" : "grayscale(1)" }} />
                      ) : (
                        <span style={{ width: 52, height: 52, borderRadius: "50%", flex: "none", display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 20, color: "#fff", background: a.unlocked ? color : "#B6BECB" }}>
                          {(en && a.nameEn ? a.nameEn : a.nameVi).slice(0, 1)}
                        </span>
                      )}
                      <span style={{ minWidth: 0 }}>
                        <b style={{ display: "block", fontSize: 15.5 }}>{en && a.nameEn ? a.nameEn : a.nameVi}</b>
                        {a.rewardPoints > 0 && <span className="badge gray">{t.a_ach_reward.replace("{n}", String(a.rewardPoints))}</span>}
                      </span>
                    </div>
                    <p className="muted" style={{ fontSize: 13.5, margin: "10px 0 12px", minHeight: 36 }}>{en && a.descEn ? a.descEn : a.descVi}</p>
                    {a.unlocked ? (
                      <p style={{ margin: 0, fontWeight: 700, color: "#0B8457", fontSize: 13.5 }}>{t.a_ach_unlocked_on} · {a.unlockedAt ? a.unlockedAt.toLocaleDateString(loc) : ""}</p>
                    ) : (
                      <>
                        <div style={{ height: 8, borderRadius: 99, background: "#EDF1F7", overflow: "hidden" }}>
                          <div style={{ height: "100%", width: `${pct}%`, background: "#171E2C", borderRadius: 99 }} />
                        </div>
                        <p className="muted" style={{ margin: "6px 0 0", fontSize: 13 }}>{progressText(a)}</p>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
