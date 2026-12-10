import { prisma } from "../src/lib/db";

// In các tên gói thiếu ảnh (duy nhất) của các game chỉ định — chỉ đọc.
async function main() {
  const pats = process.argv.slice(2);
  const games = await prisma.game.findMany({ where: { OR: pats.map((p) => ({ name: { contains: p, mode: "insensitive" as const } })) }, select: { id: true, name: true } });
  for (const g of games) {
    const pkgs = await prisma.package.findMany({ where: { gameId: g.id, active: true, OR: [{ imageUrl: null }, { imageUrl: "" }] }, select: { name: true } });
    const counts = new Map<string, number>();
    for (const p of pkgs) counts.set(p.name, (counts.get(p.name) ?? 0) + 1);
    console.log(`\n== ${g.name}: ${pkgs.length} missing, ${counts.size} distinct names`);
    for (const [n, c] of [...counts.entries()].sort((a, b) => b[1] - a[1])) console.log(`  ${c}x ${n}`);
  }
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
