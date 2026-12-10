// Kiểm chứng driver Arcadezy bằng mock server theo đúng tài liệu api-guide:
// categories (phân trang) -> offers -> balance -> orders (idempotency replay).
import { createServer } from "node:http";
import { assertTestDb } from "./guard";
import { prisma } from "../src/lib/db";
import { encryptSecret } from "../src/lib/crypto";
import { syncProvider, getProviderBalance, fulfillWithProvider } from "../src/lib/providers";

assertTestDb();

let orderSeq = 0;
const orders = new Map<string, { id: string; status: string; offer_id: string }>();

const server = createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  const send = (code: number, body: unknown) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
  if (req.headers["x-api-key"] !== "ak_test_key") return send(401, { ok: false, code: "UNAUTHORIZED", error: "bad key" });
  if (url.pathname === "/api/v1/balance") return send(200, { ok: true, balance_usd: "125.40" });
  if (url.pathname === "/api/v1/categories") {
    if (url.searchParams.get("page") !== "1") return send(200, { ok: true, categories: [], total_pages: 1 });
    return send(200, {
      ok: true, total_pages: 1,
      categories: [
        { slug: "mobile-legends-global", name: "Mobile Legends (Global)", type: "topup", image_url: "https://cdn.example/mlbb.webp" },
        { slug: "free-fire-vn", name: "Free Fire (VN)", type: "topup", image_url: null },
      ],
    });
  }
  if (url.pathname === "/api/v1/categories/mobile-legends-global/offers") {
    return send(200, {
      ok: true,
      category: { slug: "mobile-legends-global", image_url: "https://cdn.example/mlbb.webp" },
      fields: [
        { key: "player_id", label: "Player ID", required: true },
        { key: "server_id", label: "Server ID", required: true },
      ],
      offers: [
        { offer_id: "0f0c1d2e-3a4b-5c6d-7e8f-901234567890", name: "86 Diamonds", price_usd: "0.89" },
        { offer_id: "1f0c1d2e-3a4b-5c6d-7e8f-901234567891", name: "172 Diamonds", price_usd: "1.78" },
        { offer_id: "bad-offer", name: "Gói lỗi không giá", price_usd: "0" },
      ],
    });
  }
  if (url.pathname === "/api/v1/categories/free-fire-vn/offers") {
    return send(200, {
      ok: true,
      fields: [{ key: "player_id", label: "Player ID", required: true }],
      offers: [{ offer_id: "ff-uuid-1", name: "25 Diamonds", price: 0.21 }],
    });
  }
  if (url.pathname === "/api/v1/orders" && req.method === "POST") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const key = String(req.headers["idempotency-key"] ?? "");
      const parsed = JSON.parse(body) as { offer_id: string };
      const existing = orders.get(key);
      if (existing) return send(200, { ok: true, order: existing, idempotent_replay: true });
      orderSeq++;
      const order = { id: `ord-${orderSeq}`, status: orderSeq === 1 ? "paid" : "completed", offer_id: parsed.offer_id };
      orders.set(key, order);
      return send(201, { ok: true, order, idempotent_replay: false });
    });
    return;
  }
  return send(404, { ok: false, code: "NOT_FOUND", error: "nope" });
});

async function main() {
  await new Promise<void>((r) => server.listen(3999, r));
  await prisma.provider.upsert({
    where: { code: "ARCADEZY" },
    create: { code: "ARCADEZY", name: "Arcadezy", baseUrl: "http://127.0.0.1:3999", markupPercent: 5, enabled: true, apiKeyEnc: encryptSecret("ak_test_key") },
    update: { baseUrl: "http://127.0.0.1:3999", enabled: true, apiKeyEnc: encryptSecret("ak_test_key") },
  });

  const bal = await getProviderBalance("ARCADEZY");
  console.log("balance:", bal);

  const sync = await syncProvider("ARCADEZY", 26000);
  console.log("sync:", JSON.stringify(sync));

  const pkgs = await prisma.package.findMany({ where: { provider: "ARCADEZY" }, include: { game: true }, orderBy: { name: "asc" } });
  for (const p of pkgs) console.log(`pkg: ${p.game.name} | ${p.name} | cost=${p.costCents} price=${p.priceCents} | ext=${p.externalId} | method=${p.method} region=${p.region}`);
  const mlbb = pkgs.find((p) => p.name === "86 Diamonds");
  console.log("mlbb fields:", JSON.stringify((await prisma.game.findUnique({ where: { id: mlbb!.gameId } }))?.fieldsJson));

  const r1 = await fulfillWithProvider("ARCADEZY", "TESTORD1", 1, { externalId: mlbb!.externalId }, { player_id: "648095225", server_id: "8572" });
  console.log("fulfill #1:", JSON.stringify(r1));
  const r2 = await fulfillWithProvider("ARCADEZY", "TESTORD1", 1, { externalId: mlbb!.externalId }, { player_id: "648095225", server_id: "8572" });
  console.log("fulfill replay (same key):", JSON.stringify(r2));
  console.log("orders created at mock:", orderSeq, "(phải = 1 nếu idempotency đúng)");

  server.close();
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
