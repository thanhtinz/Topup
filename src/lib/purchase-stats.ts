import { prisma } from "./db";
import type { OrderStatus } from "@/generated/prisma/client";

const PAID: OrderStatus[] = ["DELIVERED", "PARTIAL", "PROCESSING"];

export interface GameSpendRow {
  gameId: number;
  name: string;
  slug: string;
  cover: string;
  orders: number;
  spentCents: number;
  lastAt: Date | null;
}

export interface PackageFreqRow {
  packageId: number;
  packageName: string;
  gameName: string;
  gameSlug: string;
  times: number;
  qty: number;
}

export interface PurchaseStats {
  totalSpentCents: number;
  totalOrders: number;
  gamesCount: number;
  byGame: GameSpendRow[];
  topPackages: PackageFreqRow[];
}

export async function purchaseStats(userId: number): Promise<PurchaseStats> {
  const where = { userId, status: { in: PAID } };
  const [agg, byGame, gameGroups, itemGroups] = await Promise.all([
    prisma.order.aggregate({ where, _sum: { totalCents: true }, _count: { _all: true } }),
    prisma.order.groupBy({ by: ["gameId"], where, _sum: { totalCents: true }, _count: { _all: true }, _max: { createdAt: true }, orderBy: { _sum: { totalCents: "desc" } }, take: 30 }),
    prisma.order.groupBy({ by: ["gameId"], where, _count: { _all: true } }),
    prisma.orderItem.groupBy({ by: ["packageId"], where: { order: { userId, status: { in: PAID } } }, _sum: { qty: true }, _count: { _all: true }, orderBy: { _count: { packageId: "desc" } }, take: 10 }),
  ]);

  const gameIds = byGame.map((g) => g.gameId);
  const games = gameIds.length
    ? await prisma.game.findMany({ where: { id: { in: gameIds } }, select: { id: true, name: true, slug: true, cover: true } })
    : [];
  const gameMap = new Map(games.map((g) => [g.id, g]));
  const byGameRows: GameSpendRow[] = byGame.map((g) => ({
    gameId: g.gameId,
    name: gameMap.get(g.gameId)?.name ?? `#${g.gameId}`,
    slug: gameMap.get(g.gameId)?.slug ?? "",
    cover: gameMap.get(g.gameId)?.cover ?? "",
    orders: g._count._all,
    spentCents: g._sum.totalCents ?? 0,
    lastAt: g._max.createdAt,
  }));

  const pkgIds = itemGroups.map((g) => g.packageId);
  const pkgs = pkgIds.length
    ? await prisma.package.findMany({ where: { id: { in: pkgIds } }, select: { id: true, name: true, game: { select: { name: true, slug: true } } } })
    : [];
  const pkgMap = new Map(pkgs.map((p) => [p.id, p]));
  const topPackages: PackageFreqRow[] = itemGroups.map((g) => ({
    packageId: g.packageId,
    packageName: pkgMap.get(g.packageId)?.name ?? `#${g.packageId}`,
    gameName: pkgMap.get(g.packageId)?.game.name ?? "",
    gameSlug: pkgMap.get(g.packageId)?.game.slug ?? "",
    times: g._count._all,
    qty: g._sum.qty ?? 0,
  }));

  return {
    totalSpentCents: agg._sum.totalCents ?? 0,
    totalOrders: agg._count._all,
    gamesCount: gameGroups.length,
    byGame: byGameRows,
    topPackages,
  };
}
