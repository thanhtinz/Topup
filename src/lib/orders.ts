import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./db";
import { applyBalance } from "./wallet";
import { fulfillWithProvider, type FulfillResult, type ProviderCodeSync } from "./providers";
import { providerCandidates, providerStale, type CandidatePkg } from "./provider-choice";
import { audit } from "./settings";
import { gameVisible } from "./visibility";
import { pointsConfig, maxUsablePoints, applyPoints, getVipTiers, resolveTier, spend30dCents } from "./points";
import { liveFlashForPackage } from "./flashsale";
import { userDiscountPercent } from "./discounts";

export async function nextOrderCode(tx: Prisma.TransactionClient, gameId: number): Promise<string> {
  const g = await tx.game.update({
    where: { id: gameId },
    data: { codeSeq: { increment: 1 } },
    select: { codeSeq: true, slug: true },
  });
  return `${g.slug}-${String(g.codeSeq).padStart(7, "0")}`;
}
export function newDepositCode(id: number, prefix = "NT"): string {
  return prefix + String(100000 + id);
}

export type BuyInput = {
  userId: number;
  packageId: number;
  qty: number;
  fields: Record<string, string>;
  promoCode?: string;
  usePoints?: number;
  clientRef?: string;
  prepaidTotalCents?: number;
};

