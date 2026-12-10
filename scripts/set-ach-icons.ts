import { prisma } from "@/lib/db";

const DEFS = [
  { code: "first-purchase", nameVi: "Lần đầu tiên", nameEn: "First Purchase", descVi: "Hoàn thành đơn nạp đầu tiên của bạn.", descEn: "Complete your first top-up order.", metric: "ORDERS", threshold: 1, rewardPoints: 10, sortOrder: 1, iconUrl: "/uploads/ach3-first-purchase.webp" },
  { code: "spender-starter", nameVi: "Chịu chi", nameEn: "Warm-Up Spender", descVi: "Tổng tiền đã chi đạt $3.", descEn: "Reach $3 in total spending.", metric: "SPENT", threshold: 300, rewardPoints: 25, sortOrder: 2, iconUrl: "/uploads/ach2-spender-starter.webp" },
  { code: "explorer-3", nameVi: "Người khám phá", nameEn: "Explorer", descVi: "Nạp cho 3 game khác nhau.", descEn: "Top up 3 different games.", metric: "GAMES", threshold: 3, rewardPoints: 15, sortOrder: 3, iconUrl: "/uploads/ach3-explorer-3.webp" },
  { code: "wanderer-5", nameVi: "Lữ khách", nameEn: "Wanderer", descVi: "Nạp cho 5 game khác nhau.", descEn: "Top up 5 different games.", metric: "GAMES", threshold: 5, rewardPoints: 25, sortOrder: 4, iconUrl: "/uploads/ach3-wanderer-5.webp" },
  { code: "regular-10", nameVi: "Khách quen", nameEn: "Regular", descVi: "Hoàn thành 10 đơn nạp.", descEn: "Complete 10 top-up orders.", metric: "ORDERS", threshold: 10, rewardPoints: 25, sortOrder: 5, iconUrl: "/uploads/ach3-regular-10.webp" },
  { code: "generous-25", nameVi: "Hào phóng", nameEn: "Generous", descVi: "Tổng tiền đã chi đạt $25.", descEn: "Reach $25 in total spending.", metric: "SPENT", threshold: 2500, rewardPoints: 40, sortOrder: 6, iconUrl: "/uploads/ach3-generous-25.webp" },
  { code: "game-collector", nameVi: "Nhà sưu tầm game", nameEn: "Game Collector", descVi: "Nạp cho 10 game khác nhau.", descEn: "Top up 10 different games.", metric: "GAMES", threshold: 10, rewardPoints: 50, sortOrder: 7, iconUrl: "/uploads/ach3-game-collector.webp" },
  { code: "loyal-gamer", nameVi: "Game thủ trung thành", nameEn: "Loyal Gamer", descVi: "Hoàn thành 20 đơn nạp.", descEn: "Complete 20 top-up orders.", metric: "ORDERS", threshold: 20, rewardPoints: 50, sortOrder: 8, iconUrl: "/uploads/ach3-loyal-gamer.webp" },
  { code: "bottomless-100", nameVi: "Ví không đáy", nameEn: "Bottomless Wallet", descVi: "Tổng tiền đã chi đạt $100.", descEn: "Reach $100 in total spending.", metric: "SPENT", threshold: 10000, rewardPoints: 75, sortOrder: 9, iconUrl: "/uploads/ach3-bottomless-100.webp" },
  { code: "veteran-50", nameVi: "Cựu binh", nameEn: "Veteran", descVi: "Hoàn thành 50 đơn nạp.", descEn: "Complete 50 top-up orders.", metric: "ORDERS", threshold: 50, rewardPoints: 100, sortOrder: 10, iconUrl: "/uploads/ach3-veteran-50.webp" },
  { code: "game-sage-20", nameVi: "Bách khoa game", nameEn: "Game Sage", descVi: "Nạp cho 20 game khác nhau.", descEn: "Top up 20 different games.", metric: "GAMES", threshold: 20, rewardPoints: 100, sortOrder: 11, iconUrl: "/uploads/ach3-game-sage-20.webp" },
  { code: "warlord-100", nameVi: "Chiến thần nạp", nameEn: "Top-Up Warlord", descVi: "Hoàn thành 100 đơn nạp.", descEn: "Complete 100 top-up orders.", metric: "ORDERS", threshold: 100, rewardPoints: 200, sortOrder: 12, iconUrl: "/uploads/ach3-warlord-100.webp" },
  { code: "big-spender", nameVi: "Đại gia", nameEn: "Big Spender", descVi: "Tổng tiền đã chi đạt $500.", descEn: "Reach $500 in total spending.", metric: "SPENT", threshold: 50000, rewardPoints: 100, sortOrder: 13, iconUrl: "/uploads/ach3-big-spender.webp" },
  { code: "collection-king-35", nameVi: "Vua sưu tầm", nameEn: "Collection King", descVi: "Nạp cho 35 game khác nhau.", descEn: "Top up 35 different games.", metric: "GAMES", threshold: 35, rewardPoints: 200, sortOrder: 14, iconUrl: "/uploads/ach3-collection-king-35.webp" },
  { code: "unstoppable-200", nameVi: "Không ngừng nghỉ", nameEn: "Unstoppable", descVi: "Hoàn thành 200 đơn nạp.", descEn: "Complete 200 top-up orders.", metric: "ORDERS", threshold: 200, rewardPoints: 350, sortOrder: 15, iconUrl: "/uploads/ach3-unstoppable-200.webp" },
  { code: "tycoon-1000", nameVi: "Phú hào", nameEn: "Tycoon", descVi: "Tổng tiền đã chi đạt $1.000.", descEn: "Reach $1,000 in total spending.", metric: "SPENT", threshold: 100000, rewardPoints: 250, sortOrder: 16, iconUrl: "/uploads/ach3-tycoon-1000.webp" },
  { code: "library-master-50", nameVi: "Chủ nhân thư viện", nameEn: "Library Master", descVi: "Nạp cho 50 game khác nhau.", descEn: "Top up 50 different games.", metric: "GAMES", threshold: 50, rewardPoints: 350, sortOrder: 17, iconUrl: "/uploads/ach3-library-master-50.webp" },
  { code: "legend", nameVi: "Huyền thoại", nameEn: "Legend", descVi: "Tổng tiền đã chi đạt $2.000 — đỉnh cao của BNT Game.", descEn: "Reach $2,000 in total spending — the pinnacle of BNT Game.", metric: "SPENT", threshold: 200000, rewardPoints: 500, sortOrder: 18, iconUrl: "/uploads/ach3-legend.webp" },
  { code: "living-legend-500", nameVi: "Huyền thoại sống", nameEn: "Living Legend", descVi: "Hoàn thành 500 đơn nạp.", descEn: "Complete 500 top-up orders.", metric: "ORDERS", threshold: 500, rewardPoints: 750, sortOrder: 19, iconUrl: "/uploads/ach3-living-legend-500.webp" },
  { code: "god-of-wealth-5000", nameVi: "Thần tài", nameEn: "God of Wealth", descVi: "Tổng tiền đã chi đạt $5.000.", descEn: "Reach $5,000 in total spending.", metric: "SPENT", threshold: 500000, rewardPoints: 1000, sortOrder: 20, iconUrl: "/uploads/ach3-god-of-wealth-5000.webp" },
];

async function main() {
  await prisma.achievement.deleteMany({ where: { code: "test-spender" } });
  for (const d of DEFS) {
    const { iconUrl, sortOrder, ...create } = d;
    await prisma.achievement.upsert({
      where: { code: d.code },
      create: { ...create, iconUrl, sortOrder },
      update: { iconUrl, sortOrder },
    });
  }
  const rows = await prisma.achievement.findMany({ select: { code: true, iconUrl: true }, orderBy: { sortOrder: "asc" } });
  console.log("TOTAL", rows.length);
  console.log(rows.map((r) => `${r.code}=${r.iconUrl}`).join("\n"));
}

main().finally(() => prisma.$disconnect());
