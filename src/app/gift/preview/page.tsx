import type { Metadata } from "next";
import Link from "next/link";
import { getPrefs } from "@/lib/prefs";
import { getSettings } from "@/lib/settings";
import { giftTemplate } from "@/lib/gift-templates";
import { Motif, Deco, GiftStyles } from "../GiftScene";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function GiftPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ template?: string }>;
}) {
  const { template } = await searchParams;
  const prefs = await getPrefs();
  const en = prefs.lang === "en";
  const s = await getSettings();
  const tpl = giftTemplate(template ?? "generic");

  return (
    <main className="gift-scene" style={{ background: tpl.bg }}>
      <GiftStyles />
      <div className="gift-glow" style={{ "--ga-glow": tpl.accent + "30" } as React.CSSProperties} aria-hidden />
      <Deco tpl={tpl} />
      <div
        className="gift-card"
        style={
          {
            background: tpl.card,
            color: tpl.ink,
            "--ga": tpl.accent,
            "--gb": tpl.accent2,
            "--ga-soft": tpl.accent + "40",
            "--ga-tint": tpl.accent + "12",
            "--ga-shadow": tpl.accent + "45",
            "--gift-card-bg": tpl.card,
          } as React.CSSProperties
        }
      >
        {tpl.art && (
          <div className="gift-artwrap">
            <img className="gift-art" src={tpl.art} alt="" />
          </div>
        )}
        <div className="gift-inner" style={{ padding: tpl.art ? "30px 38px 36px" : "44px 38px 36px", textAlign: "center", position: "relative" }}>
          {!tpl.art && (
            <div className="gift-medallion">
              <Motif tpl={tpl} />
            </div>
          )}
          <h1 className="gift-headline" style={{ fontSize: 38, margin: tpl.art ? "0 0 6px" : "24px 0 6px", lineHeight: 1.14 }}>
            {en ? tpl.headlineEn : tpl.headlineVi}
          </h1>
          <div className="gift-divider" aria-hidden><i /></div>
          <p style={{ margin: "10px 0 3px", fontSize: 19 }}>
            {en ? "For" : "Gửi"} <b>{en ? "Your friend" : "Người bạn của bạn"}</b>
          </p>
          <p style={{ margin: "0 0 24px", opacity: 0.7, fontSize: 15 }}>
            {en ? "A gift from" : "Quà tặng từ"} <b style={{ color: tpl.accent }}>{en ? "You" : "Bạn"}</b>
          </p>
          <div className="gift-ticket" style={{ padding: "22px 22px 20px", marginBottom: 24 }}>
            <div style={{ textAlign: "left" }}>
              <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: ".14em", textTransform: "uppercase", color: tpl.accent }}>
                {en ? "Your gift" : "Món quà của bạn"}
              </div>
              <b style={{ fontSize: 23, lineHeight: 1.22 }}>{en ? "The pack you choose" : "Gói nạp bạn chọn"}</b>
            </div>
            <div className="gift-perf">
              <blockquote className="gift-msg" style={{ margin: 0, fontSize: 19, lineHeight: 1.65 }}>
                <span style={{ color: tpl.accent, fontSize: 34, lineHeight: 0, verticalAlign: "-10px", marginRight: 5 }}>“</span>
                {en ? "Your message will appear here." : "Lời nhắn của bạn sẽ hiện ở đây."}
                <span style={{ color: tpl.accent, fontSize: 34, lineHeight: 0, verticalAlign: "-10px", marginLeft: 5 }}>”</span>
              </blockquote>
            </div>
          </div>
          <p style={{ opacity: 0.72, margin: 0 }}>
            {en
              ? "This is a preview. Your friend will enter their game UID here to claim the pack."
              : "Đây là bản xem trước. Người nhận sẽ nhập UID game tại đây để nhận gói nạp."}
          </p>
        </div>
      </div>
      <p className="gift-brand" style={{ color: tpl.dark ? "rgba(255,255,255,.75)" : tpl.accent }}>
        <Link href="/" style={{ color: "inherit", textDecoration: "none" }}>Powered by {s.site_name || "BNT Game"}</Link>
      </p>
    </main>
  );
}
