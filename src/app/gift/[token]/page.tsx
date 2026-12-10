import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { getPrefs } from "@/lib/prefs";
import { getSettings } from "@/lib/settings";
import { giftTemplate, type GiftTemplate } from "@/lib/gift-templates";
import { claimGiftAction, giftThanksAction } from "@/app/actions";
import { Motif, Deco, GiftStyles } from "../GiftScene";
import { fieldLabel, fieldPlaceholder } from "@/lib/fieldlabels";
import { normOptions } from "@/lib/fieldopts";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const gift = /^[A-Za-z0-9_-]{16,64}$/.test(token)
    ? await prisma.giftLink.findUnique({
        where: { token },
        select: { template: true, recipientName: true, message: true, user: { select: { name: true } } },
      }).catch(() => null)
    : null;
  const tpl = giftTemplate(gift?.template ?? "generic");
  const title = gift?.recipientName ? `${tpl.headlineVi} — Gửi ${gift.recipientName}` : tpl.headlineVi;
  const description = gift?.message || (gift ? `Quà tặng từ ${gift.user.name}` : "Bạn có một món quà đang chờ");
  const image = tpl.art ? `https://bntgame.com${tpl.art}` : undefined;
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, type: "website", images: image ? [{ url: image, width: 1200, height: 630 }] : undefined },
    twitter: { card: "summary_large_image", title, description, images: image ? [image] : undefined },
  };
}

