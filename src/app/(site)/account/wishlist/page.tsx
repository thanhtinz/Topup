import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getPrefs } from "@/lib/prefs";
import { dict } from "@/lib/i18n";
import { fmtMoney } from "@/lib/moneyfmt";
import { removeWishlistAction } from "../engage-actions";

export const dynamic = "force-dynamic";

const PER = 30;

export default async function WishlistPage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string; page?: string }> }) {
  const user = await requireUser();
  const prefs = await getPrefs();
  const t = dict(prefs.lang);
  const { msg, err, page } = await searchParams;
  const total = await prisma.wishlistItem.count({ where: { userId: user.id } });
  const pages = Math.max(1, Math.ceil(total / PER));
  const pageNum = Math.min(pages, Math.max(1, parseInt(page ?? "1", 10) || 1));
  const items = await prisma.wishlistItem.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    skip: (pageNum - 1) * PER,
    take: PER,
    include: {
      game: { select: { id: true, name: true, slug: true, cover: true } },
      package: { select: { id: true, name: true, priceCents: true, active: true, game: { select: { name: true, slug: true } } } },
    },
  });
  const pageHref = (n: number) => (n > 1 ? `/account/wishlist?page=${n}` : "/account/wishlist");
  const games = items.filter((i) => i.game);
  const pkgs = items.filter((i) => i.package);

  return (
    <main className="bsx">
      <div className="container" style={{ maxWidth: 880, paddingTop: 28, paddingBottom: 52 }}>
        <h1 style={{ fontSize: 24, marginBottom: 14 }}>{t.a_wl_title}</h1>
        {msg && <div className="form-ok" style={{ marginBottom: 12 }}>{msg}</div>}
        {err && <div className="form-err" style={{ marginBottom: 12 }}>{err}</div>}
        {items.length === 0 ? (
          <div className="crt-card" style={{ textAlign: "center", padding: "30px 20px" }}>
            <p className="muted" style={{ marginBottom: 12 }}>{t.a_wl_empty}</p>
            <Link className="btn btn-primary" href="/games">{t.a_wl_explore}</Link>
          </div>
        ) : (
          <>
            {games.length > 0 && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(150px,1fr))", gap: 12, marginBottom: 20 }}>
                {games.map((i) => (
                  <div key={i.id} className="ptn-card" style={{ padding: 12 }}>
                    <Link href={`/game/${i.game!.slug}`}>
                      {i.game!.cover ? <img src={i.game!.cover} alt="" style={{ width: "100%", borderRadius: 10, aspectRatio: "1", objectFit: "cover" }} referrerPolicy="no-referrer" /> : null}
                      <h3 style={{ fontSize: 14.5, marginTop: 8 }}>{i.game!.name}</h3>
                    </Link>
                    <form action={removeWishlistAction} style={{ marginTop: 8 }}>
                      <input type="hidden" name="id" value={i.id} />
                      <button className="btn btn-outline btn-sm" type="submit" style={{ width: "100%" }}>{t.a_wl_remove_game}</button>
                    </form>
                  </div>
                ))}
              </div>
            )}
            {pkgs.length > 0 && (
              <div className="crt-card">
                <h3 style={{ marginBottom: 10 }}>{t.a_wl_saved_pkgs}</h3>
                {pkgs.map((i) => (
                  <div key={i.id} className="mini-row" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderTop: "1px solid #EEF3F9" }}>
                    <div>
                      <Link href={`/game/${i.package!.game.slug}?pkg=${i.package!.id}`}><strong>{i.package!.name}</strong></Link>
                      <br /><span className="muted">{i.package!.game.name} · {fmtMoney(i.package!.priceCents, prefs.cur, prefs.lang)}{i.package!.active ? "" : t.a_wl_pkg_stopped}</span>
                    </div>
                    <form action={removeWishlistAction}>
                      <input type="hidden" name="id" value={i.id} />
                      <button className="btn btn-outline btn-sm" type="submit">{t.a_wl_remove_pkg}</button>
                    </form>
                  </div>
                ))}
              </div>
            )}
            {pages > 1 && (
              <nav className="svc-pager" aria-label="Pagination">
                {pageNum > 1 ? <Link className="pg-btn" href={pageHref(pageNum - 1)} aria-label={t.a_ord_prev}>‹</Link> : <span className="pg-btn off">‹</span>}
                {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                  <Link key={n} className={n === pageNum ? "pg-btn on" : "pg-btn"} href={pageHref(n)} aria-current={n === pageNum ? "page" : undefined}>{n}</Link>
                ))}
                {pageNum < pages ? <Link className="pg-btn" href={pageHref(pageNum + 1)} aria-label={t.a_ord_next}>›</Link> : <span className="pg-btn off">›</span>}
              </nav>
            )}
          </>
        )}
      </div>
    </main>
  );
}
