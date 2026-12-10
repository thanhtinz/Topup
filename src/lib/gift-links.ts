import { randomBytes } from "node:crypto";
import { prisma } from "./db";
import { applyBalance } from "./wallet";
import { buyPackage } from "./orders";
import { liveFlashForPackage } from "./flashsale";
import { pointsConfig, getVipTiers, resolveTier, spend30dCents } from "./points";
import { userDiscountPercent } from "./discounts";
import { getSettings, audit } from "./settings";
import { notifyUser } from "./notify";
import { giftTemplate } from "./gift-templates";

export async function giftPriceCents(userId: number, packageId: number): Promise<number> {
  const pkg = await prisma.package.findUnique({ where: { id: packageId }, select: { priceCents: true, gameId: true } });
  if (!pkg) throw new Error("PACKAGE_UNAVAILABLE");
  const flash = await liveFlashForPackage(packageId);
  const gross = flash && flash.salePriceCents < pkg.priceCents ? flash.salePriceCents : pkg.priceCents;
  let vipDiscountCents = 0;
  const cfg = await pointsConfig();
  if (cfg.enabled) {
    const tier = resolveTier(await spend30dCents(userId), await getVipTiers());
    if (tier && tier.discountPercent > 0) vipDiscountCents = Math.floor((gross * tier.discountPercent) / 100);
  }
  const userPct = await userDiscountPercent(userId, pkg.gameId);
  const userDiscountCents = userPct > 0 ? Math.floor(((gross - vipDiscountCents) * userPct) / 100) : 0;
  return Math.max(0, gross - vipDiscountCents - userDiscountCents);
}

export async function createGiftLink(input: {
  userId: number;
  packageId: number;
  recipientName: string;
  message: string;
  template: string;
  clientRef?: string;
  recipientEmail?: string;
  sendAt?: Date | null;
}) {
  if (input.clientRef) {
    const dup = await prisma.giftLink.findUnique({
      where: { userId_clientRef: { userId: input.userId, clientRef: input.clientRef } },
    });
    if (dup) return dup;
  }
  const pkg = await prisma.package.findUnique({ where: { id: input.packageId }, include: { game: true } });
  if (!pkg || !pkg.active || !pkg.game.active) throw new Error("PACKAGE_UNAVAILABLE");
  const priceCents = await giftPriceCents(input.userId, input.packageId);
  const s = await getSettings();
  const days = Math.min(365, Math.max(1, parseInt(s.gift_expiry_days ?? "30", 10) || 30));
  const token = randomBytes(24).toString("base64url");
  try {
    return await prisma.$transaction(async (tx) => {
      await applyBalance(tx, input.userId, -priceCents, "purchase", undefined, `Mua quà tặng ${pkg.name}`);
      return tx.giftLink.create({
        data: {
          token,
          userId: input.userId,
          packageId: input.packageId,
          recipientName: input.recipientName.slice(0, 60),
          recipientEmail: (input.recipientEmail ?? "").slice(0, 160),
          sendAt: input.sendAt ?? null,
          message: input.message.slice(0, 300),
          template: giftTemplate(input.template).id,
          priceCents,
          clientRef: input.clientRef ?? null,
          expiresAt: new Date((input.sendAt?.getTime() ?? Date.now()) + days * 86400000),
        },
      });
    });
  } catch (e) {
    if (input.clientRef && (e as { code?: string })?.code === "P2002") {
      const dup = await prisma.giftLink.findUnique({
        where: { userId_clientRef: { userId: input.userId, clientRef: input.clientRef } },
      });
      if (dup) return dup;
    }
    throw e;
  }
}

export type ClaimResult =
  | { ok: true; orderCode: string }
  | { ok: false; error: "NOT_FOUND" | "CLAIMED" | "EXPIRED" | "CANCELLED" | "MISSING_FIELD" | "FAILED_RETRY" | "FAILED_REFUNDED" | "NOT_YET"; label?: string };

