import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { refundOrder, partialRefund } from "@/lib/orders";

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = "") => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x); } };

async function main() {
  assertTestDb();
  const stamp = Date.now();
  const pkg = await prisma.package.findFirst({ where: { active: true } });
  const sale = await prisma.flashSale.create({ data: { name: `FS ${stamp}`, startsAt: new Date(Date.now() - 3600e3), endsAt: new Date(Date.now() + 3600e3) } });
  const fi = await prisma.flashSaleItem.create({ data: { flashSaleId: sale.id, packageId: pkg!.id, salePriceCents: 100, stockLimit: 10, soldCount: 5 } });
  const game = await prisma.game.findFirst({ select: { id: true } });

  // Hoàn toàn bộ đơn qty=2 -> soldCount 5 -> 3
  const o1 = await prisma.order.create({ data: { code: `FR1-${stamp}`, userId: 2, gameId: game!.id, totalCents: 200, status: "PROCESSING", items: { create: { packageId: pkg!.id, qty: 2, priceCents: 100, status: "PROCESSING", flashItemId: fi.id, fieldsJson: {} } } } });
  await refundOrder(o1.id);
  const fi1 = await prisma.flashSaleItem.findUnique({ where: { id: fi.id } });
  ok("hoàn toàn bộ: soldCount 5 -> 3", fi1?.soldCount === 3, String(fi1?.soldCount));

  // Hoàn một phần: giao 1/4 -> trả 3 lượt -> soldCount 3 -> 0 (không âm)
  const o2 = await prisma.order.create({ data: { code: `FR2-${stamp}`, userId: 2, gameId: game!.id, totalCents: 400, status: "PROCESSING", items: { create: { packageId: pkg!.id, qty: 4, priceCents: 100, status: "PROCESSING", flashItemId: fi.id, fieldsJson: {} } } } });
  await partialRefund({ id: o2.id, userId: 2, code: o2.code, totalCents: 400, pointsUsed: 0 }, 1, 4);
  const fi2 = await prisma.flashSaleItem.findUnique({ where: { id: fi.id } });
  ok("hoàn một phần: soldCount 3 -> 0 (GREATEST chặn âm)", fi2?.soldCount === 0, String(fi2?.soldCount));

  console.log(`\nKẾT QUẢ: ${pass} PASS, ${fail} FAIL`);
  if (fail) process.exit(1);
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
