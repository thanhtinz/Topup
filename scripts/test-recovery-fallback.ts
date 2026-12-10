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
  return send(404, { ok: false, code: "NOT_FOUND", error: "no" });
});

async function main() {
  assertTestDb();
  await new Promise<void>((r) => server.listen(3997, r));
  await prisma.provider.update({ where: { code: "ARCADEZY" }, data: { baseUrl: "http://127.0.0.1:3997", apiKeyEnc: encryptSecret("mock-key"), enabled: true } });
  await prisma.provider.update({ where: { code: "FZR" }, data: { enabled: false, apiKeyEnc: "" } });
  // Đẩy mọi đơn PROCESSING cũ ra khỏi cửa sổ kẹt 15 phút để chỉ đo đơn của test này
  await prisma.order.updateMany({ where: { status: "PROCESSING" }, data: { updatedAt: new Date() } });
  const game = await prisma.game.findFirst({ select: { id: true } });
  const pkg = await prisma.package.create({ data: { gameId: game!.id, provider: "ARCADEZY", externalId: "cat::offer-1", name: "Angry FB", region: "Anime", method: "Nameplate", costCents: 118, priceCents: 130, active: true } });
  const old = new Date(Date.now() - 20 * 60 * 1000);
  const mkStuck = (code: string, fulfillProvider: string) => prisma.order.create({ data: { code, userId: 2, gameId: game!.id, totalCents: 130, status: "PROCESSING", createdAt: old, updatedAt: old, items: { create: { packageId: pkg.id, qty: 1, priceCents: 130, status: "PROCESSING", fulfillProvider, fieldsJson: {} } } } });

  // Đơn C: nguồn đã đặt (FZR) không còn trong chuỗi ứng viên -> KHÔNG được mua ở nguồn khác
  const c = await mkStuck(`FB-C-${Date.now()}`, "FZR");
  mockCalls = 0;
  await recoverStuckOrders();
  ok("nguồn gốc vắng mặt: 0 lần gọi nhà cung cấp", mockCalls === 0, `calls=${mockCalls}`);
  const cAfter = await prisma.order.findUnique({ where: { id: c.id } });
  ok("đơn C vẫn PROCESSING chờ tay", cAfter?.status === "PROCESSING", cAfter?.status);

  // Đơn D (đối chứng): nguồn đã đặt còn trong chuỗi -> hỏi lại bình thường
  const d = await mkStuck(`FB-D-${Date.now()}`, "ARCADEZY");
  mockCalls = 0;
  await recoverStuckOrders();
  ok("nguồn gốc còn trong chuỗi: có hỏi lại", mockCalls > 0, `calls=${mockCalls}`);

  server.close();
  console.log(`\nKẾT QUẢ: ${pass} PASS, ${fail} FAIL`);
  if (fail) process.exit(1);
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
