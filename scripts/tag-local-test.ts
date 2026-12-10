import { prisma } from "@/lib/db";
async function main() {
  const games = await prisma.game.findMany({ where: { active: true }, include: { _count: { select: { packages: true } } }, orderBy: { id: "asc" } });
  for (const g of games) console.log(g.slug, g._count.packages);
  const g = games.find((x) => x._count.packages >= 4);
  if (!g) { console.log("no game with >=4 pkgs"); return; }
  const pkgs = await prisma.package.findMany({ where: { gameId: g.id, active: true }, orderBy: { priceCents: "asc" } });
  const half = Math.ceil(pkgs.length / 2);
  for (let i = 0; i < pkgs.length; i++) await prisma.package.update({ where: { id: pkgs[i].id }, data: { platform: i < half ? "Mobile" : "PC" } });
  console.log("TAGGED", g.slug, pkgs.length);
}
main().then(() => process.exit(0)).catch((e) => { console.error(String(e)); process.exit(1); });
