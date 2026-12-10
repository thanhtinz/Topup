import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { failOrderWithRefund } from "@/lib/orders";

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = "") => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x); } };

async function main() {
  assertTestDb();
  const stamp = Date.now();
  const code = `REL${stamp}`;
  await prisma.discountCode.create({ data: { code, percent: 10, active: true, maxUses: 1, usedCount: 1 } });
  const game = await prisma.game.findFirst({ select: { id: true } });
  const before = (await prisma.user.findUnique({ where: { id: 2 } }))!.balanceCents;
  const o = await prisma.order.create({ data: { code: `PR3-${stamp}`, userId: 2, gameId: game!.id, totalCents: 1000, pointsUsed: 0, status: "PROCESSING", promoCode: code } });

  await failOrderWithRefund(o.id, 2, o.code);
  const dc = await prisma.discountCode.findUnique({ where: { code } });
  ok("hoàn đơn -> trả lại lượt dùng mã (usedCount 1 -> 0)", dc?.usedCount === 0, String(dc?.usedCount));
  const u1 = (await prisma.user.findUnique({ where: { id: 2 } }))!.balanceCents;
  ok("tiền hoàn đúng 1000", u1 === before + 1000, `${before} -> ${u1}`);
  const oAfter = await prisma.order.findUnique({ where: { id: o.id } });
  ok("đơn REFUNDED", oAfter?.status === "REFUNDED", oAfter?.status);

  // Gọi lại failOrderWithRefund: không hoàn trùng, không trừ lại lượt mã
  await failOrderWithRefund(o.id, 2, o.code);
  const u2 = (await prisma.user.findUnique({ where: { id: 2 } }))!.balanceCents;
  const dc2 = await prisma.discountCode.findUnique({ where: { code } });
  ok("gọi lại: tiền không đổi", u2 === u1, `${u1} -> ${u2}`);
  ok("gọi lại: usedCount vẫn 0", dc2?.usedCount === 0, String(dc2?.usedCount));

  console.log(`\nKẾT QUẢ: ${pass} PASS, ${fail} FAIL`);
  if (fail) process.exit(1);
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
