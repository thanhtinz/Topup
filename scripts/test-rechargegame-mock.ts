// Kiểm chứng driver RechargeGame bằng mock server theo đúng tài liệu api.rechargegame.games/docs:
// products?all=true -> balance -> orders (buyer_ref idempotent) -> replay trả đơn cũ.
import { createServer } from "node:http";
import { assertTestDb } from "./guard";
import { prisma } from "../src/lib/db";
import { encryptSecret } from "../src/lib/crypto";
import { syncProvider, getProviderBalance, fulfillWithProvider } from "../src/lib/providers";

assertTestDb();

const orders = new Map<string, { order_id: string; status: string; buyer_ref: string }>();
let seq = 0;

const server = createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  const send = (code: number, body: unknown) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
  if (req.headers["x-api-key"] !== "gv_live_test") return send(401, { error: { code: "invalid_api_key", message: "Invalid or disabled API key" } });
  if (url.pathname === "/v1/balance") return send(200, { balance_usdt: "121.41", balance_micro: 121410000, ledger: [] });
  if (url.pathname === "/v1/products") {
    return send(200, {
      currency: "USDT",
      categories: [
        {
          slug: "free-fire", name: "Free Fire", kind: "topup",
          groups: [
            { slug: "brazil", products: [
              { name: "100 Diamonds", price: 0.94, delivery: "player_id", product_key: "topup/free-fire/brazil/100 Diamonds" },
              { name: "310 Diamonds", price: 2.85, delivery: "player_id", product_key: "topup/free-fire/brazil/310 Diamonds", out_of_stock: true },
            ] },
            { slug: "global", products: [
              { name: "100 Diamonds", price: 0.99, delivery: "player_id", product_key: "topup/free-fire/global/100 Diamonds" },
              { name: "Code Pack", price: 1.5, delivery: "code", product_key: "topup/free-fire/global/Code Pack" },
            ] },
          ],
        },
        {
          slug: "mobile-legends", name: "Mobile Legends", kind: "topup",
          groups: [
            { slug: "global", products: [
              { name: "86 Diamonds", price: 1.35, delivery: "player_id", product_key: "topup/mobile-legends/global/86 Diamonds" },
            ] },
          ],
        },
        { slug: "steam-wallet", name: "Steam Wallet", kind: "giftcard", groups: [{ slug: "global", products: [{ name: "5 USD", price: 5.2, delivery: "code", product_key: "giftcard/steam-wallet/global/5 USD" }] }] },
        {
          slug: "bigo-live", name: "Bigo Live", kind: "topup",
          groups: [{ slug: "global", products: [{ name: "100 Diamonds", price: 1.1, delivery: "player_id", product_key: "topup/bigo-live/global/100 Diamonds" }] }],
        },
        {
          slug: "telegram-stars", name: "Telegram Stars", kind: "topup",
          groups: [{ slug: "global", products: [{ name: "100 Stars", price: 1.9, delivery: "player_id", product_key: "topup/telegram-stars/global/100 Stars" }] }],
        },
      ],
    });
  }
  if (url.pathname === "/v1/orders" && req.method === "POST") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const parsed = JSON.parse(body) as { product_key: string; buyer_ref: string };
      const existing = orders.get(parsed.buyer_ref);
      if (existing) return send(200, existing);
      if (parsed.product_key.includes("310 Diamonds")) return send(409, { error: { code: "out_of_stock", message: "out of stock" } });
      seq++;
      const order = { order_id: `ORD-T${seq}`, status: "pending", buyer_ref: parsed.buyer_ref };
      orders.set(parsed.buyer_ref, order);
      return send(201, order);
    });
    return;
  }
  return send(404, { error: { code: "not_found", message: "nope" } });
});

async function main() {
  await new Promise<void>((r) => server.listen(3998, r));
  await prisma.provider.upsert({
    where: { code: "RECHARGEGAME" },
    create: { code: "RECHARGEGAME", name: "RechargeGame", baseUrl: "http://127.0.0.1:3998", markupPercent: 5, enabled: true, apiKeyEnc: encryptSecret("gv_live_test") },
    update: { baseUrl: "http://127.0.0.1:3998", enabled: true, apiKeyEnc: encryptSecret("gv_live_test") },
  });

  console.log("balance:", await getProviderBalance("RECHARGEGAME"));
  const sync = await syncProvider("RECHARGEGAME", 26000);
  console.log("sync:", JSON.stringify(sync));
  const pkgs = await prisma.package.findMany({ where: { provider: "RECHARGEGAME" }, include: { game: true }, orderBy: [{ gameId: "asc" }, { name: "asc" }] });
  for (const p of pkgs) console.log(`pkg: ${p.game.name} | ${p.name} | region=${p.region} | cost=${p.costCents} price=${p.priceCents} | ext=${p.externalId}`);
  console.log("kỳ vọng: 3 gói (hết hàng + delivery=code + giftcard bị loại; Bigo Live + Telegram Stars bị chặn đồng bộ)");

  const ff = pkgs.find((p) => p.name === "100 Diamonds" && p.region === "Brazil");
  const r1 = await fulfillWithProvider("RECHARGEGAME", "TESTORD9", 1, { externalId: ff!.externalId }, { player_id: "51234567" });
  console.log("fulfill #1:", JSON.stringify(r1));
  const r2 = await fulfillWithProvider("RECHARGEGAME", "TESTORD9", 1, { externalId: ff!.externalId }, { player_id: "51234567" });
  console.log("fulfill replay:", JSON.stringify(r2), "| orders ở mock:", seq, "(phải = 1)");

  server.close();
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
