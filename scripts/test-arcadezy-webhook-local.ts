// Kiểm chứng route webhook Arcadezy trên server local (cổng 3107):
// 1) Chưa có khoá ký -> 503. 2) Chữ ký sai -> 401. 3) Chữ ký đúng -> 200.
// 4) Gửi lại cùng sự kiện -> 200 duplicate. Chạy sau khi đã set khoá thử
//    bằng chính script này (nó tự set arcadezy_webhook_secret = "whsec_test_local").
import { createHmac } from "node:crypto";
import { assertTestDb } from "./guard";
import { prisma } from "../src/lib/db";
import { sealSecret } from "../src/lib/gateways";
import { setSetting } from "../src/lib/settings";

assertTestDb();

const BASE = "http://127.0.0.1:3107";
const SECRET = "whsec_test_local";

function sign(raw: string, ts: string, secret: string) {
  return createHmac("sha256", secret).update(`${ts}.${raw}`).digest("hex");
}

async function post(raw: string, headers: Record<string, string>) {
  const r = await fetch(`${BASE}/api/webhooks/arcadezy`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: raw });
  return { status: r.status, body: await r.text() };
}

async function main() {
  // Dọn receipt cũ của lần chạy trước để test khử trùng công bằng.
  await prisma.webhookReceipt.deleteMany({ where: { ref: { startsWith: "arcadezy:" } } });

  await setSetting("arcadezy_webhook_secret", "");
  let r = await post("{}", {});
  console.log("no-secret:", r.status, r.body.slice(0, 80));
  if (r.status !== 503) throw new Error("expected 503");

  await setSetting("arcadezy_webhook_secret", sealSecret(SECRET));
  const raw = JSON.stringify({ event: "order.completed", order: { id: "ord-test-1", status: "completed" } });
  const ts = String(Math.floor(Date.now() / 1000));

  r = await post(raw, { "x-arcadezy-timestamp": ts, "x-arcadezy-signature": sign(raw, ts, "wrong-secret") });
  console.log("bad-sig:", r.status, r.body.slice(0, 80));
  if (r.status !== 401) throw new Error("expected 401");

  r = await post(raw, { "x-arcadezy-timestamp": ts, "x-arcadezy-signature": sign(raw, ts, SECRET) });
  console.log("good-sig:", r.status, r.body.slice(0, 80));
  if (r.status !== 200) throw new Error("expected 200");

  r = await post(raw, { "x-arcadezy-timestamp": ts, "x-arcadezy-signature": sign(raw, ts, SECRET) });
  console.log("duplicate:", r.status, r.body.slice(0, 80));
  if (r.status !== 200 || !r.body.includes("duplicate")) throw new Error("expected duplicate");

  const oldTs = String(Math.floor(Date.now() / 1000) - 3600);
  r = await post(raw, { "x-arcadezy-timestamp": oldTs, "x-arcadezy-signature": sign(raw, oldTs, SECRET) });
  console.log("stale-ts:", r.status, r.body.slice(0, 80));
  if (r.status !== 401) throw new Error("expected 401 for stale timestamp");

  console.log("WEBHOOK TEST PASS");
}

main().catch((e) => { console.error(e); process.exit(1); });