export async function claimGiftLink(token: string, fields: Record<string, string>): Promise<ClaimResult> {
  const gift = await prisma.giftLink.findUnique({
    where: { token },
    include: { package: { include: { game: true } } },
  });
  if (!gift) return { ok: false, error: "NOT_FOUND" };
  if (gift.status === "CLAIMED") return { ok: false, error: "CLAIMED" };
  if (gift.status === "CANCELLED") return { ok: false, error: "CANCELLED" };
  if (gift.status === "EXPIRED" || gift.expiresAt <= new Date()) return { ok: false, error: "EXPIRED" };
  if (gift.sendAt && gift.sendAt > new Date()) return { ok: false, error: "NOT_YET" };

  const mfMap = (gift.package.game.methodFieldsJson as Record<string, Array<{ key: string; label: string; required: boolean }>> | null) ?? {};
  const gameFields =
    (gift.package.method && mfMap[gift.package.method]?.length
      ? mfMap[gift.package.method]
      : (gift.package.game.fieldsJson as Array<{ key: string; label: string; required: boolean }>)) ?? [];
  for (const f of gameFields) {
    if (f.required && !String(fields[f.key] ?? "").trim()) return { ok: false, error: "MISSING_FIELD", label: f.label };
  }

  const claim = await prisma.giftLink.updateMany({
    where: { id: gift.id, status: "UNCLAIMED" },
    data: { status: "CLAIMING" },
  });
  if (claim.count === 0) {
    const now = await prisma.giftLink.findUnique({ where: { id: gift.id }, select: { status: true } });
    return { ok: false, error: now?.status === "CLAIMED" ? "CLAIMED" : "FAILED_RETRY" };
  }

  let order;
  try {
    order = await buyPackage({
      userId: gift.userId,
      packageId: gift.packageId,
      qty: 1,
      fields,
      clientRef: `giftlink-${gift.id}-${gift.attempts}`,
      prepaidTotalCents: gift.priceCents,
    });
  } catch (e) {
    await prisma.giftLink.updateMany({ where: { id: gift.id, status: "CLAIMING" }, data: { status: "UNCLAIMED" } });
    const msg = e instanceof Error ? e.message : "";
    if (msg.startsWith("MISSING_FIELD:")) return { ok: false, error: "MISSING_FIELD", label: msg.slice(13) };
    return { ok: false, error: "FAILED_RETRY" };
  }

  const fresh = await prisma.order.findUnique({ where: { id: order.id }, select: { status: true, code: true } });
  if (fresh?.status === "FAILED") {
    const s = await getSettings();
    const maxAttempts = Math.min(20, Math.max(1, parseInt(s.gift_max_claim_attempts ?? "5", 10) || 5));
    const attempts = gift.attempts + 1;
    if (attempts >= maxAttempts) {
      await prisma.$transaction(async (tx) => {
        const r = await tx.giftLink.updateMany({
          where: { id: gift.id, status: "CLAIMING" },
          data: { status: "CANCELLED", attempts, orderId: order.id },
        });
        if (r.count > 0) {
          await applyBalance(tx, gift.userId, gift.priceCents, "refund", undefined, `Hoàn tiền quà tặng không giao được #${gift.id}`);
        }
      });
      await notifyUser(gift.userId, "ORDER", "Quà tặng đã được hoàn tiền", "Quà tặng giao thất bại nhiều lần nên hệ thống đã hoàn tiền về ví của bạn.", "/account/gifts");
      return { ok: false, error: "FAILED_REFUNDED" };
    }
    await prisma.giftLink.updateMany({
      where: { id: gift.id, status: "CLAIMING" },
      data: { status: "UNCLAIMED", attempts },
    });
    return { ok: false, error: "FAILED_RETRY" };
  }

  await prisma.giftLink.updateMany({
    where: { id: gift.id, status: "CLAIMING" },
    data: { status: "CLAIMED", orderId: order.id, claimedAt: new Date() },
  });
  await notifyUser(
    gift.userId,
    "ORDER",
    "Quà tặng đã được nhận",
    `Người nhận đã mở link quà và nhận gói ${gift.package.name} (${gift.package.game.name}). Mã đơn ${fresh?.code ?? order.code}.`,
    "/account/gifts",
  );
  return { ok: true, orderCode: fresh?.code ?? order.code };
}

export async function cancelGiftLink(userId: number, giftId: number): Promise<boolean> {
  const gift = await prisma.giftLink.findFirst({ where: { id: giftId, userId } });
  if (!gift || gift.status !== "UNCLAIMED") return false;
  let done = false;
  await prisma.$transaction(async (tx) => {
    const r = await tx.giftLink.updateMany({
      where: { id: gift.id, status: "UNCLAIMED" },
      data: { status: "CANCELLED" },
    });
    if (r.count > 0) {
      await applyBalance(tx, userId, gift.priceCents, "refund", undefined, `Huỷ quà tặng #${gift.id}, hoàn tiền về ví`);
      done = true;
    }
  });
  if (done) await audit(userId, "giftlink.cancel", `#${gift.id}`);
  return done;
}

export async function expireGiftLinks(limit = 30): Promise<number> {
  const s = await getSettings();
  if (s.module_gifts === "0") return 0;
  await prisma.giftLink.updateMany({
    where: { status: "CLAIMING", updatedAt: { lt: new Date(Date.now() - 15 * 60000) } },
    data: { status: "UNCLAIMED" },
  });
  const due = await prisma.giftLink.findMany({
    where: { status: "UNCLAIMED", expiresAt: { lte: new Date() } },
    orderBy: { expiresAt: "asc" },
    take: Math.min(30, limit),
  });
  let expired = 0;
  for (const gift of due) {
    let done = false;
    await prisma.$transaction(async (tx) => {
      const r = await tx.giftLink.updateMany({
        where: { id: gift.id, status: "UNCLAIMED" },
        data: { status: "EXPIRED" },
      });
      if (r.count > 0) {
        await applyBalance(tx, gift.userId, gift.priceCents, "refund", undefined, `Quà tặng hết hạn #${gift.id}, hoàn tiền về ví`);
        done = true;
      }
    });
    if (done) {
      expired++;
      await notifyUser(gift.userId, "ORDER", "Quà tặng hết hạn, đã hoàn tiền", "Link quà tặng đã hết hạn mà chưa có người nhận, hệ thống đã hoàn tiền về ví của bạn.", "/account/gifts");
    }
  }
  return expired;
}

