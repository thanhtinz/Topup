// Tắt các game thuộc nhóm KHÔNG đồng bộ (app live + Telegram trùng) đang còn bật.
// Chỉ tắt (active=false) — không xoá dữ liệu, bật lại được trong admin. Chạy được cả local lẫn production.
import { prisma } from "../src/lib/db";
import { isSyncSkippedGame } from "../src/lib/providers";

async function main() {
  const games = await prisma.game.findMany({ where: { active: true }, select: { id: true, name: true, slug: true } });
  // Game Telegram slug "telegram" là khu Telegram CHÍNH THỨC (module telegram.ts quản lý) — không tắt.
  const targets = games.filter((g) => g.slug !== "telegram" && isSyncSkippedGame(g.name));
  for (const g of targets) {
    await prisma.game.update({ where: { id: g.id }, data: { active: false } });
    console.log(`đã tắt: #${g.id} ${g.name}`);
  }
  console.log(`tổng: ${targets.length} game`);
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
