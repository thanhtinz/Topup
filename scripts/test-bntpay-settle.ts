import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { settleBntpayDeposit, settleBntpayDepositTx } from "@/lib/gateways";

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = "") => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x); } };

async function main() {
  assertTestDb();
  const stamp = Date.now();
  const mkDep = (code: string) => prisma.depositRequest.create({ data: { code, userId: 2, method: "BNTPAY", amountCents: 8000, status: "PENDING" } });
  const bal = async () => (await prisma.user.findUnique({ where: { id: 2 } }))!.balanceCents;
  const b0 = await bal();

  // 1) CONFIRMED có paidAmount 50 -> cộng 5000 (theo số thực trả, không theo yêu cầu 8000)
  const d1 = await mkDep(`BP1-${stamp}`);
  const r1 = await settleBntpayDeposit(d1.id, { status: "CONFIRMED", paidAmount: 50 });
  ok("có paidAmount: credited", r1.ok && r1.reason === "credited", JSON.stringify(r1));
  ok("cộng đúng 5000 theo paidAmount", (await bal()) === b0 + 5000, String(await bal()));

  // 2) CONFIRMED thiếu cả hai trường tiền -> KHÔNG cộng, amount_missing
  const d2 = await mkDep(`BP2-${stamp}`);
  const r2 = await settleBntpayDeposit(d2.id, { status: "CONFIRMED" });
  ok("thiếu số tiền: amount_missing", !r2.ok && r2.reason === "amount_missing", JSON.stringify(r2));
  ok("thiếu số tiền: ví không đổi", (await bal()) === b0 + 5000);
  const d2After = await prisma.depositRequest.findUnique({ where: { id: d2.id } });
  ok("thiếu số tiền: lệnh vẫn PENDING chờ đối soát", d2After?.status === "PENDING", d2After?.status);

  // 3) Receipt + settle cùng giao dịch: văng lỗi giữa chừng -> cả hai cùng rollback
  const d3 = await mkDep(`BP3-${stamp}`);
  const ref = `bntpay:evt-${stamp}`;
  await prisma.$transaction(async (tx) => {
    await tx.webhookReceipt.create({ data: { ref } });
    await settleBntpayDepositTx(tx, d3.id, { status: "CONFIRMED", paidAmount: 10 });
    throw new Error("CRASH_SIM");
  }).catch(() => undefined);
  const receipt = await prisma.webhookReceipt.findUnique({ where: { ref } });
  ok("sập giữa chừng: receipt không tồn tại", receipt === null);
  ok("sập giữa chừng: tiền không cộng", (await bal()) === b0 + 5000);
  const d3After = await prisma.depositRequest.findUnique({ where: { id: d3.id } });
  ok("sập giữa chừng: lệnh vẫn PENDING (thử lại được)", d3After?.status === "PENDING", d3After?.status);

  console.log(`\nKẾT QUẢ: ${pass} PASS, ${fail} FAIL`);
  if (fail) process.exit(1);
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
