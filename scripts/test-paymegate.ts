import crypto from "crypto";
import http from "node:http";
import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { setSetting } from "@/lib/settings";
import {
  sealSecret, paymegateVerifySignature, paymegateDecimalToCents,
  settlePaymegateDeposit, paymegateCreateOrder, paymegatePing, pollPaymegateDeposit,
  type PaymegateConfig, type PaymegateOrder,
} from "@/lib/gateways";
assertTestDb();
let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = "") => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x); } };

// 1) Chữ ký webhook: Base64url HMAC-SHA256(secret, "<ts>.<body>")
const secret = "pmg_whsec_test_1234567890";
const body = JSON.stringify({ id: "evt-1", type: "order.paid", orderUUID: "uuid-1", externalId: "PMG-A" });
const ts = String(Math.floor(Date.now() / 1000));
const sig = crypto.createHmac("sha256", secret).update(`${ts}.${body}`).digest("base64url");
ok("chữ ký đúng -> hợp lệ", paymegateVerifySignature(secret, ts, body, sig));
ok("body bị sửa -> loại", !paymegateVerifySignature(secret, ts, body + " ", sig));
ok("quá 5 phút -> loại", !paymegateVerifySignature(secret, String(Math.floor(Date.now() / 1000) - 600), body, sig));
ok("secret sai -> loại", !paymegateVerifySignature("secret-khac", ts, body, sig));

// 2) Decimal -> cents
ok("'49.00' -> 4900", paymegateDecimalToCents("49.00") === 4900);
ok("'49.5' -> 4950", paymegateDecimalToCents("49.5") === 4950);
ok("'49' -> 4900", paymegateDecimalToCents("49") === 4900);
ok("'0.07' -> 7", paymegateDecimalToCents("0.07") === 7);
ok("'1.230' -> 123", paymegateDecimalToCents("1.230") === 123);
ok("'1.234' -> null", paymegateDecimalToCents("1.234") === null);
ok("'abc' -> null", paymegateDecimalToCents("abc") === null);

// 3) Mock server PayMeGate + settle qua DB
const mockOrders = new Map<string, PaymegateOrder>();
const server = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => { raw += c; });
  req.on("end", () => {
    const send = (code: number, obj: unknown) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };
    if (req.headers["x-api-key"] !== "pmg_test_key") return send(401, { success: false, error: { code: "unauthorized", message: "Authentication required", requestId: "r1" } });
    if (req.method === "POST" && req.url === "/v1/orders") {
      const b = JSON.parse(raw) as { amount: string; currency: string; externalId: string };
      const order: PaymegateOrder = { orderUUID: "uuid-1", checkoutUrl: "https://checkout.paymegate.example/uuid-1", status: "UNPAID", amount: b.amount, currency: b.currency, externalId: b.externalId };
      mockOrders.set("uuid-1", order);
      return send(201, { success: true, data: { order } });
    }
    if (req.method === "GET" && req.url === "/v1/orders/uuid-1") {
      const o = mockOrders.get("uuid-1");
      return send(200, { success: true, data: { order: o } });
    }
    if (req.method === "GET" && req.url === "/v1/payment-methods") {
      return send(200, { success: true, data: { methods: [{ key: "stripe" }, { key: "crypto" }] } });
    }
    return send(404, { success: false, error: { code: "not_found", message: "Not found", requestId: "r2" } });
  });
});

