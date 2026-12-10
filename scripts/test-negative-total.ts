import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { computeDiscounts } from "@/lib/discounts";
import { setSetting } from "@/lib/settings";

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = "") => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x); } };

async function main() {
  assertTestDb();
  await setSetting("module_points", "1");
  await setSetting("module_discount", "1");
  await setSetting("points_max_pay_percent", "5");
  await prisma.user.update({ where: { id: 2 }, data: { points: 10000 } });
  await prisma.discountCode.deleteMany({ where: { code: "TESTFREE100" } });
  await prisma.discountCode.create({ data: { code: "TESTFREE100", percent: 100, active: true } });

  const d = await computeDiscounts({ userId: 2, gross: 10000, promoCode: "TESTFREE100", usePoints: 99999 });
  ok("mã 100% -> discount = gross", d.discountCents === 10000, JSON.stringify(d));
  ok("điểm vẫn tính 500 (trần 5%)", d.pointsToUse === 500, String(d.pointsToUse));
  ok("TỔNG CHẶN Ở 0, không âm", d.total === 0, String(d.total));

  await prisma.discountCode.deleteMany({ where: { code: "TESTFREE100" } });
  console.log(`\nKẾT QUẢ: ${pass} PASS, ${fail} FAIL`);
  if (fail) process.exit(1);
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