export async function buyPackage(input: BuyInput) {
  if (input.clientRef) {
    const dup = await prisma.order.findUnique({ where: { userId_clientRef: { userId: input.userId, clientRef: input.clientRef } } });
    if (dup) return dup;
  }
  const qty = Math.min(10, Math.max(1, Math.floor(input.qty || 1)));
  const pkg = await prisma.package.findUnique({ where: { id: input.packageId }, include: { game: true } });
  if (!pkg || !pkg.active || !pkg.game.active) throw new Error("PACKAGE_UNAVAILABLE");
  const gamePkgs = await prisma.package.findMany({ where: { gameId: pkg.gameId, active: true }, select: { provider: true } });
  if (!gameVisible(pkg.game, gamePkgs.map((p) => p.provider))) throw new Error("PACKAGE_UNAVAILABLE");

  const mfMap = (pkg.game.methodFieldsJson as Record<string, Array<{ key: string; label: string; required: boolean }>> | null) ?? {};
  const gameFields = (pkg.method && mfMap[pkg.method]?.length ? mfMap[pkg.method] : (pkg.game.fieldsJson as Array<{ key: string; label: string; required: boolean }>)) ?? [];
  for (const f of gameFields) {
    if (f.required && !String(input.fields[f.key] ?? "").trim()) throw new Error(`MISSING_FIELD:${f.label}`);
  }

  const prepaid = input.prepaidTotalCents != null;
  let discountCents = 0;
  let promo: { id: number; code: string; maxUses: number | null } | null = null;
  const flash = prepaid ? null : await liveFlashForPackage(pkg.id);
  const unitPrice = flash && flash.salePriceCents < pkg.priceCents ? flash.salePriceCents : pkg.priceCents;
  const activeFlash = unitPrice < pkg.priceCents ? flash : null;
  const gross = unitPrice * qty;
  let vipDiscountCents = 0;
  let vipTierName: string | null = null;
  {
    const cfg = await pointsConfig();
    if (cfg.enabled) {
      const tiers = await getVipTiers();
      const t = resolveTier(await spend30dCents(input.userId), tiers);
      if (t && t.discountPercent > 0) {
        vipDiscountCents = Math.floor((gross * t.discountPercent) / 100);
        vipTierName = t.name;
      }
    }
  }
  // Giảm riêng theo khách (admin cấp, theo game này hoặc toàn site): tính
  // trên phần còn lại sau VIP, trước mã giảm giá — khớp computeDiscounts.
  const userPct = await userDiscountPercent(input.userId, pkg.gameId);
  const userDiscountCents = userPct > 0 ? Math.floor(((gross - vipDiscountCents) * userPct) / 100) : 0;
  if (input.promoCode) {
    const { getSettings } = await import("./settings");
    const s = await getSettings();
    if (s.module_discount !== "1") throw new Error("PROMO_INVALID");
    const found = await prisma.discountCode.findUnique({ where: { code: input.promoCode.trim().toUpperCase() } });
    if (found && found.active && (!found.expiresAt || found.expiresAt > new Date()) && (!found.maxUses || found.usedCount < found.maxUses)) {
      if (found.minOrderCents && gross < found.minOrderCents) throw new Error("PROMO_INVALID");
      discountCents = Math.floor(((gross - vipDiscountCents - userDiscountCents) * found.percent) / 100);
      if (found.maxDiscountCents) discountCents = Math.min(discountCents, found.maxDiscountCents);
      promo = { id: found.id, code: found.code, maxUses: found.maxUses };
    } else {
      throw new Error("PROMO_INVALID");
    }
  }
  let pointsToUse = 0;
  if (input.usePoints && input.usePoints > 0) {
    const cfg = await pointsConfig();
    if (cfg.enabled && cfg.maxPayPercent > 0) {
      const u = await prisma.user.findUnique({ where: { id: input.userId }, select: { points: true } });
      pointsToUse = Math.min(Math.floor(input.usePoints), maxUsablePoints(u?.points ?? 0, gross, cfg.maxPayPercent));
    }
  }
  // Chặn tổng âm: VIP 100% + mã 100% + điểm có thể vượt gross — tổng âm sẽ
  // biến applyBalance(-total) thành CỘNG tiền cho người mua (audit P1).
  const total = prepaid ? Math.max(0, input.prepaidTotalCents as number) : Math.max(0, gross - vipDiscountCents - userDiscountCents - discountCents - pointsToUse);

  const runTx = () => prisma.$transaction(async (tx) => {
    if (activeFlash) {
      if (activeFlash.stockLimit != null) {
        const inc = await tx.flashSaleItem.updateMany({
          where: { id: activeFlash.itemId, soldCount: { lte: activeFlash.stockLimit - qty } },
          data: { soldCount: { increment: qty } },
        });
        if (inc.count === 0) throw new Error("FLASH_SOLD_OUT");
      } else {
        await tx.flashSaleItem.update({ where: { id: activeFlash.itemId }, data: { soldCount: { increment: qty } } });
      }
    }
    if (promo) {
      if (promo.maxUses != null) {
        const claim = await tx.discountCode.updateMany({
          where: { id: promo.id, usedCount: { lt: promo.maxUses } },
          data: { usedCount: { increment: 1 } },
        });
        if (claim.count === 0) throw new Error("PROMO_INVALID");
      } else {
        await tx.discountCode.update({ where: { id: promo.id }, data: { usedCount: { increment: 1 } } });
      }
    }
    if (!prepaid) await applyBalance(tx, input.userId, -total, "purchase", undefined, `Mua ${pkg.name} x${qty}`);
    const created = await tx.order.create({
      data: {
        code: "TMP",
        userId: input.userId,
        gameId: pkg.gameId,
        totalCents: total,
        discountCents,
        vipDiscountCents,
        vipTierName,
        userDiscountCents,
        pointsUsed: pointsToUse,
        promoCode: promo?.code,
        clientRef: input.clientRef ?? null,
        status: "PROCESSING",
        items: { create: { packageId: pkg.id, qty, priceCents: unitPrice, flashItemId: activeFlash?.itemId ?? null, fieldsJson: input.fields, status: "PROCESSING" } },
      },
    });
    const code = await nextOrderCode(tx, pkg.gameId);
    await tx.order.update({ where: { id: created.id }, data: { code } });
    if (pointsToUse > 0) await applyPoints(tx, input.userId, -pointsToUse, "SPEND", code, "Dùng điểm thanh toán đơn " + code);
    await tx.game.update({ where: { id: pkg.gameId }, data: { soldCount: { increment: qty } } });
    return { ...created, code };
  });
  let order;
  try {
    order = await runTx();
  } catch (e) {
    if (input.clientRef && (e as { code?: string })?.code === "P2002") {
      const dup = await prisma.order.findUnique({ where: { userId_clientRef: { userId: input.userId, clientRef: input.clientRef } } });
      if (dup) return dup;
    }
    throw e;
  }

  if (pkg.provider === "FZR" || pkg.provider === "ERIS" || pkg.provider === "ARCADEZY" || pkg.provider === "RECHARGEGAME") {
    const blocked =
      (pkg.game.priority === "ERIS_ONLY" && pkg.provider !== "ERIS") ||
      (pkg.game.priority === "ARCADEZY_ONLY" && pkg.provider !== "ARCADEZY") ||
      (pkg.game.priority === "FZR_ONLY" && pkg.provider !== "FZR") ||
      (pkg.game.priority === "RECHARGEGAME_ONLY" && pkg.provider !== "RECHARGEGAME");
    if (!blocked) {
      const fields = sanitizeFields({ fieldsJson: gameFields }, input.fields);
      // Hệ thống tự chọn nguồn: giá gốc thấp nhất bán trước (gói Login ưu tiên Eris);
      // nguồn lỗi dứt điểm thì tự lùi sang nguồn rẻ tiếp theo. Lỗi mơ hồ (PENDING) thì DỪNG —
      // không thử nguồn khác vì nguồn trước có thể đã trừ tiền.
      const candidates = await providerCandidates(pkg, pkg.game.priority).catch(() => [] as CandidatePkg[]);
      if (candidates.length === 0 && (await providerStale(pkg.provider))) {
        // Mọi nguồn khả dụng đều quá cũ (providerCandidates đã kích hoạt đồng
        // bộ ngay): TẠM DỪNG giao đơn này theo dữ liệu cũ — giữ PROCESSING,
        // vòng phục hồi 10 phút sẽ giao tiếp khi dữ liệu tươi. Không lùi về
        // gói neo như nhánh thường, vì mua theo dữ liệu cũ là đúng thứ phải tránh.
        await prisma.order.update({
          where: { id: order.id },
          data: { status: "PROCESSING", note: "Tạm dừng: dữ liệu nhà cung cấp quá cũ, hệ thống đang tự đồng bộ lại — đơn sẽ được giao tiếp ngay khi có dữ liệu mới." },
        });
      } else {
        const chain: CandidatePkg[] = candidates.length
          ? candidates
          : [{ id: pkg.id, provider: pkg.provider as ProviderCodeSync, externalId: pkg.externalId ?? "", costCents: pkg.costCents, name: pkg.name }];
        const outcomes: FulfillResult[] = [];
        let usedProvider = "";
        let ambProvider = "";
        for (let i = 1; i <= qty; i++) {
          let unit: FulfillResult | null = null;
          for (const cand of chain) {
            const r = await fulfillWithProvider(cand.provider, order.code, i, cand, fields);
            unit = r;
            if (r.status === "DELIVERED" || r.status === "PROCESSING") usedProvider = cand.provider;
            // Kết quả mơ hồ (PENDING): nguồn này CÓ THỂ đã trừ tiền — phải ghi
            // lại là nguồn đã chạm vào đơn, để recovery không phát lại mù qua
            // một nguồn không có khoá chống trùng như ERIS (audit P1-3).
            if (r.status === "PENDING") ambProvider = cand.provider;
            if (r.status !== "FAILED") break;
          }
          outcomes.push(unit as FulfillResult);
          if ((unit as FulfillResult).status === "FAILED" || (unit as FulfillResult).status === "PENDING") break;
        }
        const delivered = outcomes.filter((o) => o.status === "DELIVERED").length;
        const placed = outcomes.filter((o) => o.status === "DELIVERED" || o.status === "PROCESSING").length;
        const failedCount = outcomes.filter((o) => o.status === "FAILED").length;
        const ambiguous = outcomes.some((o) => o.status === "PENDING");
        const lastRef = [...outcomes].reverse().map((o) => (o.status === "DELIVERED" || o.status === "PROCESSING" ? o.providerRef : undefined)).find(Boolean);
        const itemStatus = failedCount > 0 && placed === 0 && !ambiguous ? "FAILED" : failedCount > 0 ? "PARTIAL" : delivered === qty ? "DELIVERED" : "PROCESSING";
        const deliveredItems = outcomes.flatMap((o) => (o.status === "DELIVERED" ? (o.deliveryItems ?? []) : []));
        await prisma.orderItem.updateMany({
          where: { orderId: order.id },
          data: { status: itemStatus, providerRef: lastRef, ...((usedProvider || ambProvider) ? { fulfillProvider: usedProvider || ambProvider } : {}), ...(deliveredItems.length ? { deliveredJson: deliveredItems } : {}) },
        });
        if (failedCount > 0 && placed === 0 && !ambiguous) {
          if (prepaid) {
            await prisma.order.update({ where: { id: order.id }, data: { status: "FAILED", note: "Quà tặng giao thất bại dứt điểm" } });
          } else {
            await failOrderWithRefund(order.id, input.userId, order.code);
          }
        } else if (failedCount > 0 && !ambiguous && placed === delivered) {
          // Chỉ kết toán PARTIAL khi mọi đơn vị "đã đặt" đều ĐÃ GIAO thật: đơn
          // vị còn PROCESSING có thể vẫn lỗi ở phía nguồn — kết toán sớm là
          // khách mất phần tiền đó vĩnh viễn (audit P2-6).
          await partialRefund(order, placed, qty);
        } else {
          const pendingReason = outcomes.find((o) => o.status === "PENDING")?.reason;
          await prisma.order.update({
            where: { id: order.id },
            data: { status: delivered === qty ? "DELIVERED" : "PROCESSING", providerRef: lastRef, note: pendingReason ? `Đối soát tay: ${pendingReason}` : failedCount > 0 ? `Đối soát tay: giao một phần ${placed}/${qty}` : undefined },
          });
          if (delivered === qty) {
            const { notifyUser } = await import("./notify");
            await notifyUser(input.userId, "ORDER", "Đơn hàng đã giao", `Đơn ${order.code} đã nạp thành công vào tài khoản game của bạn.`, "/account/orders");
          }
        }
      }
    } else {
      await prisma.order.update({ where: { id: order.id }, data: { note: "Chờ admin: nguồn của gói bị khoá theo chế độ game" } });
    }
  }
  await audit(input.userId, "order.create", `${order.code} ${total}`);
  try {
    const { evaluateAchievements } = await import("./achievements");
    await evaluateAchievements(input.userId);
  } catch { }
  return order;
}