async function main() {
  await new Promise<void>((r) => server.listen(4572, () => r()));
  process.env.PAYMEGATE_API_URL = "http://127.0.0.1:4572";
  const cfg: PaymegateConfig = { enabled: true, configured: true, apiKey: "pmg_test_key", webhookSecret: secret };

  const created = await paymegateCreateOrder(cfg, { amountCents: 5000, externalId: "PMG-A", description: "Nap vi", backUrl: "https://bntgame.com/account/deposit/PMG-A", customerEmail: "demo@bnttopup.local" });
  ok("tạo order -> checkoutUrl + orderUUID", created.orderUUID === "uuid-1" && String(created.checkoutUrl).includes("uuid-1"), JSON.stringify(created));
  const ping = await paymegatePing(cfg);
  ok("ping -> ok, đếm 2 phương thức", ping.ok && ping.detail.includes("2"), ping.detail);
  const badPing = await paymegatePing({ ...cfg, apiKey: "sai-key" });
  ok("ping key sai -> không ok", !badPing.ok, badPing.detail);

  const user = await prisma.user.findFirstOrThrow({ where: { email: "demo@bnttopup.local" } });
  const bal0 = (await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).balanceCents;
  async function mkDep(code: string, cents: number, orderUUID: string) {
    return prisma.depositRequest.create({ data: { code, userId: user.id, amountCents: cents, method: "PAYMEGATE", providerData: JSON.stringify({ orderUUID, checkoutUrl: "https://checkout.paymegate.example/" + orderUUID }) } });
  }
  const paidOrder = (over: Partial<PaymegateOrder>): PaymegateOrder => ({ orderUUID: "uuid-A", externalId: "PMG-A", status: "PAID", amount: "50.00", currency: "USD", ...over });

  const d1 = await mkDep("PMG-A", 5000, "uuid-A");
  let r = await settlePaymegateDeposit(d1.id, paidOrder({}));
  ok("PAID đủ tiền -> credited", r.ok && r.reason === "credited", JSON.stringify(r));
  r = await settlePaymegateDeposit(d1.id, paidOrder({}));
  ok("settle lần 2 -> already, không cộng trùng", r.reason === "already", JSON.stringify(r));

  const d2 = await mkDep("PMG-B", 5000, "uuid-B");
  r = await settlePaymegateDeposit(d2.id, paidOrder({ orderUUID: "uuid-B", externalId: "PMG-B" }), 3000);
  ok("PAID nhưng thực nhận thiếu -> underpaid, không cộng", !r.ok && r.reason === "underpaid", JSON.stringify(r));
  ok("lệnh thiếu tiền vẫn PENDING chờ đối soát", (await prisma.depositRequest.findUniqueOrThrow({ where: { id: d2.id } })).status === "PENDING");

  const d3 = await mkDep("PMG-C", 5000, "uuid-C");
  r = await settlePaymegateDeposit(d3.id, paidOrder({ orderUUID: "uuid-C", externalId: "PMG-KHAC" }));
  ok("externalId lệch -> external_mismatch", !r.ok && r.reason === "external_mismatch", JSON.stringify(r));
  r = await settlePaymegateDeposit(d3.id, paidOrder({ orderUUID: "uuid-LA", externalId: "PMG-C" }));
  ok("orderUUID lạ -> order_mismatch", !r.ok && r.reason === "order_mismatch", JSON.stringify(r));
  r = await settlePaymegateDeposit(d3.id, paidOrder({ orderUUID: "uuid-C", externalId: "PMG-C", amount: "60.00" }));
  ok("số tiền lệch lệnh -> amount_mismatch", !r.ok && r.reason === "amount_mismatch", JSON.stringify(r));
  r = await settlePaymegateDeposit(d3.id, paidOrder({ orderUUID: "uuid-C", externalId: "PMG-C", status: "EXPIRED" }));
  ok("EXPIRED -> đóng REJECTED", r.ok && (await prisma.depositRequest.findUniqueOrThrow({ where: { id: d3.id } })).status === "REJECTED", JSON.stringify(r));

  // Poll qua API mock: order uuid-1 chuyển PAID -> lệnh tự chốt
  await setSetting("paymegate_api_key", sealSecret("pmg_test_key"));
  await setSetting("paymegate_webhook_secret", sealSecret(secret));
  await setSetting("pay_paymegate_enabled", "1");
  const d4 = await mkDep("PMG-D", 5000, "uuid-1");
  mockOrders.set("uuid-1", { orderUUID: "uuid-1", checkoutUrl: "https://checkout.paymegate.example/uuid-1", status: "PAID", amount: "50.00", currency: "USD", externalId: "PMG-D" });
  r = await pollPaymegateDeposit(d4.id);
  ok("poll thấy PAID -> credited", r.ok && r.reason === "credited", JSON.stringify(r));

  const bal1 = (await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).balanceCents;
  ok("số dư chỉ tăng đúng 5000 x 2 lệnh chuẩn", bal1 - bal0 === 10000, `${bal0} -> ${bal1}`);

  server.close();
  console.log(`\nKẾT QUẢ: ${pass} PASS, ${fail} FAIL`);
  if (fail) process.exit(1);
  await prisma.$disconnect();
}
main().catch(async (e) => { console.error(e); server.close(); await prisma.$disconnect(); process.exit(1); });
