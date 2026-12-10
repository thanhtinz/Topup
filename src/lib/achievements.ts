import { prisma } from "./db";
import { getSettings } from "./settings";
import { purchaseStats } from "./purchase-stats";
import { applyPoints } from "./points";
import { notifyUser } from "./notify";

export const ACH_METRICS = ["ORDERS", "SPENT", "GAMES"] as const;
export type AchMetric = (typeof ACH_METRICS)[number];

export function metricValue(metric: string, stats: { totalOrders: number; totalSpentCents: number; gamesCount: number }): number {
  if (metric === "SPENT") return stats.totalSpentCents;
  if (metric === "GAMES") return stats.gamesCount;
  return stats.totalOrders;
}

export async function evaluateAchievements(userId: number): Promise<string[]> {
  const s = await getSettings();
  if (s.module_achievements === "0") return [];
  const [defs, stats, owned] = await Promise.all([
    prisma.achievement.findMany({ where: { active: true } }),
    purchaseStats(userId),
    prisma.userAchievement.findMany({ where: { userId }, select: { achievementId: true } }),
  ]);
  const ownedIds = new Set(owned.map((o) => o.achievementId));
  const unlocked: string[] = [];
  for (const a of defs) {
    if (ownedIds.has(a.id)) continue;
    if (metricValue(a.metric, stats) < a.threshold) continue;
    try {
      await prisma.$transaction(async (tx) => {
        await tx.userAchievement.create({ data: { userId, achievementId: a.id } });
        if (a.rewardPoints > 0) await applyPoints(tx, userId, a.rewardPoints, "ACHIEVEMENT", a.code, `Huy hiệu ${a.nameVi}`);
      });
    } catch {
      continue;
    }
    unlocked.push(a.code);
    await notifyUser(userId, "SYSTEM", "Bạn vừa mở khoá huy hiệu mới", `${a.nameVi}${a.rewardPoints > 0 ? ` — thưởng ${a.rewardPoints} điểm` : ""}. Xem huy hiệu của bạn trong mục Thành tích.`, "/account/achievements").catch(() => {});
  }
  return unlocked;
}

export interface AchievementView {
  id: number;
  code: string;
  nameVi: string;
  nameEn: string;
  descVi: string;
  descEn: string;
  iconUrl: string;
  metric: string;
  threshold: number;
  rewardPoints: number;
  current: number;
  unlocked: boolean;
  unlockedAt: Date | null;
}

export async function achievementsForUser(userId: number): Promise<AchievementView[]> {
  const [defs, stats, owned] = await Promise.all([
    prisma.achievement.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    purchaseStats(userId),
    prisma.userAchievement.findMany({ where: { userId }, select: { achievementId: true, unlockedAt: true } }),
  ]);
  const ownedMap = new Map(owned.map((o) => [o.achievementId, o.unlockedAt]));
  return defs.map((a) => ({
    id: a.id,
    code: a.code,
    nameVi: a.nameVi,
    nameEn: a.nameEn,
    descVi: a.descVi,
    descEn: a.descEn,
    iconUrl: a.iconUrl,
    metric: a.metric,
    threshold: a.threshold,
    rewardPoints: a.rewardPoints,
    current: metricValue(a.metric, stats),
    unlocked: ownedMap.has(a.id),
    unlockedAt: ownedMap.get(a.id) ?? null,
  }));
}

export async function unlockedBadges(userId: number, take = 8) {
  const rows = await prisma.userAchievement.findMany({
    where: { userId },
    orderBy: { unlockedAt: "desc" },
    take,
    include: { achievement: { select: { nameVi: true, nameEn: true, iconUrl: true, code: true } } },
  });
  return rows.map((r) => ({ code: r.achievement.code, nameVi: r.achievement.nameVi, nameEn: r.achievement.nameEn, iconUrl: r.achievement.iconUrl, unlockedAt: r.unlockedAt }));
}
