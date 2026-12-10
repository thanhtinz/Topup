// Đăng ký webhook Arcadezy bằng API key của nguồn (PUT /api/v1/webhook theo
// tài liệu arcadezy.com/api-guide mục 6) và lưu khoá ký trả về (chỉ hiện một
// lần) thẳng vào settings dạng mã hoá. KHÔNG in khoá ký ra màn hình.
// Chạy TRÊN máy chủ production sau khi admin đã dán API key Arcadezy:
//   cd /opt/bntgame && sudo -u bntgame env HOME=/opt/bntgame npx tsx scripts/register-arcadezy-webhook.ts
import { prisma } from "../src/lib/db";
import { decryptSecret } from "../src/lib/crypto";
import { sealSecret } from "../src/lib/gateways";
import { setSetting } from "../src/lib/settings";

const WEBHOOK_URL = "https://bntgame.com/api/webhooks/arcadezy";

function pickSecret(j: Record<string, unknown>): string {
  const bags: Array<Record<string, unknown>> = [j];
  for (const k of ["data", "webhook"]) {
    const v = j[k];
    if (v && typeof v === "object") bags.push(v as Record<string, unknown>);
  }
  for (const bag of bags) {
    for (const key of ["signing_secret", "secret", "webhook_secret", "signingSecret"]) {
      const v = bag[key];
      if (typeof v === "string" && v.trim()) return v.trim();
    }
  }
  return "";
}

async function main() {
  const p = await prisma.provider.findUnique({ where: { code: "ARCADEZY" } });
  if (!p) { console.error("Chưa có dòng Provider ARCADEZY — chạy ensure-arcadezy-provider trước."); process.exit(1); }
  const apiKey = p.apiKeyEnc ? decryptSecret(p.apiKeyEnc) : "";
  if (!apiKey) { console.error("Provider ARCADEZY chưa có API key — dán key ở Admin → Nhà cung cấp → Arcadezy trước."); process.exit(1); }
  const base = (p.baseUrl || "https://arcadezy.com").replace(/\/+$/, "");
  const res = await fetch(`${base}/api/v1/webhook`, {
    method: "PUT",
    headers: { "X-API-Key": apiKey, "Content-Type": "application/json", "User-Agent": "BNTTopUp/1.0" },
    body: JSON.stringify({ url: WEBHOOK_URL }),
    signal: AbortSignal.timeout(30000),
  });
  const text = await res.text();
  let j: Record<string, unknown> = {};
  try { j = JSON.parse(text) as Record<string, unknown>; } catch { /* giữ rỗng */ }
  if (!res.ok || j.ok === false) {
    console.error(`Đăng ký thất bại: HTTP ${res.status} ${String(j.code ?? "")} ${String(j.error ?? j.message ?? "")}`.trim());
    process.exit(1);
  }
  const secret = pickSecret(j);
  if (!secret) {
    console.error("Arcadezy trả OK nhưng không thấy khoá ký trong phản hồi — kiểm tra lại định dạng phản hồi của họ, chưa lưu gì.");
    process.exit(1);
  }
  await setSetting("arcadezy_webhook_secret", sealSecret(secret));
  console.log(`Đã đăng ký webhook ${WEBHOOK_URL} và lưu khoá ký (mã hoá) vào settings.`);
}

main().catch((e) => { console.error(e); process.exit(1); });
