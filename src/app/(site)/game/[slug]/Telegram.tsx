"use client";
import { useMemo, useState } from "react";
import { buyTelegramAction } from "@/app/actions";
import { ClientRefInput } from "@/components/ClientRefInput";
import { fmtMoney, type Cur } from "@/lib/moneyfmt";
import type { TelegramPackageView } from "@/lib/telegram";
import type { GameDict } from "@/lib/i18n-parts/g";

function Section({ num, title, children }: { num: number; title: string; children: React.ReactNode }) {
  return (
    <section className="sec-card">
      <div className="sec-head">
        <span className="sec-num">{num}</span>
        <h2>{title}</h2>
      </div>
      {children}
    </section>
  );
}

export default function Telegram({
  stars,
  premium,
  loggedIn,
  balanceCents,
  userPoints,
  pointsEnabled,
  pointsMaxPct,
  vipName,
  vipPct,
  userDiscPct,
  cur,
  lang,
  t,
}: {
  stars: TelegramPackageView[];
  premium: TelegramPackageView[];
  loggedIn: boolean;
  balanceCents: number;
  userPoints: number;
  pointsEnabled: boolean;
  pointsMaxPct: number;
  vipName: string | null;
  vipPct: number;
  userDiscPct: number;
  cur: Cur;
  lang: string;
  t: GameDict;
}) {
  const [tab, setTab] = useState<"stars" | "premium">(stars.length ? "stars" : "premium");
  const shown = tab === "stars" ? stars : premium;
  const [pkgId, setPkgId] = useState<number>(0);
  const activePkg = shown.find((p) => p.id === pkgId) ?? shown[0];
  const [qty, setQty] = useState(1);
  const maxQty = tab === "premium" ? 5 : 10;
  const qtySafe = Math.min(maxQty, Math.max(1, qty || 1));
  const [usePts, setUsePts] = useState(false);
  const [ptsInput, setPtsInput] = useState("");

  const grossCents = useMemo(() => {
    if (!activePkg) return 0;
    return activePkg.priceCents * qtySafe;
  }, [activePkg, qtySafe]);
  const vipDiscCents = vipName ? Math.floor((grossCents * vipPct) / 100) : 0;
  const userDiscCents = userDiscPct > 0 ? Math.floor(((grossCents - vipDiscCents) * userDiscPct) / 100) : 0;
  const maxUsePts = pointsEnabled ? Math.min(userPoints, Math.floor((grossCents * pointsMaxPct) / 100)) : 0;
  const ptsUsed = usePts ? Math.min(Math.max(0, parseInt(ptsInput || String(maxUsePts), 10) || 0), maxUsePts) : 0;
  const totalCents = grossCents - vipDiscCents - userDiscCents - ptsUsed;

  return (
    <form action={buyTelegramAction} className="buy-layout">
        <ClientRefInput scope="telegram" />
      <input type="hidden" name="kind" value={tab} />
      <input type="hidden" name="itemKey" value={activePkg?.itemKey ?? ""} />
      <div>
        <Section num={1} title={t.g_tg_s1}>
          <div className="pill-row tabs-row">
            <button type="button" className="pill" aria-pressed={tab === "stars"} onClick={() => { setTab("stars"); setQty(1); }} disabled={!stars.length}>{t.g_tg_tab_stars} ({stars.length})</button>
            <button type="button" className="pill" aria-pressed={tab === "premium"} onClick={() => { setTab("premium"); setQty(1); }} disabled={!premium.length}>{t.g_tg_tab_premium} ({premium.length})</button>
          </div>
        </Section>

        <Section num={2} title={t.g_tg_s2}>
          <div className="tg-list">
            {shown.map((p) => {
              const selected = activePkg?.id === p.id;
              return (
                <button type="button" key={p.id} className="tg-row" aria-pressed={selected} onClick={() => { setPkgId(p.id); setQty(1); }}>
                  <span className="tg-check" aria-hidden>
                    {selected && (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                    )}
                  </span>
                  <span className="tg-row-name">{p.name}</span>
                  <span className="tg-row-price">{fmtMoney(p.priceCents, cur, lang)}</span>
                </button>
              );
            })}
          </div>
          {!shown.length && <p className="muted">{t.g_tg_empty}</p>}
        </Section>

        <Section num={3} title={t.g_tg_s3}>
          <div className="field">
            <label htmlFor="tg_username">{t.g_tg_username} *</label>
            <input id="tg_username" name="username" required placeholder={t.g_tg_username_ph} autoComplete="off" />
          </div>
          <p className="muted" style={{ marginTop: 6 }}>{t.g_tg_username_note}</p>
        </Section>
      </div>

      <aside className="summary-card">
        <div className="sec-head">
          <span className="sec-num">4</span>
          <h2>{t.g_tg_s4}</h2>
        </div>
        <div className="sum-row"><span className="muted">{t.selected_pkg}</span><b style={{ textAlign: "right" }}>{activePkg ? activePkg.name : "—"}</b></div>
        <div className="sum-row"><span className="muted">{t.unit_price}</span><span>{activePkg ? fmtMoney(activePkg.priceCents, cur, lang) : "—"}</span></div>
        <div style={{ margin: "12px 0" }}>
          <label style={{ fontSize: 13, fontWeight: 600, display: "block", marginBottom: 6 }}>{tab === "premium" ? t.g_quantity : t.g_tg_qty_packs}</label>
          <div className="qty-row">
            <button type="button" className="qty-btn" onClick={() => setQty(Math.max(1, qtySafe - 1))} aria-label={t.g_decrease}>−</button>
            <input name="quantity" type="number" min={1} max={maxQty} value={qty} onChange={(e) => setQty(Math.min(maxQty, Math.max(1, Number(e.target.value) || 1)))} style={{ width: 84, height: 40, textAlign: "center", border: "1px solid var(--line)", borderRadius: 12, fontFamily: "inherit", fontSize: 15 }} />
            <button type="button" className="qty-btn" onClick={() => setQty(Math.min(maxQty, qtySafe + 1))} aria-label={t.g_increase}>+</button>
          </div>
        </div>
        <div className="field" style={{ marginBottom: 12 }}>
          <label htmlFor="tg-promo">{t.promo}</label>
          <input id="tg-promo" name="promo" placeholder={t.promo_ph} />
        </div>
        {pointsEnabled && loggedIn && userPoints > 0 && (
          <div style={{ border: "1px solid var(--line)", borderRadius: 12, padding: "11px 13px", marginBottom: 14, background: "#FFFBF5" }}>
            <label style={{ display: "flex", alignItems: "center", gap: 9, cursor: "pointer", fontSize: 14, fontWeight: 600 }}>
              <input type="checkbox" checked={usePts} onChange={(e) => setUsePts(e.target.checked)} style={{ width: 18, height: 18, accentColor: "var(--accent)" }} />
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#D97706" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="m12 7 1.8 3.6 4 .6-2.9 2.8 1 3.9-3.9-2-3.9 2 1-3.9L6.2 11.2l4-.6L12 7Z" /></svg>
              {t.use_points} — {t.your_points}: {userPoints.toLocaleString(lang)} {t.points_unit}
            </label>
            {usePts && (
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10 }}>
                <input type="number" min={0} max={maxUsePts} value={ptsInput} placeholder={String(maxUsePts)} onChange={(e) => setPtsInput(e.target.value)} style={{ width: 110, height: 38, border: "1px solid var(--line)", borderRadius: 10, padding: "0 10px", fontFamily: "inherit", fontSize: 14 }} aria-label={t.use_points} />
                <span className="muted" style={{ fontSize: 12.5 }}>{t.points_cap} {pointsMaxPct}% {t.points_per_order} (= {fmtMoney(maxUsePts, cur, lang)})</span>
              </div>
            )}
            <input type="hidden" name="usePoints" value={ptsUsed} />
          </div>
        )}
        {vipDiscCents > 0 && <div className="sum-row"><span className="muted">{t.g_vip_discount} {vipName} (-{vipPct}%)</span><span style={{ color: "#D92D20", fontWeight: 700 }}>-{fmtMoney(vipDiscCents, cur, lang)}</span></div>}
        {userDiscCents > 0 && <div className="sum-row"><span className="muted">{t.g_user_discount} (-{userDiscPct}%)</span><span style={{ color: "#D92D20", fontWeight: 700 }}>-{fmtMoney(userDiscCents, cur, lang)}</span></div>}
        {ptsUsed > 0 && <div className="sum-row"><span className="muted">{t.use_points} ({ptsUsed.toLocaleString(lang)} {t.points_unit})</span><span style={{ color: "#D92D20", fontWeight: 700 }}>-{fmtMoney(ptsUsed, cur, lang)}</span></div>}
        {loggedIn && <div className="sum-row"><span className="muted">{t.g_balance}</span><span>{fmtMoney(balanceCents, cur, lang)}</span></div>}
        <div className="sum-row total"><span>{t.g_total_deduct}</span><b style={{ color: "var(--accent)", fontFamily: "var(--font-display)", fontSize: 22 }}>{activePkg ? fmtMoney(totalCents, cur, lang) : "—"}</b></div>
        <button className="btn btn-primary" style={{ width: "100%", marginTop: 12 }} type="submit" disabled={!activePkg}>
          {loggedIn ? t.g_tg_buy : t.login_to_buy}
        </button>
        <p className="muted" style={{ marginTop: 10, fontSize: 13 }}>{t.g_tg_note}</p>
      </aside>
    </form>
  );
}
