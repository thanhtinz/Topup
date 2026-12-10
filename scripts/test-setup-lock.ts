import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = "") => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x); } };

async function trySetup(email: string) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(727271)`;
    const admins = await tx.user.count({ where: { role: "ADMIN", email: { startsWith: "race-admin" } } });
    if (admins > 0) return null;
    // Chờ một nhịp để hai giao dịch chồng nhau thật
    await new Promise((r) => setTimeout(r, 60));
    return tx.user.create({ data: { name: "Race Admin", email, passwordHash: "x", role: "ADMIN", active: true } });
  }).catch(() => null);
}

async function main() {
  assertTestDb();
  await prisma.user.deleteMany({ where: { email: { startsWith: "race-admin" } } });
  const stamp = Date.now();
  const [a, b] = await Promise.all([trySetup(`race-admin-a-${stamp}@t.local`), trySetup(`race-admin-b-${stamp}@t.local`)]);
  const created = [a, b].filter(Boolean);
  ok("hai lần setup đồng thời: đúng 1 admin được tạo", created.length === 1, String(created.length));
  const count = await prisma.user.count({ where: { email: { startsWith: "race-admin" } } });
  ok("DB có đúng 1 user race-admin", count === 1, String(count));
  console.log(`\nKẾT QUẢ: ${pass} PASS, ${fail} FAIL`);
  if (fail) process.exit(1);
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
