import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { userDiscountPercent, computeDiscounts } from "@/lib/discounts";
import { buyPackage } from "@/lib/orders";
import { setSetting } from "@/lib/settings";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => { if (cond) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, extra); } };

async function main() {
  assertTestDb();
  const user = await prisma.user.findUnique({ where: { email: "demo@bnttopup.local" } });
  if (!user) throw new Error("no demo user");
  const userId = user.id;
  const games = await prisma.game.findMany({ where: { active: true }, orderBy: { id: "asc" }, take: 2 });
  if (games.length < 2) throw new Error("need 2 games");
  const [g1, g2] = games;
  await prisma.userDiscount.deleteMany({ where: { userId } });
  await prisma.user.update({ where: { id: userId }, data: { balanceCents: 100000, points: 0 } });
  await setSetting("module_discount", "1");
  await setSetting("module_points", "0");

  // --- userDiscountPercent ---
  ok("chưa cấp -> 0%", (await userDiscountPercent(userId, g1.id)) === 0);
  const allRow = await prisma.userDiscount.create({ data: { userId, gameId: null, percent: 10 } });
  ok("dòng toàn site áp cho mọi game", (await userDiscountPercent(userId, g1.id)) === 10 && (await userDiscountPercent(userId, g2.id)) === 10);
  ok("dòng toàn site áp cả khi không có game (null)", (await userDiscountPercent(userId, null)) === 10);
  const g1Row = await prisma.userDiscount.create({ data: { userId, gameId: g1.id, percent: 25 } });
  ok("có cả 2 dòng khớp -> lấy % cao nhất, không cộng dồn", (await userDiscountPercent(userId, g1.id)) === 25);
  ok("dòng theo game không rò sang game khác", (await userDiscountPercent(userId, g2.id)) === 10);
  await prisma.userDiscount.update({ where: { id: g1Row.id }, data: { active: false } });
  ok("dòng đã tắt bị bỏ qua", (await userDiscountPercent(userId, g1.id)) === 10);
  await prisma.userDiscount.update({ where: { id: g1Row.id }, data: { active: true, expiresAt: new Date(Date.now() - 60000) } });
  ok("dòng hết hạn bị bỏ qua", (await userDiscountPercent(userId, g1.id)) === 10);
  await prisma.userDiscount.update({ where: { id: g1Row.id }, data: { expiresAt: null, percent: 150 } });
  ok("% lưu quá trần bị chặn ở 90", (await userDiscountPercent(userId, g1.id)) === 90);
  await prisma.userDiscount.delete({ where: { id: g1Row.id } });

  // --- computeDiscounts: lớp giảm riêng nằm sau VIP, trước mã ---
  const d1 = await computeDiscounts({ userId, gross: 10000, gameId: g2.id });
  ok("computeDiscounts: giảm riêng 10% của 10000 = 1000", d1.userDiscountCents === 1000 && d1.total === 9000, JSON.stringify(d1));
  await prisma.discountCode.deleteMany({ where: { code: "TESTUD10" } });
  await prisma.discountCode.create({ data: { code: "TESTUD10", percent: 10, active: true } });
  const d2 = await computeDiscounts({ userId, gross: 10000, gameId: g2.id, promoCode: "TESTUD10" });
  ok("mã giảm tính trên phần sau giảm riêng (9000 -> 900)", d2.discountCents === 900 && d2.total === 8100, JSON.stringify(d2));

  // --- buyPackage đầu-cuối: chốt userDiscountCents lên đơn + trừ ví đúng total ---
  const pkg = await prisma.package.create({
    data: { gameId: g1.id, name: "UD TEST PACK", priceCents: 2000, costCents: 1500, provider: "MANUAL", externalId: null, active: true },
  });
  const fieldsDef = (g1.fieldsJson as Array<{ key: string; required: boolean }> | null) ?? [];
  const fields: Record<string, string> = {};
  for (const f of fieldsDef) if (f.required) fields[f.key] = "testvalue";
  const mf = (g1.methodFieldsJson as Record<string, Array<{ key: string; required: boolean }>> | null) ?? {};
  for (const arr of Object.values(mf)) for (const f of arr) if (f.required) fields[f.key] = "testvalue";
  const balBefore = (await prisma.user.findUnique({ where: { id: userId }, select: { balanceCents: true } }))!.balanceCents;
  const order = await buyPackage({ userId, packageId: pkg.id, qty: 1, fields, clientRef: "web_testud_" + Date.now() });
  ok("đơn chốt userDiscountCents = 10% của 2000 = 200", order.userDiscountCents === 200, JSON.stringify({ u: order.userDiscountCents, total: order.totalCents }));
  ok("tổng đơn = 1800", order.totalCents === 1800, String(order.totalCents));
  const balAfter = (await prisma.user.findUnique({ where: { id: userId }, select: { balanceCents: true } }))!.balanceCents;
  ok("ví bị trừ đúng tổng sau giảm", balBefore - balAfter === 1800, `${balBefore} -> ${balAfter}`);

  // dọn dẹp
  await prisma.orderItem.deleteMany({ where: { orderId: order.id } });
  await prisma.order.delete({ where: { id: order.id } });
  await prisma.package.delete({ where: { id: pkg.id } });
  await prisma.discountCode.deleteMany({ where: { code: "TESTUD10" } });
  await prisma.userDiscount.deleteMany({ where: { userId } });
  await prisma.userDiscount.delete({ where: { id: allRow.id } }).catch(() => {});
  console.log(`== test-user-discounts: ${pass} PASS, ${fail} FAIL`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
}
main();
