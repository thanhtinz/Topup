import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { computeDiscounts, claimPromoInTx } from "@/lib/discounts";
import { setSetting } from "@/lib/settings";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => { if (cond) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, extra); } };

async function main() {
  assertTestDb();
  await setSetting("module_points", "1");
  await setSetting("module_discount", "1");
  await setSetting("points_max_pay_percent", "5");
  await prisma.user.update({ where: { id: 2 }, data: { points: 10000 } });
  await prisma.discountCode.deleteMany({ where: { code: "TESTDISC10" } });
  const code = await prisma.discountCode.create({ data: { code: "TESTDISC10", percent: 10, active: true, maxUses: 1 } });

  // gross $100.00, promo 10%, xin dùng 99999 điểm -> trần 5% của gross = 500 điểm
  const d = await computeDiscounts({ userId: 2, gross: 10000, promoCode: "testdisc10", usePoints: 99999 });
  ok("promo giảm 10% trên gross (VIP=0)", d.discountCents === 1000, JSON.stringify(d));
  ok("điểm bị chặn ở trần 5% gross", d.pointsToUse === 500, String(d.pointsToUse));
  ok("tổng = gross - promo - điểm", d.total === 10000 - 1000 - 500, String(d.total));
  ok("promo trả về đúng mã", d.promo?.code === "TESTDISC10");

  // claim trong tx: lần 1 ok, lần 2 (maxUses=1) phải văng PROMO_INVALID
  await prisma.$transaction(async (tx) => { await claimPromoInTx(tx, d.promo); });
  const after = await prisma.discountCode.findUnique({ where: { id: code.id } });
  ok("claim tăng usedCount lên 1", after?.usedCount === 1);
  let threw = "";
  try {
    await prisma.$transaction(async (tx) => { await claimPromoInTx(tx, d.promo); });
  } catch (e) { threw = e instanceof Error ? e.message : String(e); }
  ok("claim lần 2 bị chặn PROMO_INVALID", threw === "PROMO_INVALID", threw);

  // mã đã hết lượt -> computeDiscounts cũng chặn từ đầu
  threw = "";
  try { await computeDiscounts({ userId: 2, gross: 10000, promoCode: "TESTDISC10" }); } catch (e) { threw = e instanceof Error ? e.message : String(e); }
  ok("mã hết lượt bị chặn ở computeDiscounts", threw === "PROMO_INVALID", threw);

  // mã sai -> PROMO_INVALID; không mã không điểm -> tổng = gross
  threw = "";
  try { await computeDiscounts({ userId: 2, gross: 5000, promoCode: "SAI123" }); } catch (e) { threw = e instanceof Error ? e.message : String(e); }
  ok("mã sai bị chặn", threw === "PROMO_INVALID", threw);
  const plain = await computeDiscounts({ userId: 2, gross: 5000 });
  ok("không giảm gì thì tổng = gross", plain.total === 5000 && plain.pointsToUse === 0);

  await prisma.discountCode.deleteMany({ where: { code: "TESTDISC10" } });
  console.log(`\nKẾT QUẢ: ${pass} PASS, ${fail} FAIL`);
  if (fail) process.exit(1);
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
