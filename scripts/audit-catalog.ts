import { prisma } from "@/lib/db";
async function main() {
  const games = await prisma.game.findMany({ where: { active: true }, select: { name: true, slug: true, genre: true, soldCount: true }, orderBy: { name: "asc" } });
  console.log("ACTIVE", games.length);
  const suspect = games.filter((g) => /live|chat|voice|stream|casino|bet|slot|poker|dating|social|video|music|tv|movie|anime|manga|novel|vpn|proxy|premium|subscription|app$/i.test(g.name));
  console.log("SUSPECT", suspect.length);
  for (const g of suspect) console.log("-", g.name, "|", g.slug, "|", g.genre, "| sold", g.soldCount);
}
main().finally(() => prisma.$disconnect());
