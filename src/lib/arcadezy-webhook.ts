import { createHmac, timingSafeEqual } from "node:crypto";
import { getSettings } from "./settings";
import { openSecret } from "./gateways";

/** Khoá ký webhook Arcadezy — cấp MỘT lần khi đăng ký endpoint bằng
 *  PUT /api/v1/webhook (xem scripts/register-arcadezy-webhook.ts để đăng ký
 *  và lưu tự động, hoặc dán tay ở Admin → Nhà cung cấp → Arcadezy).
 *  Lưu mã hoá trong settings. */
export async function getArcadezyWebhookSecret(): Promise<string> {
  const s = await getSettings().catch(() => null);
  return openSecret(s?.arcadezy_webhook_secret) ?? "";
}

/** Theo tài liệu arcadezy.com/api-guide (mục Webhooks): chữ ký là hex
 *  HMAC-SHA256(secret, "{timestamp}.{raw body}") — KHÔNG có tiền tố
 *  "sha256=". Timestamp Unix giây, lệch quá 5 phút thì chối.
 *  So sánh hằng-thời-gian trên RAW body, trước khi parse JSON. */
export function verifyArcadezySignature(rawBody: string, timestamp: string, signature: string, secret: string): boolean {
  if (!secret || !timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
