import { prisma } from "../src/lib/db";
import { matchImage } from "../src/lib/pkg-images";

// Phân tích (chỉ đọc): số gói thiếu ảnh có thể mượn từ gói khác CÙNG game — gồm cả cùng nhà cung cấp khác vùng.
async function main() {
  const rows = await prisma.package.findMany({
    where: { active: true },
    select: { id: true, gameId: true, provider: true, name: true, region: true, method: true, imageUrl: true, game: { select: { name: true } } },
  });
  const byGame = new Map<number, typeof rows>();
  for (const r of rows) {
    const arr = byGame.get(r.gameId) ?? [];
    arr.push(r);
    byGame.set(r.gameId, arr);
  }
  let missing = 0, exactDonor = 0, matchable = 0;
  const unmatchedByGame = new Map<string, number>();
  for (const pkgs of byGame.values()) {
    const donors = pkgs.filter((p) => p.imageUrl && p.imageUrl.trim());
    const needy = pkgs.filter((p) => !p.imageUrl || !p.imageUrl.trim());
    missing += needy.length;
    for (const t of needy) {
      const exact = donors.some((d) => d.name.trim().toLowerCase() === t.name.trim().toLowerCase());
      if (exact) exactDonor++;
      const url = matchImage(t as never, donors as never);
      if (url) matchable++;
      else {
        const g = (t as { game: { name: string } }).game.name;
        unmatchedByGame.set(g, (unmatchedByGame.get(g) ?? 0) + 1);
      }
    }
  }
  console.log(JSON.stringify({ total: rows.length, missing, exactDonor, matchable }, null, 1));
  console.log("top games still unmatched:");
  for (const [g, n] of [...unmatchedByGame.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15)) console.log(`  ${n}\t${g}`);
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
