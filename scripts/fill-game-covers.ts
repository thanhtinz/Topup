// Điền bìa cho các game đang bật còn trống bìa (đợt 2026-11-25: 4 game do RechargeGame tạo, nguồn này không có ảnh).
// ZZZ Top Up mượn bìa của game gốc Zenless Zone Zero; BGMI + Teamfight Tactics lấy từ SteamGridDB; Sniper Duels lấy icon Google Play (qua AppBrain).
import { prisma } from "../src/lib/db";

const COVERS: Record<string, string> = {
  bgmi: "https://cdn2.steamgriddb.com/grid/61bf2dfc818c5360f3e6fa4dd2d51b00.png",
  "sniper-duels": "https://lh3.googleusercontent.com/th7KHXVMgvdBqEau5hQw-ZrhbkfoDyn_sCU_Q4_gIUFG_EAycygKgTTr6s5DeLN6240DcOxeCGe_08KnqjGekgwJw8PK25XW0H5g",
  "teamfight-tactics": "https://cdn2.steamgriddb.com/icon/6de7c6c7a4ed71264211cc8f1d893034.png",
};

async function main() {
  const zzz = await prisma.game.findFirst({ where: { slug: "zenless-zone-zero" }, select: { cover: true } });
  if (zzz?.cover) COVERS["zenless-zone-zero-top-up"] = zzz.cover;
  for (const [slug, cover] of Object.entries(COVERS)) {
    const r = await prisma.game.updateMany({ where: { slug, cover: "" }, data: { cover } });
    console.log(`${slug}: ${r.count ? "đã điền bìa" : "bỏ qua (không trống hoặc không thấy)"}`);
  }
  const left = await prisma.game.count({ where: { active: true, cover: "" } });
  console.log(`còn lại game đang bật trống bìa: ${left}`);
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
