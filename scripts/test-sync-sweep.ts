import { createServer } from "node:http";
import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { encryptSecret } from "@/lib/crypto";
import { syncProvider } from "@/lib/providers";

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = "") => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x); } };

// Lượt quét tắt gói biến mất khỏi catalog (audit P2-9) kiểm qua catalog
// RechargeGame mock (một GET /v1/products).
let catalog: Array<Record<string, unknown>> = [];
const server = createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  const send = (code: number, body: unknown) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
  if (url.pathname === "/v1/products") {
    return send(200, { categories: [{ name: "Sweep Game", kind: "topup", image_url: "", groups: [{ slug: "global", products: catalog }] }] });
  }
  return send(404, { error: "not_found", message: "?" });
});

const item = (id: string, name: string) => ({ product_key: id, name, price: 1.09, delivery: "player_id", out_of_stock: false });

async function main() {
  assertTestDb();
  await new Promise<void>((r) => server.listen(3996, r));
  await prisma.provider.update({ where: { code: "RECHARGEGAME" }, data: { baseUrl: "http://127.0.0.1:3996", apiKeyEnc: encryptSecret("mock-key"), enabled: true, markupPercent: 10 } });

  // Xoá gói mồ côi của các lượt chạy trước: sync không tự bật lại gói đã tắt
  // (luật tắt tay) nên để sót trạng thái cũ sẽ làm sai khẳng định sync 1.
  await prisma.package.deleteMany({ where: { provider: "RECHARGEGAME", externalId: { in: ["SWEEP-X", "SWEEP-Y"] } } });

  catalog = [item("SWEEP-X", "Sweep X"), item("SWEEP-Y", "Sweep Y")];
  const r1 = await syncProvider("RECHARGEGAME", 24000);
  ok("sync 1 chạy xong", !("error" in r1), JSON.stringify(r1));
  const px = await prisma.package.findFirst({ where: { provider: "RECHARGEGAME", externalId: "SWEEP-X" } });
  const py = await prisma.package.findFirst({ where: { provider: "RECHARGEGAME", externalId: "SWEEP-Y" } });
  ok("cả X và Y đang bật sau sync 1", px?.active === true && py?.active === true, `${px?.active}/${py?.active}`);

  // Gói do luồng riêng quản lý (tiền tố telegram_) nằm cùng game: phải sống sót qua lượt quét
  const tgPkg = await prisma.package.create({ data: { gameId: px!.gameId, provider: "RECHARGEGAME", externalId: "telegram_stars::50", name: "TG riêng", region: "Global", method: "UID", costCents: 100, priceCents: 110, active: true } });

  // Sync 2: Y biến mất khỏi catalog
  catalog = [item("SWEEP-X", "Sweep X")];
  const r2 = await syncProvider("RECHARGEGAME", 24000);
  ok("sync 2 chạy xong", !("error" in r2), JSON.stringify(r2));
  const px2 = await prisma.package.findUnique({ where: { id: px!.id } });
  const py2 = await prisma.package.findUnique({ where: { id: py!.id } });
  const tg2 = await prisma.package.findUnique({ where: { id: tgPkg.id } });
  ok("X còn trong catalog -> vẫn bật", px2?.active === true);
  ok("Y biến mất -> bị tắt", py2?.active === false, String(py2?.active));
  ok("gói telegram_ (luồng riêng) không bị tắt oan", tg2?.active === true, String(tg2?.active));

  server.close();
  console.log(`\nKẾT QUẢ: ${pass} PASS, ${fail} FAIL`);
  if (fail) process.exit(1);
}
main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
