import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { partialRefund } from "@/lib/orders";

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = "") => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x); } };

async function main() {
  assertTestDb();
  const user = await prisma.user.findUnique({ where: { id: 2 } });
  const game = await prisma.game.findFirst({ select: { id: true } });
  const before = user!.balanceCents;
  const o = await prisma.order.create({ data: { code: `PR-${Date.now()}`, userId: 2, gameId: game!.id, totalCents: 500, pointsUsed: 0, status: "PROCESSING" } });
  // Giao 2/5 -> hoàn 3/5 của 500 = 300
  await partialRefund({ id: o.id, userId: 2, code: o.code, totalCents: 500, pointsUsed: 0 }, 2, 5);
  const u2 = await prisma.user.findUnique({ where: { id: 2 } });
  ok("hoàn đúng 300 về ví", u2!.balanceCents === before + 300, `${before} -> ${u2!.balanceCents}`);
  const o2 = await prisma.order.findUnique({ where: { id: o.id } });
  ok("đơn sang PARTIAL", o2?.status === "PARTIAL", o2?.status);
  // Gọi lại lần nữa: không hoàn trùng
  await partialRefund({ id: o.id, userId: 2, code: o.code, totalCents: 500, pointsUsed: 0 }, 2, 5);
  const u3 = await prisma.user.findUnique({ where: { id: 2 } });
  ok("gọi lại không hoàn trùng", u3!.balanceCents === before + 300, `${u3!.balanceCents}`);
  console.log(`\nKẾT QUẢ: ${pass} PASS, ${fail} FAIL`);
  if (fail) process.exit(1);
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
