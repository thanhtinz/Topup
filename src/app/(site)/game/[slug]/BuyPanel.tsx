"use client";
import { useMemo, useState } from "react";
import { buyAction, createGiftLinkAction } from "@/app/actions";
import { GIFT_TEMPLATES } from "@/lib/gift-templates";
import { ClientRefInput } from "@/components/ClientRefInput";
import { fmtMoney, discountOf, type Cur } from "@/lib/moneyfmt";
import { normOptions } from "@/lib/fieldopts";
import { fieldLabel, fieldPlaceholder } from "@/lib/fieldlabels";
import type { GameDict } from "@/lib/i18n-parts/g";


type Pkg = { id: number; name: string; region: string; method: string; platform: string; priceCents: number; listPriceCents: number | null; imageUrl: string | null };

type PkgGroup = "currency" | "pass" | "other";
function pkgGroup(name: string): PkgGroup {
  const n = name.toLowerCase();
  if (/pass|welkin|blessing|monthly|membership|member|starlight|subscription|weekly|thẻ|tháng|tuần/.test(n)) return "pass";
  if (/\d/.test(n)) return "currency";
  return "other";
}
type Field = { key: string; label: string; required: boolean; placeholder?: string; options?: Array<{ value: string; label: string } | string> };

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

export default function BuyPanel({ slug, cover, packages, fields, methodFields, loggedIn, userPoints, pointsEnabled, pointsMaxPct, vipName, vipPct, userDiscPct, cur, lang, t, initialPkgId, initialFields, giftEnabled }: { slug: string; cover: string; packages: Pkg[]; fields: Field[]; methodFields: Record<string, Field[]>; loggedIn: boolean; userPoints: number; pointsEnabled: boolean; pointsMaxPct: number; vipName: string | null; vipPct: number; userDiscPct: number; cur: Cur; lang: string; t: GameDict; initialPkgId?: number; initialFields?: Record<string, string>; giftEnabled?: boolean }) {
  const initialPkg = initialPkgId ? packages.find((p) => p.id === initialPkgId) : undefined;
  // Nền tảng (PC/Mobile): gói được gắn nhãn từ tên bản game của nhà cung
  // cấp. Game có cả hai nền tảng thì hiện thêm một mục chọn ở đầu panel;
  // gói không nhãn = dùng chung, luôn hiện ở cả hai lựa chọn. Khi game chỉ
  // có nhãn một phía, gói không nhãn thuộc về phía còn lại (bản gốc của
  // game trên cửa hàng này).
  const taggedPC = packages.some((p) => p.platform === "PC");
  const taggedMobile = packages.some((p) => p.platform === "Mobile");
  const effPlatform = (p: Pkg): string => p.platform || (taggedPC && !taggedMobile ? "Mobile" : taggedMobile && !taggedPC ? "PC" : "");
  const hasPC = packages.some((p) => effPlatform(p) === "PC" || effPlatform(p) === "");
  const hasMobile = packages.some((p) => effPlatform(p) === "Mobile" || effPlatform(p) === "");
  const showPlatform = (taggedPC || taggedMobile) && hasPC && hasMobile;
  const platformOpts = ["Mobile", "PC"].filter((x) => (x === "PC" ? hasPC : hasMobile));
  const [platform, setPlatform] = useState<string>(initialPkg ? effPlatform(initialPkg) || "Mobile" : "Mobile");
  const activePlatform = showPlatform ? (platformOpts.includes(platform) ? platform : platformOpts[0] ?? "") : "";
  const inPlatform = (p: Pkg) => !showPlatform || effPlatform(p) === "" || effPlatform(p) === activePlatform;
  const regions = useMemo(() => Array.from(new Set(packages.filter(inPlatform).map((p) => p.region))), [packages, activePlatform, showPlatform]);
  const [region, setRegion] = useState(initialPkg?.region ?? regions[0] ?? "");
  const activeRegion = regions.includes(region) ? region : regions[0] ?? "";
  const methods = useMemo(() => Array.from(new Set(packages.filter((p) => inPlatform(p) && p.region === activeRegion).map((p) => p.method))), [packages, activeRegion, activePlatform, showPlatform]);
  const [method, setMethod] = useState<string>(initialPkg?.method ?? "");
  const activeMethod = methods.includes(method) ? method : methods[0] ?? "";
  const visible = packages.filter((p) => inPlatform(p) && p.region === activeRegion && p.method === activeMethod);
  const off = showPlatform ? 1 : 0;
  const activeFields = methodFields[activeMethod]?.length ? methodFields[activeMethod] : fields;
  const groups = useMemo(() => {
    const g: Record<PkgGroup, Pkg[]> = { currency: [], pass: [], other: [] };
    for (const p of visible) g[pkgGroup(p.name)].push(p);
    return g;
  }, [visible]);
  const presentGroups = (["currency", "pass", "other"] as PkgGroup[]).filter((k) => groups[k].length > 0);
  const [tab, setTab] = useState<PkgGroup>(initialPkg ? pkgGroup(initialPkg.name) : "currency");
  const activeTab: PkgGroup = presentGroups.includes(tab) ? tab : presentGroups[0] ?? "currency";
  const shownPkgs = groups[activeTab];
  const [pkgId, setPkgId] = useState<number>(initialPkg?.id ?? 0);
  const activePkg = shownPkgs.find((p) => p.id === pkgId) ?? shownPkgs[0];
  const activeDisc = activePkg ? discountOf(activePkg.priceCents, activePkg.listPriceCents) : null;
  const [qty, setQty] = useState(1);
  const [usePts, setUsePts] = useState(false);
  const [ptsInput, setPtsInput] = useState("");
  const grossCents = (activePkg?.priceCents ?? 0) * qty;
  const vipDiscCents = vipName ? Math.floor((grossCents * vipPct) / 100) : 0;
  const userDiscCents = userDiscPct > 0 ? Math.floor(((grossCents - vipDiscCents) * userDiscPct) / 100) : 0;
  const maxUsePts = pointsEnabled ? Math.min(userPoints, Math.floor((grossCents * pointsMaxPct) / 100)) : 0;
  const ptsUsed = usePts ? Math.min(Math.max(0, parseInt(ptsInput || String(maxUsePts), 10) || 0), maxUsePts) : 0;
  const [giftMode, setGiftMode] = useState(false);
  const [giftTemplate, setGiftTemplate] = useState("birthday");

  return (
    <form action={giftMode ? createGiftLinkAction : buyAction} className="buy-layout">
        <ClientRefInput scope="buy-panel" />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="packageId" value={activePkg?.id ?? ""} />
      <div>
        {showPlatform && (
          <Section num={1} title={t.s_platform}>
            <div className="pill-row">
              {platformOpts.map((x) => (
                <button type="button" key={x} className="pill" aria-pressed={x === activePlatform} onClick={() => setPlatform(x)}>{x}</button>
              ))}
            </div>
          </Section>
        )}

        <Section num={1 + off} title={t.s1}>
          <div className="pill-row">
            {regions.map((r) => (
              <button type="button" key={r} className="pill" aria-pressed={r === activeRegion} onClick={() => setRegion(r)}>{r}</button>
            ))}
          </div>
        </Section>

        <Section num={2 + off} title={t.s2}>
          <div className="pill-row">
            {methods.map((m) => (
              <button type="button" key={m} className="pill" aria-pressed={m === activeMethod} onClick={() => setMethod(m)}>{m}</button>
            ))}
          </div>
          <p className="muted" style={{ marginTop: 10 }}>
            {activeMethod.includes("Login") ? t.method_login_note : t.method_uid_note}
          </p>
        </Section>

        <Section num={3 + off} title={t.s3}>
          {presentGroups.length > 1 && (
            <div className="pill-row tabs-row" style={{ marginBottom: 12 }}>
              {presentGroups.map((k) => (
                <button type="button" key={k} className="pill" aria-pressed={k === activeTab} onClick={() => setTab(k)}>
                  {k === "currency" ? t.tab_currency : k === "pass" ? t.tab_pass : t.tab_other} ({groups[k].length})
                </button>
              ))}
            </div>
          )}
          <div className="pkg-grid">
            {shownPkgs.map((p) => {
              const disc = discountOf(p.priceCents, p.listPriceCents);
              const selected = activePkg?.id === p.id;
              return (
                <button type="button" key={p.id} className="pkg" aria-pressed={selected} onClick={() => setPkgId(p.id)}>
                  <span className="pkg-img"><img src={p.imageUrl || cover || "/no-image.svg"} alt={p.name} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={(e) => { const t = e.currentTarget; if (cover && !t.src.endsWith(cover) && !t.src.endsWith("/no-image.svg")) t.src = cover; else if (!t.src.endsWith("/no-image.svg")) t.src = "/no-image.svg"; }} /></span>
                  <span className="pkg-info">
                    <b>{p.name}</b>
                    <span className="pkg-price">{fmtMoney(p.priceCents, cur, lang)}</span>
                    {disc && <span className="pkg-list">{fmtMoney(p.listPriceCents!, cur, lang)}</span>}
                    {disc && <span className="pkg-off">-{fmtMoney(disc.savings, cur, lang)} (-{disc.pct}%)</span>}
                  </span>
                  {selected && (
                    <span className="pkg-check" aria-hidden>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {!shownPkgs.length && <p className="muted">{t.pkg_empty}</p>}
        </Section>

        <Section num={4 + off} title={t.s4}>
          {activeFields.map((f) => (
            <div className="field" key={f.key}>
              <label htmlFor={`field_${f.key}`}>{f.key === "contact" ? t.g_contact_label : fieldLabel(f, lang)}{f.required ? " *" : ""}</label>
              {f.options?.length ? (
                <select id={`field_${f.key}`} name={`field_${f.key}`} required={f.required && !giftMode} disabled={giftMode} defaultValue={initialFields?.[f.key] ?? ""}>
                  <option value="" disabled>{t.select_placeholder}</option>
                  {normOptions(f.options).map((o) => (<option key={o.value} value={o.value}>{o.label}</option>))}
                </select>
              ) : (
                <input id={`field_${f.key}`} name={`field_${f.key}`} required={f.required && !giftMode} disabled={giftMode} defaultValue={initialFields?.[f.key] ?? ""} placeholder={f.key === "contact" ? t.contact_placeholder : fieldPlaceholder(f, lang)} />
              )}
            </div>
          ))}
          {!activeFields.length && <p className="muted">{t.no_fields}</p>}
        </Section>
      </div>

      <aside className="summary-card">
        <div className="sec-head">
          <span className="sec-num">{5 + off}</span>
          <h2>{t.s5}</h2>
        </div>
        {giftEnabled && loggedIn && (
          <div className="pill-row" style={{ marginBottom: 14 }}>
            <button type="button" className="pill" aria-pressed={!giftMode} onClick={() => setGiftMode(false)}>{t.g_gift_for_me}</button>
            <button type="button" className="pill" aria-pressed={giftMode} onClick={() => { setGiftMode(true); setQty(1); setUsePts(false); }}>{t.g_gift_for_friend}</button>
          </div>
        )}
        <div className="sum-row"><span className="muted">{t.selected_pkg}</span><b style={{ textAlign: "right" }}>{activePkg ? activePkg.name : "—"}</b></div>
        <div className="sum-row"><span className="muted">{t.region_method}</span><span>{showPlatform ? `${activePlatform} · ` : ""}{activeRegion} · {activeMethod}</span></div>
        <div className="sum-row"><span className="muted">{t.unit_price}</span><span>{activePkg ? fmtMoney(activePkg.priceCents, cur, lang) : "—"}</span></div>
        {giftMode && (
          <>
            <input type="hidden" name="template" value={giftTemplate} />
            <div className="field" style={{ marginTop: 12 }}>
              <label htmlFor="gift-recipient-name">{t.g_gift_recipient_name}</label>
              <input id="gift-recipient-name" name="recipientName" maxLength={60} placeholder={t.g_gift_recipient_name_ph} />
            </div>
            <div className="field">
              <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                {t.g_gift_template}
                <a href={`/gift/preview?template=${giftTemplate}`} target="_blank" rel="noreferrer" style={{ fontSize: 13, fontWeight: 700 }}>
                  {lang === "en" ? "Preview gift page" : "Xem trước trang quà"}
                </a>
              </label>
              <div className="gift-picker" style={{ display: "flex", gap: 10, overflowX: "auto", padding: "4px 2px 10px", scrollSnapType: "x mandatory", scrollbarWidth: "none" }}>
                {GIFT_TEMPLATES.map((tpl) => (
                  <button
                    type="button"
                    key={tpl.id}
                    onClick={() => setGiftTemplate(tpl.id)}
                    aria-pressed={giftTemplate === tpl.id}
                    title={lang === "en" ? tpl.nameEn : tpl.nameVi}
                    style={{
                      flex: "none", width: 72, scrollSnapAlign: "start", cursor: "pointer",
                      border: 0, background: "transparent", padding: 0, fontFamily: "inherit",
                    }}
                  >
                    <span
                      style={{
                        display: "block", width: 72, height: 56, borderRadius: 14,
                        background: tpl.art ? `url(${tpl.art}) center/cover` : tpl.bg,
                        border: giftTemplate === tpl.id ? `3px solid ${tpl.accent}` : "2px solid var(--line)",
                        boxShadow: giftTemplate === tpl.id ? `0 8px 18px ${tpl.accent}45` : "none",
                        boxSizing: "border-box",
                      }}
                    />
                    <span style={{ display: "block", marginTop: 5, fontSize: 12, fontWeight: giftTemplate === tpl.id ? 800 : 600, color: giftTemplate === tpl.id ? tpl.accent : "inherit", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {lang === "en" ? tpl.nameEn : tpl.nameVi}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <label htmlFor="gift-recipient-email">{lang === "en" ? "Recipient email (optional)" : "Email người nhận (tuỳ chọn)"}</label>
              <input id="gift-recipient-email" name="recipientEmail" type="email" maxLength={160} placeholder="banbe@email.com" />
            </div>
            <div className="field">
              <label htmlFor="gift-send-at">{lang === "en" ? "Schedule sending (optional)" : "Hẹn giờ gửi quà (tuỳ chọn)"}</label>
              <input id="gift-send-at" name="sendAt" type="datetime-local" />
              <p style={{ margin: "6px 0 0", fontSize: 13, opacity: 0.7 }}>
                {lang === "en"
                  ? "We will email the gift link to your friend at the scheduled time."
                  : "Đến giờ hẹn, hệ thống tự gửi link quà vào email người nhận."}
              </p>
            </div>
            <div className="field">
              <label htmlFor="gift-message">{t.g_gift_message}</label>
              <textarea id="gift-message" name="message" maxLength={300} rows={3} style={{ resize: "vertical" }} />
            </div>
          </>
        )}
        {!giftMode && (
        <>
        <div style={{ margin: "12px 0" }}>
          <label style={{ fontSize: 13, fontWeight: 600, display: "block", marginBottom: 6 }}>{t.qty}</label>
          <div className="qty-row">
            <button type="button" className="qty-btn" onClick={() => setQty(Math.max(1, qty - 1))} aria-label={t.g_decrease}>−</button>
            <input name="qty" type="number" min={1} max={10} value={qty} onChange={(e) => setQty(Math.min(10, Math.max(1, Number(e.target.value) || 1)))} style={{ width: 72, height: 40, textAlign: "center", border: "1px solid var(--line)", borderRadius: 12, fontFamily: "inherit", fontSize: 16 }} />
            <button type="button" className="qty-btn" onClick={() => setQty(Math.min(10, qty + 1))} aria-label={t.g_increase}>+</button>
          </div>
        </div>
        <div className="field">
          <label htmlFor="promo">{t.promo}</label>
          <input id="promo" name="promo" placeholder={t.promo_ph} />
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
        </>
        )}
        {activeDisc && <div className="sum-row"><span className="muted">{t.you_save}</span><span style={{ color: "#D92D20", fontWeight: 700 }}>-{fmtMoney(activeDisc.savings * qty, cur, lang)} (-{activeDisc.pct}%)</span></div>}
        {vipDiscCents > 0 && <div className="sum-row"><span className="muted">{t.g_vip_discount} {vipName} (-{vipPct}%)</span><span style={{ color: "#D92D20", fontWeight: 700 }}>-{fmtMoney(vipDiscCents, cur, lang)}</span></div>}
        {userDiscCents > 0 && <div className="sum-row"><span className="muted">{t.g_user_discount} (-{userDiscPct}%)</span><span style={{ color: "#D92D20", fontWeight: 700 }}>-{fmtMoney(userDiscCents, cur, lang)}</span></div>}
        {ptsUsed > 0 && <div className="sum-row"><span className="muted">{t.use_points} ({ptsUsed.toLocaleString(lang)} {t.points_unit})</span><span style={{ color: "#D92D20", fontWeight: 700 }}>-{fmtMoney(ptsUsed, cur, lang)}</span></div>}
        <div className="sum-row total"><span>{t.total_wallet}</span><b style={{ color: "var(--accent)", fontFamily: "var(--font-display)", fontSize: 22 }}>{activePkg ? fmtMoney(grossCents - vipDiscCents - userDiscCents - ptsUsed, cur, lang) : "—"}</b></div>
        <button className="btn btn-primary" style={{ width: "100%", marginTop: 12 }} type="submit" disabled={!activePkg}>
          {giftMode ? t.g_gift_send_btn : loggedIn ? t.buy_now : t.login_to_buy}
        </button>
        <p className="muted" style={{ marginTop: 10, fontSize: 13 }}>{giftMode ? t.g_gift_note : activeMethod.includes("Login") ? t.buy_note_login : t.buy_note}</p>
      </aside>
    </form>
  );
}
