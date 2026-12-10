import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { claimAndCredit } from "@/lib/gateways";

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = "") => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x); } };

async function main() {
  assertTestDb();
  const user = await prisma.user.findUnique({ where: { id: 2 } });
  const before = user!.balanceCents;
  const dep = await prisma.depositRequest.create({ data: { code: `NAPTEST${Date.now()}`, userId: 2, method: "MANUAL", amountCents: 5000, status: "PENDING" } });
  const [r1, r2] = await Promise.all([
    prisma.$transaction((tx) => claimAndCredit(tx, dep.id, 5000, "Duyệt nạp test")),
    prisma.$transaction((tx) => claimAndCredit(tx, dep.id, 5000, "Duyệt nạp test")),
  ]);
  ok("đúng một trong hai lần duyệt thắng", (r1 === true) !== (r2 === true), `r1=${r1} r2=${r2}`);
  const u2 = await prisma.user.findUnique({ where: { id: 2 } });
  ok("tiền chỉ cộng một lần (+5000)", u2!.balanceCents === before + 5000, `${before} -> ${u2!.balanceCents}`);
  const d2 = await prisma.depositRequest.findUnique({ where: { id: dep.id } });
  ok("lệnh nạp APPROVED", d2?.status === "APPROVED", d2?.status);
  console.log(`\nKẾT QUẢ: ${pass} PASS, ${fail} FAIL`);
  if (fail) process.exit(1);
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
