import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { spend30dCents } from "@/lib/points";

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = "") => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x); } };

async function main() {
  assertTestDb();
  const stamp = Date.now();
  const u = await prisma.user.create({ data: { name: "sp", email: `sp${stamp}@t.local`, passwordHash: "x" } });
  const game = await prisma.game.findFirst({ select: { id: true } });
  // Đơn DELIVERED 1000 + đơn PARTIAL 2000 đã hoàn 1500 (thực chi 500) + đơn REFUNDED 5000 (không tính)
  await prisma.order.create({ data: { code: `SP1-${stamp}`, userId: u.id, gameId: game!.id, status: "DELIVERED", totalCents: 1000 } });
  await prisma.order.create({ data: { code: `SP2-${stamp}`, userId: u.id, gameId: game!.id, status: "PARTIAL", totalCents: 2000 } });
  await prisma.walletTxn.create({ data: { userId: u.id, deltaCents: 1500, balanceAfter: 0, kind: "refund", ref: `SP2-${stamp}`, note: "Hoàn phần chưa giao" } });
  await prisma.order.create({ data: { code: `SP3-${stamp}`, userId: u.id, gameId: game!.id, status: "REFUNDED", totalCents: 5000 } });
  const spend = await spend30dCents(u.id);
  ok("spend30d = 1000 + (2000-1500) = 1500", spend === 1500, String(spend));
  console.log(`\nKẾT QUẢ: ${pass} PASS, ${fail} FAIL`);
  if (fail) process.exit(1);
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
