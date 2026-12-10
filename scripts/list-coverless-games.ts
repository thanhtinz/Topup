// Liệt kê game đang bật mà chưa có ảnh bìa (cover) + nguồn gói + số gói có ảnh riêng.
import { prisma } from "../src/lib/db";

async function main() {
  const games = await prisma.game.findMany({
    where: { active: true, cover: "" },
    select: {
      id: true, name: true, slug: true,
      packages: { select: { provider: true, imageUrl: true } },
    },
    orderBy: { id: "asc" },
  });
  console.log(`tổng game đang bật thiếu bìa: ${games.length}`);
  for (const g of games) {
    const providers = [...new Set(g.packages.map((p) => p.provider))].join(",");
    const withImg = g.packages.filter((p) => p.imageUrl).length;
    console.log(`#${g.id} | ${g.name} | slug=${g.slug} | providers=${providers} | pkgs=${g.packages.length} pkgsWithImg=${withImg}`);
  }
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