export default async function GiftClaimPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ done?: string; err?: string; label?: string; thanked?: string }>;
}) {
  const { token } = await params;
  const { done, err, label, thanked } = await searchParams;
  const prefs = await getPrefs();
  const en = prefs.lang === "en";
  const s = await getSettings();

  const gift = /^[A-Za-z0-9_-]{16,64}$/.test(token)
    ? await prisma.giftLink.findUnique({
        where: { token },
        include: {
          user: { select: { name: true } },
          package: { include: { game: true } },
        },
      })
    : null;

  const tpl = giftTemplate(gift?.template ?? "generic");
  const sender = gift?.user.name?.trim() || (en ? "A friend" : "Một người bạn");
  const expired = gift ? gift.status === "EXPIRED" || (gift.status === "UNCLAIMED" && gift.expiresAt <= new Date()) : false;
  const claimed = gift?.status === "CLAIMED" || done === "1";
  const cancelled = gift?.status === "CANCELLED";
  const notYet = !!gift?.sendAt && gift.sendAt > new Date() && gift.status === "UNCLAIMED";

  const mfMap = (gift?.package.game.methodFieldsJson as Record<string, Array<{ key: string; label: string; required: boolean; placeholder?: string; options?: Array<{ value: string; label: string } | string> }>> | null) ?? {};
  const fields =
    gift && gift.package.method && mfMap[gift.package.method]?.length
      ? mfMap[gift.package.method]
      : ((gift?.package.game.fieldsJson as Array<{ key: string; label: string; required: boolean; placeholder?: string; options?: Array<{ value: string; label: string } | string> }> | null) ?? []);

  const errText =
    err === "MISSING_FIELD"
      ? en
        ? `Please fill in: ${label ?? ""}`
        : `Vui lòng nhập: ${label ?? ""}`
      : err === "FAILED_RETRY"
        ? en
          ? "Delivery failed — your UID may be incorrect. Please check it and try again."
          : "Giao quà thất bại — UID có thể chưa đúng. Kiểm tra lại rồi thử lần nữa nhé."
        : err === "FAILED_REFUNDED"
          ? en
            ? "This gift could not be delivered and was refunded to the sender."
            : "Quà này không giao được và đã được hoàn tiền cho người gửi."
          : err === "CLAIMED"
            ? en
              ? "This gift has already been claimed."
              : "Quà này đã được nhận rồi."
            : err === "EXPIRED"
              ? en
                ? "This gift link has expired."
                : "Link quà tặng này đã hết hạn."
              : err === "CANCELLED"
                ? en
                  ? "This gift was cancelled by the sender."
                  : "Quà này đã bị người gửi huỷ."
                : null;

  return (
    <main className="gift-scene" style={{ background: tpl.bg }}>
      <GiftStyles />
      <div
        className="gift-glow"
        style={{ "--ga-glow": tpl.accent + "30" } as React.CSSProperties}
        aria-hidden
      />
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
        {!tpl.art && (
        <svg className="gift-bow" width="92" height="54" viewBox="0 0 92 54" aria-hidden>
          <path d="M46 27C34 8 12 4 8 16c-3.4 10.2 12 16 38 11Z" fill={tpl.accent} />
          <path d="M46 27c12-19 34-23 38-11 3.4 10.2-12 16-38 11Z" fill={tpl.accent2} />
          <path d="M42 32l-7 18 9-4 4 7 3-19Z" fill={tpl.accent} opacity="0.85" />
          <path d="M50 32l7 18-9-4-4 7-3-19Z" fill={tpl.accent2} opacity="0.85" />
          <circle cx="46" cy="27" r="8" fill={tpl.accent} stroke="#fff" strokeWidth="2.5" />
        </svg>
        )}
        {tpl.art && (
          <div className="gift-artwrap">
            <img className="gift-art" src={tpl.art} alt="" />
          </div>
        )}
        {!tpl.art && <div className="gift-frame" aria-hidden />}
        <div className="gift-inner" style={{ padding: tpl.art ? "30px 38px 36px" : "44px 38px 36px", textAlign: "center", position: "relative" }}>
          {!tpl.art && (
            <div className="gift-medallion">
              <Motif tpl={tpl} />
            </div>
          )}
          {!gift ? (
            <>
              <h1 className="gift-headline" style={{ fontSize: 32, margin: tpl.art ? "0 0 8px" : "24px 0 8px" }}>{en ? "Gift not found" : "Không tìm thấy quà tặng"}</h1>
              <p style={{ opacity: 0.72, margin: 0 }}>{en ? "This gift link is invalid or no longer exists." : "Link quà tặng này không hợp lệ hoặc không còn tồn tại."}</p>
            </>
          ) : (
            <>
              <h1 className="gift-headline" style={{ fontSize: 38, margin: tpl.art ? "0 0 6px" : "24px 0 6px", lineHeight: 1.14 }}>
                {en ? tpl.headlineEn : tpl.headlineVi}
              </h1>
              <div className="gift-divider" aria-hidden><i /></div>
              {gift.recipientName && (
                <p style={{ margin: "10px 0 3px", fontSize: 19 }}>
                  {en ? "For" : "Gửi"} <b>{gift.recipientName}</b>
                </p>
              )}
              <p style={{ margin: "0 0 24px", opacity: 0.7, fontSize: 15 }}>
                {en ? "A gift from" : "Quà tặng từ"} <b style={{ color: tpl.accent }}>{sender}</b>
              </p>

              <div className="gift-ticket" style={{ padding: "22px 22px 20px", marginBottom: 24 }}>
                <div style={{ display: "flex", gap: 17, alignItems: "center", textAlign: "left" }}>
                  <img
                    src={gift.package.imageUrl || gift.package.game.cover || "/no-image.svg"}
                    alt={gift.package.game.name}
                    width={82}
                    height={82}
                    style={{ borderRadius: 19, objectFit: "cover", flex: "none", border: "3px solid #fff", boxShadow: "0 14px 30px rgba(20,8,35,.26)" }}
                    referrerPolicy="no-referrer"
                  />
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: ".14em", textTransform: "uppercase", color: tpl.accent }}>
                      {en ? "Your gift" : "Món quà của bạn"}
                    </div>
                    <b style={{ fontSize: 23, lineHeight: 1.22 }}>{gift.package.name}</b>
                    <div style={{ opacity: 0.7, marginTop: 2 }}>{gift.package.game.name}</div>
                  </div>
                </div>
                {gift.message && (
                  <div className="gift-perf">
                    <blockquote className="gift-msg" style={{ margin: 0, fontSize: 19, lineHeight: 1.65 }}>
                      <span style={{ color: tpl.accent, fontSize: 34, lineHeight: 0, verticalAlign: "-10px", marginRight: 5 }}>“</span>
                      {gift.message}
                      <span style={{ color: tpl.accent, fontSize: 34, lineHeight: 0, verticalAlign: "-10px", marginLeft: 5 }}>”</span>
                    </blockquote>
                  </div>
                )}
              </div>

              {errText && <div className="form-err" style={{ textAlign: "left" }}>{errText}</div>}

              {claimed ? (
                <div>
                  <p style={{ fontSize: 21, fontWeight: 800, color: "#14663A", margin: "4px 0 6px" }}>
                    {en ? "Gift claimed successfully!" : "Đã nhận quà thành công!"}
                  </p>
                  <p style={{ opacity: 0.72, margin: 0 }}>
                    {en
                      ? "The pack is being delivered to your account. Enjoy the game!"
                      : "Gói nạp đang được giao vào tài khoản của bạn. Chúc bạn chơi game vui vẻ!"}
                  </p>
                  {thanked === "1" || gift?.thanksMessage ? (
                    <p style={{ marginTop: 16, fontWeight: 700, color: tpl.accent }}>
                      {en ? "Your thank-you was sent." : "Lời cảm ơn của bạn đã được gửi đi."}
                    </p>
                  ) : (
                    <form action={giftThanksAction} className="gift-form" style={{ textAlign: "left", marginTop: 18 }}>
                      <input type="hidden" name="token" value={token} />
                      <div className="field">
                        <label htmlFor="gift-thanks">{en ? "Say thanks to the sender" : "Gửi lời cảm ơn tới người tặng"}</label>
                        <textarea id="gift-thanks" name="thanks" rows={2} maxLength={300} placeholder={en ? "Thank you so much!" : "Cảm ơn bạn nhiều nhé!"} />
                      </div>
                      <button type="submit" className="gift-claim-btn" style={{ background: `linear-gradient(120deg, ${tpl.accent}, ${tpl.accent2})` }}>
                        {en ? "Send thank-you" : "Gửi lời cảm ơn"}
                      </button>
                    </form>
                  )}
                </div>
              ) : cancelled || expired ? (
                <p style={{ opacity: 0.72, margin: 0 }}>
                  {cancelled
                    ? en
                      ? "This gift was cancelled by the sender."
                      : "Quà này đã bị người gửi huỷ."
                    : en
                      ? "This gift link has expired and the sender was refunded."
                      : "Link quà đã hết hạn và người gửi đã được hoàn tiền."}
                </p>
              ) : notYet ? (
                <p style={{ opacity: 0.8, margin: 0, fontSize: 17 }}>
                  {en ? "This gift opens on" : "Quà sẽ mở vào"}{" "}
                  <b>{gift.sendAt?.toLocaleString(en ? "en-US" : "vi-VN")}</b>
                  {en ? ". Come back then to claim it!" : ". Hẹn bạn quay lại đúng lúc đó để nhận quà nhé!"}
                </p>
              ) : s.module_gifts === "0" ? (
                <p style={{ opacity: 0.72, margin: 0 }}>{en ? "Gifting is temporarily unavailable." : "Tính năng tặng quà đang tạm tắt."}</p>
              ) : (
                <form action={claimGiftAction} className="gift-form" style={{ textAlign: "left" }}>
                  <input type="hidden" name="token" value={token} />
                  <p style={{ marginTop: 0, opacity: 0.8, fontSize: 15 }}>
                    {en
                      ? "Enter your game info below to receive this pack:"
                      : "Nhập thông tin tài khoản game của bạn để nhận gói nạp này:"}
                  </p>
                  {fields.map((f) => (
                    <div className="field" key={f.key}>
                      <label htmlFor={`field_${f.key}`}>{fieldLabel(f, prefs.lang)}{f.required ? " *" : ""}</label>
                      {f.options?.length ? (
                        <select id={`field_${f.key}`} name={`field_${f.key}`} required={f.required} defaultValue="">
                          <option value="" disabled>{en ? "Select" : "Chọn"}</option>
                          {normOptions(f.options).map((o) => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </select>
                      ) : (
                        <input id={`field_${f.key}`} name={`field_${f.key}`} required={f.required} placeholder={fieldPlaceholder(f, prefs.lang)} />
                      )}
                    </div>
                  ))}
                  <button
                    type="submit"
                    className="gift-cta"
                    style={{
                      width: "100%", marginTop: 12, border: 0, cursor: "pointer",
                      background: `linear-gradient(120deg, ${tpl.accent}, ${tpl.accent2})`,
                      color: "#fff", fontWeight: 800, fontSize: 19,
                      padding: "18px 20px", borderRadius: 17, fontFamily: "inherit",
                      boxShadow: `0 18px 38px ${tpl.accent}5C`,
                    }}
                  >
                    {en ? "Claim my gift" : "Nhận quà ngay"}
                  </button>
                  <p style={{ textAlign: "center", opacity: 0.58, fontSize: 13, marginBottom: 0 }}>
                    {en ? "Link valid until" : "Link có hiệu lực đến"} {gift.expiresAt.toLocaleDateString(en ? "en-US" : "vi-VN")}
                  </p>
                </form>
              )}
            </>
          )}
        </div>
      </div>
      <p className="gift-brand" style={{ color: tpl.dark ? "rgba(255,255,255,.75)" : tpl.accent }}>
        <Link href="/" style={{ color: "inherit", textDecoration: "none" }}>Powered by {s.site_name || "BNT Game"}</Link>
      </p>
    </main>
  );
}
