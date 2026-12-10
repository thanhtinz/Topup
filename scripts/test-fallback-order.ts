// Kiểm chứng đầu-cuối luồng mua tự lùi nguồn: nguồn rẻ nhất (Eris) bị 401 dứt điểm
// → đơn tự chuyển sang nguồn rẻ thứ hai (RechargeGame) và ghi fulfillProvider đúng.
import { createServer } from "node:http";
import { assertTestDb } from "./guard";
import { prisma } from "../src/lib/db";
import { encryptSecret } from "../src/lib/crypto";
import { buyPackage } from "../src/lib/orders";

assertTestDb();

// Mock Eris: khoá đúng là eris_test_key — provider sẽ cấu hình khoá SAI để nhận 401.
const erisServer = createServer((req, res) => {
  const send = (code: number, body: unknown) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
  if (req.headers["x-api-key"] !== "eris_test_key") return send(401, { message: "bad key" });
  return send(200, { code: 200, data: {} });
});
// Mock RechargeGame: chỉ cần /v1/orders trả pending.
const rgServer = createServer((req, res) => {
  const send = (code: number, body: unknown) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
  if (req.url === "/v1/orders" && req.method === "POST") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const parsed = JSON.parse(body) as { buyer_ref: string };
      return send(201, { order_id: "ORD-FB1", status: "pending", buyer_ref: parsed.buyer_ref });
    });
    return;
  }
  return send(200, { balance_usdt: "50" });
});

async function main() {
  await new Promise<void>((r) => erisServer.listen(3999, r));
  await new Promise<void>((r) => rgServer.listen(3998, r));

  await prisma.provider.upsert({
    where: { code: "ERIS" },
    create: { code: "ERIS", name: "Eris", baseUrl: "http://127.0.0.1:3999", markupPercent: 5, enabled: true, apiKeyEnc: encryptSecret("WRONG") },
    update: { baseUrl: "http://127.0.0.1:3999", enabled: true, apiKeyEnc: encryptSecret("WRONG") },
  });
  await prisma.provider.upsert({
    where: { code: "RECHARGEGAME" },
    create: { code: "RECHARGEGAME", name: "RechargeGame", baseUrl: "http://127.0.0.1:3998", markupPercent: 5, enabled: true, apiKeyEnc: encryptSecret("gv_live_test") },
    update: { baseUrl: "http://127.0.0.1:3998", enabled: true, apiKeyEnc: encryptSecret("gv_live_test") },
  });

  const game = await prisma.game.create({
    data: {
      name: "Fallback Test Game", slug: "fallback-test-game", cover: "", regions: ["Global"],
      fieldsJson: [{ key: "player_id", label: "Player ID", required: true }],
      compareApproved: true, priority: "ERIS",
    },
  });
  const cheap = await prisma.package.create({ data: { gameId: game.id, name: "86 Diamonds", region: "Global", method: "UID", costCents: 50, priceCents: 60, provider: "ERIS", externalId: "cat-ml::prod-cheap" } });
  await prisma.package.create({ data: { gameId: game.id, name: "86 Diamonds", region: "Global", method: "UID", costCents: 90, priceCents: 100, provider: "RECHARGEGAME", externalId: "topup/mobile-legends/global/86 Diamonds" } });

  const user = await prisma.user.findUnique({ where: { id: 2 } });
  if (!user) throw new Error("thiếu user demo id 2");
  await prisma.user.update({ where: { id: 2 }, data: { balanceCents: 100000 } });

  const order = await buyPackage({ userId: 2, packageId: cheap.id, qty: 1, fields: { player_id: "51234567" } });
  const item = await prisma.orderItem.findFirst({ where: { orderId: order.id } });
  console.log("order:", order.code, "status:", order.status, "| item status:", item?.status, "| fulfillProvider:", item?.fulfillProvider, "| providerRef:", item?.providerRef);
  console.log(item?.fulfillProvider === "RECHARGEGAME" && order.status === "PROCESSING" ? "FALLBACK PASS" : "FALLBACK FAIL");

  erisServer.close();
  rgServer.close();
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
