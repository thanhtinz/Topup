// Tạo dòng Provider RECHARGEGAME nếu chưa có (tắt sẵn — admin điền khoá API rồi mới bật). Chạy được cả local lẫn production.
import { prisma } from "../src/lib/db";

async function main() {
  const p = await prisma.provider.upsert({
    where: { code: "RECHARGEGAME" },
    create: { code: "RECHARGEGAME", name: "RechargeGame", baseUrl: "https://api.rechargegame.games", markupPercent: 5, enabled: false },
    update: {},
  });
  console.log(`provider RECHARGEGAME id=${p.id} enabled=${p.enabled} hasKey=${!!p.apiKeyEnc}`);
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
