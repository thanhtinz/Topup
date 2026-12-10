import { createServer } from "node:http";
import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { encryptSecret } from "@/lib/crypto";
import { syncProvider } from "@/lib/providers";

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = "") => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x); } };

const server = createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  const send = (code: number, body: unknown) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
  if (url.pathname === "/v1/products") {
    // Trả catalog chậm một nhịp để hai lượt sync chồng nhau ở bước tạo game
    return void setTimeout(() => send(200, {
      currency: "USDT",
      categories: [{ slug: "race-game", name: "Race Game ZZ", kind: "topup", groups: [{ slug: "global", products: [
        { name: "10 Diamonds", price: 0.5, delivery: "player_id", product_key: "topup/race-game/global/10 Diamonds" },
        { name: "20 Diamonds", price: 0.9, delivery: "player_id", product_key: "topup/race-game/global/20 Diamonds" },
      ] }] }],
    }), 30);
  }
  return send(404, { error: { code: "not_found", message: "nope" } });
});

async function main() {
  assertTestDb();
  await new Promise<void>((r) => server.listen(3994, r));
  await prisma.provider.update({ where: { code: "RECHARGEGAME" }, data: { baseUrl: "http://127.0.0.1:3994", apiKeyEnc: encryptSecret("gv_live_test"), enabled: true } });
  await prisma.package.deleteMany({ where: { provider: "RECHARGEGAME", externalId: { startsWith: "topup/race-game" } } });
  await prisma.game.deleteMany({ where: { name: "Race Game ZZ" } });

  const results = await Promise.allSettled([syncProvider("RECHARGEGAME", 26000), syncProvider("RECHARGEGAME", 26000)]);
  ok("hai sync đồng thời: không lượt nào văng lỗi", results.every((r) => r.status === "fulfilled"), JSON.stringify(results.map((r) => r.status)));
  const games = await prisma.game.findMany({ where: { name: "Race Game ZZ" } });
  ok("chỉ tồn tại đúng 1 game trùng tên", games.length === 1, String(games.length));
  const pkgs = await prisma.package.count({ where: { provider: "RECHARGEGAME", externalId: { startsWith: "topup/race-game" } } });
  ok("2 gói đều được lưu vào game đó", pkgs === 2, String(pkgs));

  server.close();
  console.log(`\nKẾT QUẢ: ${pass} PASS, ${fail} FAIL`);
  if (fail) process.exit(1);
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
