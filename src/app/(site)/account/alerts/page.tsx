import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getPrefs } from "@/lib/prefs";
import { dict } from "@/lib/i18n";
import { fmtMoney } from "@/lib/moneyfmt";
import { deletePriceAlertAction, reactivatePriceAlertAction, removeGameNotifyAction } from "../engage-actions";

export const dynamic = "force-dynamic";

export default async function PriceAlertsPage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  const user = await requireUser();
  const prefs = await getPrefs();
  const t = dict(prefs.lang);
  const loc = prefs.lang === "en" ? "en-US" : "vi-VN";
  const { msg, err } = await searchParams;
  const alerts = await prisma.priceAlert.findMany({
    where: { userId: user.id },
    orderBy: [{ active: "desc" }, { createdAt: "desc" }],
    include: { package: { select: { id: true, name: true, priceCents: true, active: true, game: { select: { name: true, slug: true } } } } },
  });
  const gameSubs = await prisma.gameNotifySub.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: { game: { select: { name: true, slug: true, cover: true } } },
  });

  return (
    <main className="bsx">
      <div className="container" style={{ maxWidth: 880, paddingTop: 28, paddingBottom: 52 }}>
        <h1 style={{ fontSize: 24, marginBottom: 14 }}>{t.a_menu_alerts}</h1>
        {msg && <div className="form-ok" style={{ marginBottom: 12 }}>{msg}</div>}
        {err && <div className="form-err" style={{ marginBottom: 12 }}>{err}</div>}
        {gameSubs.length > 0 && (
          <>
            <h2 style={{ fontSize: 18, marginBottom: 8 }}>{t.a_al_games_title}</h2>
            <p className="muted" style={{ marginBottom: 10 }}>{t.a_al_games_desc}</p>
            <div className="crt-card" style={{ marginBottom: 20 }}>
              {gameSubs.map((s) => (
                <div key={s.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "10px 0", borderTop: "1px solid #EEF3F9", flexWrap: "wrap" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    {s.game.cover ? <img src={s.game.cover} alt="" style={{ width: 38, height: 38, borderRadius: 9, objectFit: "cover" }} referrerPolicy="no-referrer" /> : null}
                    <Link href={`/game/${s.game.slug}`}><strong>{s.game.name}</strong></Link>
                  </div>
                  <form action={removeGameNotifyAction}>
                    <input type="hidden" name="id" value={s.id} />
                    <button className="btn btn-outline btn-sm" type="submit">{t.a_al_unsubscribe}</button>
                  </form>
                </div>
              ))}
            </div>
          </>
        )}
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>{t.a_al_pkg_title}</h2>
        <p className="muted" style={{ marginBottom: 14 }}>{t.a_al_pkg_desc}</p>
        {alerts.length === 0 ? (
          <div className="crt-card" style={{ textAlign: "center", padding: "30px 20px" }}>
            <p className="muted">{t.a_al_empty}</p>
          </div>
        ) : (
          <div className="crt-card">
            {alerts.map((a) => (
              <div key={a.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "10px 0", borderTop: "1px solid #EEF3F9", flexWrap: "wrap" }}>
                <div>
                  <Link href={`/game/${a.package.game.slug}?pkg=${a.package.id}`}><strong>{a.package.name}</strong></Link>
                  <br />
                  <span className="muted">
                    {a.package.game.name} · {t.a_al_price_at_set}: {fmtMoney(a.baselineCents, prefs.cur, prefs.lang)} · {t.a_al_price_now}: {fmtMoney(a.package.priceCents, prefs.cur, prefs.lang)}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  {a.active
                    ? <span className="crt-badge green">{t.a_al_watching}</span>
                    : <span className="crt-badge gray">{a.triggeredAt ? t.a_al_triggered.replace("{date}", a.triggeredAt.toLocaleDateString(loc)) : t.a_al_off}</span>}
                  {!a.active && (
                    <form action={reactivatePriceAlertAction}>
                      <input type="hidden" name="id" value={a.id} />
                      <button className="btn btn-outline btn-sm" type="submit">{t.a_al_reactivate}</button>
                    </form>
                  )}
                  <form action={deletePriceAlertAction}>
                    <input type="hidden" name="id" value={a.id} />
                    <button className="btn btn-outline btn-sm" type="submit">{t.a_al_delete}</button>
                  </form>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
