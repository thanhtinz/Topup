import { prisma } from "./db";

export async function estimateDeliveryMinutes(gameId: number): Promise<number> {
  const rows = await prisma.order.findMany({
    where: { gameId, status: "DELIVERED" },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { createdAt: true, updatedAt: true },
  });
  const mins = rows
    .map((r) => (r.updatedAt.getTime() - r.createdAt.getTime()) / 60000)
    .filter((m) => m > 0 && m <= 24 * 60)
    .sort((a, b) => a - b);
  if (mins.length < 3) return 15;
  const median = mins[Math.floor(mins.length / 2)];
  return Math.min(180, Math.max(2, Math.ceil(median)));
}

export function etaDate(createdAt: Date, etaMinutes: number): Date {
  return new Date(createdAt.getTime() + etaMinutes * 60000);
}

export function isDelayed(createdAt: Date, etaMinutes: number, now = new Date()): boolean {
  return now.getTime() > etaDate(createdAt, etaMinutes).getTime();
}
