import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { fmtMoney } from "@/lib/moneyfmt";
import { getPrefs } from "@/lib/prefs";
import { dict } from "@/lib/i18n";
import { purchaseStats } from "@/lib/purchase-stats";

export const dynamic = "force-dynamic";

export default async function PurchaseStatsPage() {
  const user = await requireUser();
  const prefs = await getPrefs();
  const t = dict(prefs.lang);
  const loc = prefs.lang === "en" ? "en-US" : "vi-VN";
  const stats = await purchaseStats(user.id);
  const money = (c: number) => fmtMoney(c, prefs.cur, prefs.lang);

  return (
    <main className="pf-wrap">
      <div className="pf-col">
        <p className="crumb"><Link href="/account">← {t.a_profile}</Link></p>
        <section className="pf-card">
          <div className="pf-orders-head">
            <span className="bar" />
            <h2>{t.a_stats_title}</h2>
          </div>
          <div className="crt-stats" style={{ margin: 0 }}>
            <div className="crt-stat"><span className="k">{t.a_stats_total_spent}</span><div className="v">{money(stats.totalSpentCents)}</div></div>
            <div className="crt-stat"><span className="k">{t.a_stats_total_orders}</span><div className="v">{stats.totalOrders.toLocaleString(loc)}</div></div>
            <div className="crt-stat"><span className="k">{t.a_stats_games}</span><div className="v">{stats.gamesCount.toLocaleString(loc)}</div></div>
          </div>
          <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>{t.a_stats_note}</p>
        </section>

        {stats.totalOrders === 0 ? (
          <section className="pf-card">
            <p className="muted" style={{ margin: 0 }}>{t.a_stats_empty}</p>
          </section>
        ) : (
          <>
            <section className="pf-card">
              <div className="pf-orders-head">
                <span className="bar" />
                <h2>{t.a_stats_by_game}</h2>
              </div>
              <div style={{ display: "flex", flexDirection: "column" }}>
                {stats.byGame.map((g) => (
                  <Link key={g.gameId} href={g.slug ? `/game/${g.slug}` : "#"} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 4px", borderBottom: "1px solid #EEF1F6" }}>
                    {g.cover ? <img src={g.cover} alt="" style={{ width: 42, height: 42, borderRadius: 9, objectFit: "cover", flex: "none" }} referrerPolicy="no-referrer" /> : null}
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <b style={{ display: "block", fontSize: 14.5 }}>{g.name}</b>
                      <span className="muted" style={{ fontSize: 13 }}>{g.orders} {t.a_stats_orders_col.toLowerCase()} · {t.a_stats_last_col}: {g.lastAt ? g.lastAt.toLocaleDateString(loc) : "—"}</span>
                    </span>
                    <b>{money(g.spentCents)}</b>
                  </Link>
                ))}
              </div>
            </section>

            {stats.topPackages.length > 0 && (
              <section className="pf-card">
                <div className="pf-orders-head">
                  <span className="bar" />
                  <h2>{t.a_stats_top_packages}</h2>
                </div>
                <div style={{ display: "flex", flexDirection: "column" }}>
                  {stats.topPackages.map((p) => (
                    <Link key={p.packageId} href={p.gameSlug ? `/game/${p.gameSlug}` : "#"} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 4px", borderBottom: "1px solid #EEF1F6" }}>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <b style={{ display: "block", fontSize: 14.5 }}>{p.packageName}</b>
                        <span className="muted" style={{ fontSize: 13 }}>{p.gameName}</span>
                      </span>
                      <span className="badge gray">{p.times} {t.a_stats_times} · ×{p.qty}</span>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        <p style={{ margin: "4px 0 0" }}>
          <Link className="btn btn-primary" href="/account/orders">{t.a_stats_view_orders}</Link>
        </p>
      </div>
    </main>
  );
}
