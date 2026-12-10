import { prisma } from "@/lib/db";

async function main() {
  const g = await prisma.giftCodeGame.upsert({
    where: { slug: "free-fire-shot" },
    create: { slug: "free-fire-shot", name: "Free Fire", platform: "Roblox", publisher: "Garena", redeemGuide: "Mở Free Fire, vào mục Sự kiện → Giftcode, dán mã và bấm Xác nhận.", sourceUrl: "https://rallycodes.com/games/free-fire/", sourceUpdatedAt: new Date(), lastSyncAt: new Date() },
    update: { lastSyncAt: new Date() },
    select: { id: true },
  });
  for (const code of ["SHOTCODE2026", "BOOYAHSHOT"]) {
    await prisma.giftCode.upsert({
      where: { gameId_code: { gameId: g.id, code } },
      create: { gameId: g.id, code, status: "ACTIVE" },
      update: { status: "ACTIVE", hidden: false },
    });
  }
  await prisma.giftCode.upsert({
    where: { gameId_code: { gameId: g.id, code: "OLDCODE2025" } },
    create: { gameId: g.id, code: "OLDCODE2025", status: "EXPIRED" },
    update: { status: "EXPIRED", hidden: false },
  });
  console.log("FIXTURE_OK");
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
