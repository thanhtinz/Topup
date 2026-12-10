import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { buyPackage } from "@/lib/orders";
import { evaluateAchievements, achievementsForUser } from "@/lib/achievements";

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = "") => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x); } };

async function main() {
  assertTestDb();
  await prisma.user.update({ where: { id: 2 }, data: { balanceCents: 1000000, points: 0 } });
  const fp = await prisma.achievement.findUnique({ where: { code: "first-purchase" } });
  ok("seed có huy hiệu first-purchase", !!fp);
  const custom = await prisma.achievement.upsert({
    where: { code: "test-spender" },
    create: { code: "test-spender", nameVi: "Chi 3 đô", metric: "SPENT", threshold: 300, rewardPoints: 25, sortOrder: 99 },
    update: { threshold: 300, rewardPoints: 25, active: true },
  });

  const before = await evaluateAchievements(2);
  ok("chưa mua: không mở khoá gì", before.length === 0, before.join(","));

  const g = await prisma.game.create({ data: { name: "Ach Game", slug: "ach-game", cover: "", active: true } });
  const p = await prisma.package.create({ data: { gameId: g.id, name: "Ach Pack", priceCents: 200, costCents: 180, provider: "MANUAL", active: true } });
  await buyPackage({ userId: 2, packageId: p.id, qty: 1, fields: {} });

  const owned = await prisma.userAchievement.findMany({ where: { userId: 2 }, include: { achievement: true } });
  const codes = owned.map((o) => o.achievement.code);
  ok("mua đơn đầu: mở khoá first-purchase (hook trong buyPackage)", codes.includes("first-purchase"), codes.join(","));
  ok("chi $2 < $3: chưa mở test-spender", !codes.includes("test-spender"));

  const pts1 = (await prisma.user.findUnique({ where: { id: 2 }, select: { points: true } }))?.points ?? -1;
  ok("điểm thưởng first-purchase = 10", pts1 === 10, String(pts1));

  await buyPackage({ userId: 2, packageId: p.id, qty: 1, fields: {} });
  const owned2 = await prisma.userAchievement.findMany({ where: { userId: 2 }, include: { achievement: true } });
  ok("chi đủ $4: mở test-spender", owned2.some((o) => o.achievementId === custom.id));
  const pts2 = (await prisma.user.findUnique({ where: { id: 2 }, select: { points: true } }))?.points ?? -1;
  ok("điểm cộng test-spender 25 + Chịu chi 25", pts2 === 60, String(pts2));

  const again = await evaluateAchievements(2);
  ok("đánh giá lại không trao trùng", again.length === 0, again.join(","));
  const pts3 = (await prisma.user.findUnique({ where: { id: 2 }, select: { points: true } }))?.points ?? -1;
  ok("điểm không tăng khi đánh giá lại", pts3 === 60, String(pts3));

  const view = await achievementsForUser(2);
  const loyal = view.find((v) => v.code === "loyal-gamer");
  ok("view: loyal-gamer tiến độ 2/20, chưa mở", !!loyal && loyal.current === 2 && !loyal.unlocked, JSON.stringify(loyal));

  const notif = await prisma.notification.count({ where: { userId: 2, link: "/account/achievements" } });
  ok("có thông báo mở khoá huy hiệu", notif >= 2, String(notif));

  console.log(`===== ${pass} PASS, ${fail} FAIL =====`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