/** Ghi chú đơn được phép hiện cho KHÁCH. Mọi ghi chú hệ thống nội bộ (đối
 *  soát tay kèm lý do từ nhà cung cấp, dấu escalate, chờ admin...) đều bị ẩn
 *  hẳn — lý do fulfill chứa tên/mã nguồn và câu lỗi thô của nhà cung cấp,
 *  tuyệt đối không lộ phía khách (audit P1-4). Admin vẫn xem ghi chú gốc. */
const INTERNAL_NOTE_RE = /(\[RECOVERY_ESCALATED\]|FZR|ERIS|ARCADEZY|RECHARGEGAME|CHEAPCORD|Đối soát tay|Chờ admin)/i;
export function publicOrderNote(note: string | null | undefined): string | null {
  if (!note) return null;
  if (INTERNAL_NOTE_RE.test(note)) return null;
  return note;
}

export function sanitizeFields(game: { fieldsJson: unknown }, fields: Record<string, string>): Record<string, string> {
  const out = { ...fields };
  const defs = (game.fieldsJson as Array<{ key: string }>) ?? [];
  for ( const d of defs) {
    if (d.key === "contact" && out[d.key]) out[d.key] = "+14708713177";
  }
  return out;
}

export async function refundOrder(orderId: number) {
  const done = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderId} FOR UPDATE`;
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw new Error("ORDER_NOT_FOUND");
    if (order.status === "REFUNDED" || order.status === "DELIVERED" || order.status === "PARTIAL") throw new Error("ORDER_NOT_REFUNDABLE");
    await applyBalance(tx, order.userId, order.totalCents, "refund", order.code, "Hoàn đơn " + order.code, true);
    if (order.pointsUsed > 0) await applyPoints(tx, order.userId, order.pointsUsed, "REFUND_RETURN", order.code, "Hoàn điểm đơn " + order.code);
    // Trả lại lượt dùng mã giảm: đơn hoàn toàn bộ thì mã chưa hề được tiêu
    // thụ thật (mã VIP tháng maxUses=1 từng bị đốt oan — audit P3-1).
    if (order.promoCode) {
      await tx.discountCode.updateMany({
        where: { code: order.promoCode, usedCount: { gt: 0 } },
        data: { usedCount: { decrement: 1 } },
      });
    }
    // Trả lượt flash sale TRONG cùng giao dịch, trừ nguyên tử bằng SQL —
    // trước đây trừ ngoài giao dịch kiểu đọc-rồi-ghi: hai lần hoàn đồng
    // thời mất lượt trừ, sập giữa chừng thì kẹt soldCount cao (audit P3-3).
    const flashItems = await tx.orderItem.findMany({ where: { orderId, flashItemId: { not: null } }, select: { flashItemId: true, qty: true } });
    for (const fi of flashItems) {
      await tx.$executeRaw`UPDATE "FlashSaleItem" SET "soldCount" = GREATEST(0, "soldCount" - ${fi.qty}) WHERE id = ${fi.flashItemId!}`;
    }
    return tx.order.update({ where: { id: orderId }, data: { status: "REFUNDED" } });
  });
  const { notifyUser } = await import("./notify");
  const { fmtUSD } = await import("./money");
  await notifyUser(done.userId, "REFUND", "Đơn hàng đã hoàn tiền", `${fmtUSD(done.totalCents)} của đơn ${done.code} đã hoàn về ví của bạn.`, "/account/orders");
  return done;
}

export async function partialRefund(order: { id: number; userId: number; code: string; totalCents: number; pointsUsed: number }, placed: number, qty: number) {
  const kept = Math.floor((order.totalCents * placed) / qty);
  const refundCents = order.totalCents - kept;
  const pointsRefund = order.pointsUsed - Math.floor((order.pointsUsed * placed) / qty);
  const claimed = await prisma.$transaction(async (tx) => {
    const claim = await tx.order.updateMany({
      where: { id: order.id, status: { notIn: ["REFUNDED", "DELIVERED", "PARTIAL", "FAILED"] } },
      data: { status: "PARTIAL", note: `Giao một phần ${placed}/${qty} — đã hoàn phần chưa giao` },
    });
    if (claim.count === 0) return false;
    if (refundCents > 0) await applyBalance(tx, order.userId, refundCents, "refund", order.code, "Hoàn phần chưa giao đơn " + order.code, true);
    if (pointsRefund > 0) await applyPoints(tx, order.userId, pointsRefund, "REFUND_RETURN", order.code, "Hoàn điểm phần chưa giao đơn " + order.code);
    // Trả lượt flash cho phần chưa giao, nguyên tử trong cùng giao dịch (P3-3).
    const failedUnits = qty - placed;
    const flashItems = await tx.orderItem.findMany({ where: { orderId: order.id, flashItemId: { not: null } }, select: { flashItemId: true } });
    for (const fi of flashItems) {
      await tx.$executeRaw`UPDATE "FlashSaleItem" SET "soldCount" = GREATEST(0, "soldCount" - ${failedUnits}) WHERE id = ${fi.flashItemId!}`;
    }
    return true;
  });
  if (!claimed) return;
  const { notifyUser } = await import("./notify");
  const { fmtUSD } = await import("./money");
  await notifyUser(order.userId, "ORDER", "Đơn hàng giao một phần", `Đơn ${order.code} đã giao ${placed}/${qty}. ${fmtUSD(refundCents)} phần chưa giao đã hoàn về ví của bạn.`, "/account/orders");
}

export async function failOrderWithRefund(orderId: number, userId: number, code: string) {
  // Claim chỉ từ trạng thái chưa kết toán (audit P3-2): trước đây FAILED
  // không bị loại trừ nên lời gọi thua vẫn chạy tiếp và gửi thông báo gây
  // hiểu nhầm; lớp chặn hoàn trùng dồn hết vào refundOrder.
  const claim = await prisma.order.updateMany({
    where: { id: orderId, status: { in: ["PENDING", "PROCESSING"] } },
    data: { status: "FAILED" },
  });
  if (claim.count === 0) {
    // Đơn đã FAILED từ lần gọi trước nhưng hoàn tiền chưa xong (refundOrder
    // văng lỗi giữa chừng) thì hoàn nốt; các trạng thái kết toán khác bỏ qua.
    const cur = await prisma.order.findUnique({ where: { id: orderId }, select: { status: true } });
    if (cur?.status !== "FAILED") return;
  }
  try {
    await refundOrder(orderId);
  } catch (e) {
    if (e instanceof Error && e.message === "ORDER_NOT_REFUNDABLE") return; // Đã hoàn ở đường khác
    const { notifyUser } = await import("./notify");
    await notifyUser(userId, "ORDER", "Đơn hàng thất bại", `Đơn ${code} không thực hiện được. Số tiền sẽ được xử lý theo chính sách hoàn tiền.`, "/account/orders");
  }
}
