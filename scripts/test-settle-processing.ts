import { createServer } from "node:http";
import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { encryptSecret } from "@/lib/crypto";
import { recoverStuckOrders } from "@/lib/recovery";

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = "") => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x); } };

// Mock Arcadezy theo offer_id — A1: đơn vị 1 processing, đơn vị 2 cancelled.
// B1: đơn vị 1 completed, đơn vị 2 cancelled.
const seen = new Map<string, number>();
const server = createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  const send = (code: number, body: unknown) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
  if (url.pathname === "/api/v1/orders" && req.method === "POST") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const parsed = JSON.parse(body) as { offer_id?: string };
      const offer = parsed.offer_id ?? "?";
      const n = (seen.get(offer) ?? 0) + 1;
      seen.set(offer, n);
      const status = offer === "A1" ? (n === 1 ? "processing" : "cancelled") : (n === 1 ? "completed" : "cancelled");
      send(200, { ok: true, order: { id: `m-${offer}-${n}`, status } });
    });
    return;
  }
  return send(404, { ok: false, code: "NOT_FOUND", error: "no" });
});

async function main() {
  assertTestDb();
  await new Promise<void>((r) => server.listen(3998, r));
  await prisma.provider.update({ where: { code: "ARCADEZY" }, data: { baseUrl: "http://127.0.0.1:3998", apiKeyEnc: encryptSecret("mock-key"), enabled: true } });
  await prisma.order.updateMany({ where: { status: "PROCESSING" }, data: { updatedAt: new Date() } });
  const game = await prisma.game.findFirst({ select: { id: true } });
  const old = new Date(Date.now() - 20 * 60 * 1000);
  const mkPkg = (ext: string, name: string) => prisma.package.create({ data: { gameId: game!.id, provider: "ARCADEZY", externalId: `cat::${ext}`, name, region: "Anime", method: "Nameplate", costCents: 118, priceCents: 100, active: true } });
  const mkOrder = async (code: string, pkgId: number) => prisma.order.create({ data: { code, userId: 2, gameId: game!.id, totalCents: 200, status: "PROCESSING", createdAt: old, updatedAt: old, items: { create: { packageId: pkgId, qty: 2, priceCents: 100, status: "PROCESSING", fulfillProvider: "ARCADEZY", fieldsJson: {} } } } });

  const userBefore = (await prisma.user.findUnique({ where: { id: 2 } }))!.balanceCents;

  // Kịch bản A: 1 PROCESSING + 1 FAILED -> KHÔNG kết toán, KHÔNG hoàn tiền
  const pkgA = await mkPkg("A1", "Settle A");
  const oA = await mkOrder(`SP-A-${Date.now()}`, pkgA.id);
  await recoverStuckOrders();
  const aAfter = await prisma.order.findUnique({ where: { id: oA.id } });
  ok("A: còn PROCESSING treo -> đơn vẫn PROCESSING", aAfter?.status === "PROCESSING", aAfter?.status);
  const uMid = (await prisma.user.findUnique({ where: { id: 2 } }))!.balanceCents;
  ok("A: chưa hoàn đồng nào", uMid === userBefore, `${userBefore} -> ${uMid}`);

  // Kịch bản B: 1 DELIVERED + 1 FAILED -> PARTIAL + hoàn 100 (nửa đơn 200)
  const pkgB = await mkPkg("B1", "Settle B");
  const oB = await mkOrder(`SP-B-${Date.now()}`, pkgB.id);
  await recoverStuckOrders();
  const bAfter = await prisma.order.findUnique({ where: { id: oB.id } });
  ok("B: đã giao thật 1/2 -> đơn PARTIAL", bAfter?.status === "PARTIAL", bAfter?.status);
  const uEnd = (await prisma.user.findUnique({ where: { id: 2 } }))!.balanceCents;
  ok("B: hoàn đúng 100 phần chưa giao", uEnd === userBefore + 100, `${userBefore} -> ${uEnd}`);

  server.close();
  console.log(`\nKẾT QUẢ: ${pass} PASS, ${fail} FAIL`);
  if (fail) process.exit(1);
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