export async function sendDueGiftLinks(limit = 30): Promise<number> {
  const s = await getSettings();
  if (s.module_gifts === "0") return 0;
  const due = await prisma.giftLink.findMany({
    where: { status: "UNCLAIMED", sentAt: null, sendAt: { lte: new Date() }, recipientEmail: { not: "" } },
    orderBy: { sendAt: "asc" },
    take: Math.min(30, limit),
    include: { user: { select: { name: true } }, package: { select: { name: true, game: { select: { name: true } } } } },
  });
  let sent = 0;
  for (const gift of due) {
    const claim = await prisma.giftLink.updateMany({
      where: { id: gift.id, sentAt: null, status: "UNCLAIMED" },
      data: { sentAt: new Date() },
    });
    if (claim.count === 0) continue;
    const tpl = giftTemplate(gift.template);
    const url = `https://bntgame.com/gift/${gift.token}`;
    const { sendMail, mailLayout, escHtml } = await import("./mailer");
    const html = await mailLayout({
      title: tpl.headlineVi,
      bodyHtml: `<p>${gift.recipientName ? `Gửi <b>${escHtml(gift.recipientName)}</b>,` : "Xin chào,"}</p><p><b>${escHtml(gift.user.name)}</b> tặng bạn gói <b>${escHtml(gift.package.name)}</b> (${escHtml(gift.package.game.name)}).</p>${gift.message ? `<p style="font-style:italic">“${escHtml(gift.message)}”</p>` : ""}<p>Mở link bên dưới, nhập UID game của bạn là nhận gói ngay.</p>`,
      ctaText: "Mở quà tặng",
      ctaUrl: url,
    });
    const ok = await sendMail(gift.recipientEmail, `[BNT Game] ${tpl.headlineVi} — bạn có một món quà`, html);
    if (ok) {
      sent++;
      await notifyUser(gift.userId, "ORDER", "Quà tặng đã được gửi", `Link quà đã gửi tới ${gift.recipientEmail} đúng lịch hẹn.`, "/account/gifts");
    } else {
      await prisma.giftLink.updateMany({ where: { id: gift.id }, data: { sentAt: null } });
    }
  }
  return sent;
}

export async function remindExpiringGiftLinks(limit = 30): Promise<number> {
  const s = await getSettings();
  if (s.module_gifts === "0") return 0;
  const soon = new Date(Date.now() + 3 * 86400000);
  const due = await prisma.giftLink.findMany({
    where: { status: "UNCLAIMED", remindedAt: null, expiresAt: { gt: new Date(), lte: soon } },
    orderBy: { expiresAt: "asc" },
    take: Math.min(30, limit),
    include: { package: { select: { name: true, game: { select: { name: true } } } } },
  });
  let reminded = 0;
  for (const gift of due) {
    const claim = await prisma.giftLink.updateMany({
      where: { id: gift.id, remindedAt: null, status: "UNCLAIMED" },
      data: { remindedAt: new Date() },
    });
    if (claim.count === 0) continue;
    reminded++;
    await notifyUser(
      gift.userId,
      "ORDER",
      "Quà tặng sắp hết hạn",
      `Link quà ${gift.package.name} (${gift.package.game.name})${gift.recipientName ? ` gửi ${gift.recipientName}` : ""} sẽ hết hạn ngày ${gift.expiresAt.toLocaleDateString("vi-VN")} mà chưa có người nhận. Nhắc bạn của bạn mở link sớm, hoặc huỷ để hoàn tiền về ví.`,
      "/account/gifts",
    );
  }
  return reminded;
}

export async function sendGiftThanks(token: string, message: string): Promise<boolean> {
  const clean = message.trim().slice(0, 300);
  if (!clean) return false;
  const gift = await prisma.giftLink.findUnique({
    where: { token },
    include: { package: { select: { name: true } } },
  });
  if (!gift || gift.status !== "CLAIMED" || gift.thanksMessage) return false;
  const r = await prisma.giftLink.updateMany({
    where: { id: gift.id, status: "CLAIMED", thanksMessage: "" },
    data: { thanksMessage: clean },
  });
  if (r.count === 0) return false;
  await notifyUser(
    gift.userId,
    "ORDER",
    "Lời cảm ơn từ người nhận quà",
    `${gift.recipientName ? `${gift.recipientName} ` : "Người nhận "}gửi lời cảm ơn về gói ${gift.package.name}: “${clean}”`,
    "/account/gifts",
  );
  return true;
}
