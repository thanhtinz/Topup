import { createServer } from "node:http";
import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { encryptSecret } from "@/lib/crypto";
import { recoverStuckOrders } from "@/lib/recovery";

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = "") => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x); } };

// Mock Arcadezy: POST /api/v1/orders -> order processing.
let mockCalls = 0;
const server = createServer((req, res) => {
  mockCalls++;
  const url = new URL(req.url ?? "/", "http://x");
  const send = (code: number, body: unknown) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
  if (url.pathname === "/api/v1/orders" && req.method === "POST") { req.on("data", () => {}); req.on("end", () => send(200, { ok: true, order: { id: "m1", status: "processing" } })); return; }
  return send(404, { ok: false, code: "NOT_FOUND", error: "?" });
});

async function main() {
  assertTestDb();
  await new Promise<void>((r) => server.listen(3997, r));
  await prisma.provider.update({ where: { code: "ARCADEZY" }, data: { baseUrl: "http://127.0.0.1:3997", apiKeyEnc: encryptSecret("mock-key"), enabled: true } });
  const game = await prisma.game.findFirst({ select: { id: true } });
  const pkg = await prisma.package.create({ data: { gameId: game!.id, provider: "ARCADEZY", externalId: "cat::offer-1", name: "Angry", region: "Anime", method: "Nameplate", costCents: 118, priceCents: 130, active: true } });
  const user = await prisma.user.findUnique({ where: { id: 2 } });
  const old = new Date(Date.now() - 20 * 60 * 1000);
  const mkStuck = async (code: string, fulfillProvider: string) => {
    const o = await prisma.order.create({ data: { code, userId: user!.id, gameId: game!.id, totalCents: 130, status: "PROCESSING", createdAt: old, updatedAt: old, items: { create: { packageId: pkg.id, qty: 1, priceCents: 130, status: "PROCESSING", fulfillProvider, fieldsJson: {} } } } });
    return o;
  };

  // Đơn A: gói neo ARCADEZY nhưng ERIS đã thực giao -> recovery KHÔNG được gọi nguồn nào cả
  const a = await mkStuck(`RC-A-${Date.now()}`, "ERIS");
  mockCalls = 0;
  await recoverStuckOrders();
  ok("đơn fulfillProvider=ERIS: 0 lần gọi nhà cung cấp", mockCalls === 0, `calls=${mockCalls}`);
  const aAfter = await prisma.order.findUnique({ where: { id: a.id } });
  ok("đơn A vẫn PROCESSING (chờ đối soát tay)", aAfter?.status === "PROCESSING", aAfter?.status);

  // Đơn B (đối chứng): fulfillProvider=ARCADEZY -> recovery hỏi lại nguồn như thường
  const b = await mkStuck(`RC-B-${Date.now()}`, "ARCADEZY");
  mockCalls = 0;
  await recoverStuckOrders();
  ok("đơn fulfillProvider=ARCADEZY: recovery có hỏi lại nguồn", mockCalls > 0, `calls=${mockCalls}`);

  server.close();
  console.log(`\nKẾT QUẢ: ${pass} PASS, ${fail} FAIL`);
  if (fail) process.exit(1);
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
