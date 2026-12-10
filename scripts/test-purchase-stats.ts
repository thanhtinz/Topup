import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { buyPackage } from "@/lib/orders";
import { purchaseStats } from "@/lib/purchase-stats";

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = "") => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x); } };

async function main() {
  assertTestDb();
  await prisma.user.update({ where: { id: 2 }, data: { balanceCents: 1000000 } });
  const mk = async (slug: string, price: number) => {
    const g = await prisma.game.create({ data: { name: `Stats ${slug}`, slug, cover: "", active: true } });
    const p = await prisma.package.create({ data: { gameId: g.id, name: `Pack ${slug}`, priceCents: price, costCents: price - 10, provider: "MANUAL", active: true } });
    return { g, p };
  };
  const a = await mk("stats-a", 100);
  const b = await mk("stats-b", 250);

  const empty = await purchaseStats(2);
  ok("chưa mua: tổng chi 0", empty.totalSpentCents === 0 && empty.totalOrders === 0);

  await buyPackage({ userId: 2, packageId: a.p.id, qty: 2, fields: {} });
  await buyPackage({ userId: 2, packageId: a.p.id, qty: 1, fields: {} });
  await buyPackage({ userId: 2, packageId: b.p.id, qty: 1, fields: {} });

  const st = await purchaseStats(2);
  ok("tổng đơn = 3", st.totalOrders === 3, String(st.totalOrders));
  ok("tổng chi = 200+100+250 = 550", st.totalSpentCents === 550, String(st.totalSpentCents));
  ok("số game = 2", st.gamesCount === 2, String(st.gamesCount));
  ok("byGame sắp theo chi giảm dần: B(250) sau A(300)? A trước", st.byGame[0]?.gameId === a.g.id && st.byGame[0]?.spentCents === 300, JSON.stringify(st.byGame.map((x) => [x.gameId, x.spentCents])));
  ok("byGame A có 2 đơn", st.byGame[0]?.orders === 2);
  ok("gói thường mua nhất là Pack stats-a ×2 lần, qty 3", st.topPackages[0]?.packageId === a.p.id && st.topPackages[0]?.times === 2 && st.topPackages[0]?.qty === 3, JSON.stringify(st.topPackages[0]));

  const failedOrder = await prisma.order.findFirst({ where: { userId: 2 }, orderBy: { id: "desc" } });
  if (failedOrder) await prisma.order.update({ where: { id: failedOrder.id }, data: { status: "FAILED" } });
  const st2 = await purchaseStats(2);
  ok("đơn FAILED bị loại khỏi tổng", st2.totalOrders === 2 && st2.totalSpentCents === 300, `${st2.totalOrders}/${st2.totalSpentCents}`);

  console.log(`===== ${pass} PASS, ${fail} FAIL =====`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
