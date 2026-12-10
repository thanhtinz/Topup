import { timingSafeEqual } from "node:crypto";

/** Kiểm tra secret của các route cron bằng so sánh hằng-thời-gian
 *  (trước đây dùng !== — audit P3-17). Chưa cấu hình CRON_SECRET thì
 *  fail-closed. */
export function checkCronSecret(req: Request): "ok" | "unconfigured" | "bad" {
  const secret = process.env.CRON_SECRET ?? "";
  if (!secret) return "unconfigured";
  const auth = req.headers.get("authorization") ?? "";
  const provided = auth.startsWith("Bearer ") ? auth.slice(7) : req.headers.get("x-cron-secret") ?? "";
  const a = Buffer.from(provided);
  const b = Buffer.from(secret);
  if (a.length !== b.length) return "bad";
  return timingSafeEqual(a, b) ? "ok" : "bad";
}
