import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { makeSessionToken, verifySession } from "@/lib/crypto";

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = "") => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x); } };

async function main() {
  assertTestDb();
  const stamp = Date.now();
  const u = await prisma.user.create({ data: { name: "sv", email: `sv${stamp}@t.local`, passwordHash: "x" } });
  ok("user mới sessionVersion = 0", u.sessionVersion === 0, String(u.sessionVersion));
  const tok0 = makeSessionToken(u.id, u.role, u.sessionVersion);
  const v0 = verifySession(tok0);
  ok("token v0 đọc lại được, v=0", !!v0 && v0.v === 0);
  // Mô phỏng đúng điều kiện getCurrentUser: lệch version -> phiên chết
  const accepted = async (tok: string) => {
    const sess = verifySession(tok);
    if (!sess) return false;
    const user = await prisma.user.findUnique({ where: { id: sess.userId } });
    return !!user && sess.v === user.sessionVersion;
  };
  ok("trước khi đổi mật khẩu: phiên hợp lệ", await accepted(tok0));
  await prisma.user.update({ where: { id: u.id }, data: { passwordHash: "y", sessionVersion: { increment: 1 } } });
  ok("sau khi đặt lại mật khẩu: phiên cũ bị vô hiệu", !(await accepted(tok0)));
  const u2 = await prisma.user.findUnique({ where: { id: u.id } });
  const tok1 = makeSessionToken(u.id, u.role, u2!.sessionVersion);
  ok("phiên mới (v=1) hợp lệ", await accepted(tok1));
  console.log(`\nKẾT QUẢ: ${pass} PASS, ${fail} FAIL`);
  if (fail) process.exit(1);
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
