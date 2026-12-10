import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { buyPackage } from "@/lib/orders";

async function main() {
  assertTestDb();
  await prisma.user.update({ where: { id: 2 }, data: { balanceCents: 1000000 } });
  const slugs = ["free-fire", "mobile-legends", "genshin-impact"];
  for (const slug of slugs) {
    const g = await prisma.game.findUnique({ where: { slug } });
    if (!g) { console.log("skip", slug); continue; }
    let p = await prisma.package.findFirst({ where: { gameId: g.id, provider: "MANUAL", name: { startsWith: "ShotPack" } } });
    if (!p) p = await prisma.package.create({ data: { gameId: g.id, name: `ShotPack ${slug}`, priceCents: 499, costCents: 450, provider: "MANUAL", active: true } });
    const times = slug === "free-fire" ? 4 : slug === "mobile-legends" ? 2 : 1;
    for (let i = 0; i < times; i++) await buyPackage({ userId: 2, packageId: p.id, qty: 1, fields: { uid: "123456789" } });
  }
  console.log("STATS_FIXTURE_OK");
}

main().catch((e) => { console.error(e); process.exit(1); });
