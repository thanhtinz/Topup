import { prisma } from "@/lib/db";
import { pointsConfig, maxUsablePoints, getVipTiers, resolveTier, spend30dCents } from "@/lib/points";

/** Tính các khoản giảm cho một đơn theo ĐÚNG công thức của buyPackage
 *  (orders.ts): VIP theo chi tiêu 30 ngày -> giảm riêng theo khách tính
 *  trên phần còn lại sau VIP -> mã giảm giá tính trên phần còn lại sau cả
 *  hai lớp -> điểm trả tối đa maxPayPercent% của tổng gốc. Dùng cho các
 *  engine riêng (Telegram) để không kênh nào thiếu giảm giá. */
export type DiscountResult = {
  vipDiscountCents: number;
  vipTierName: string | null;
  userDiscountCents: number;
  userDiscountPercent: number;
  discountCents: number;
  promo: { id: number; code: string; maxUses: number | null } | null;
  pointsToUse: number;
  total: number;
};

/** % giảm giá riêng của một khách cho một game: xét các dòng UserDiscount
 *  đang bật, chưa hết hạn, khớp toàn-site (gameId null) hoặc đúng game.
 *  Nhiều dòng khớp thì lấy % cao nhất — KHÔNG cộng dồn. Trần cứng 90%. */
export async function userDiscountPercent(userId: number, gameId?: number | null): Promise<number> {
  const now = new Date();
  const rows = await prisma.userDiscount.findMany({
    where: { userId, active: true, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
    select: { gameId: true, percent: true },
  });
  let best = 0;
  for (const r of rows) {
    if (r.gameId === null || (gameId != null && r.gameId === gameId)) {
      best = Math.max(best, Math.min(90, Math.max(0, Math.floor(r.percent))));
    }
  }
  return best;
}

export async function computeDiscounts(input: {
  userId: number;
  gross: number;
  promoCode?: string;
  usePoints?: number;
  gameId?: number | null;
}): Promise<DiscountResult> {
  const gross = input.gross;
  let vipDiscountCents = 0;
  let vipTierName: string | null = null;
  const cfg = await pointsConfig();
  if (cfg.enabled) {
    const tiers = await getVipTiers();
    const t = resolveTier(await spend30dCents(input.userId), tiers);
    if (t && t.discountPercent > 0) {
      vipDiscountCents = Math.floor((gross * t.discountPercent) / 100);
      vipTierName = t.name;
    }
  }
  // Lớp giảm riêng theo khách: tính trên phần còn lại sau VIP, trước mã
  // giảm giá (mã tính tiếp trên phần còn lại sau cả hai lớp này).
  const userPct = await userDiscountPercent(input.userId, input.gameId ?? null);
  const userDiscountCents = userPct > 0 ? Math.floor(((gross - vipDiscountCents) * userPct) / 100) : 0;
  let discountCents = 0;
  let promo: DiscountResult["promo"] = null;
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
    if (cfg.enabled && cfg.maxPayPercent > 0) {
      const u = await prisma.user.findUnique({ where: { id: input.userId }, select: { points: true } });
      pointsToUse = Math.min(Math.floor(input.usePoints), maxUsablePoints(u?.points ?? 0, gross, cfg.maxPayPercent));
    }
  }
  return {
    vipDiscountCents,
    vipTierName,
    userDiscountCents,
    userDiscountPercent: userPct,
    discountCents,
    promo,
    pointsToUse,
    // Chặn tổng âm (khớp buyPackage): giảm chồng nhau không được biến
    // thao tác trừ ví thành cộng tiền.
    total: Math.max(0, gross - vipDiscountCents - userDiscountCents - discountCents - pointsToUse),
  };
}

/** Giữ lượt dùng mã giảm giá TRONG transaction của đơn (chống dùng vượt
 *  lượt khi nhiều đơn chạy cùng lúc) — giống hệt buyPackage. */
export async function claimPromoInTx(
  tx: { discountCode: typeof prisma.discountCode },
  promo: DiscountResult["promo"],
): Promise<void> {
  if (!promo) return;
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
