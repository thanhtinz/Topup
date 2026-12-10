import { NextResponse } from "next/server";
import { checkCronSecret } from "@/lib/cron-auth";
import { prisma } from "@/lib/db";
import { runCatalogSync } from "@/lib/sync";

export const dynamic = "force-dynamic";

const CODES = ["FZR", "ERIS", "ARCADEZY", "RECHARGEGAME"] as const;
type Code = (typeof CODES)[number];

let running = false;

/** Đồng bộ catalog tự động cho mọi nguồn đang bật (lịch VPS mỗi 2 giờ).
 *  Chạy nền trong tiến trình server và trả về ngay — trạng thái từng nguồn
 *  xem ở Admin → Nhà cung cấp (sync_state_<code>) hoặc cột lastSyncAt. */
async function handle(req: Request) {
  const gate = checkCronSecret(req);
  if (gate === "unconfigured") return NextResponse.json({ error: "CRON_SECRET_NOT_CONFIGURED" }, { status: 503 });
  if (gate !== "ok") return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  if (running) return NextResponse.json({ ok: true, started: false, reason: "already_running" });

  const providers = await prisma.provider.findMany({ where: { enabled: true }, select: { code: true } });
  const codes = providers.map((p) => p.code).filter((c): c is Code => (CODES as readonly string[]).includes(c));

  running = true;
  void (async () => {
    try {
      for (const code of codes) {
        await runCatalogSync(code).catch((e) => console.error(`[cron-sync] ${code}:`, e));
      }
      const { getSettings } = await import("@/lib/settings");
      const gs = await getSettings();
      if (gs.module_giftcodes !== "0") {
        const { runGiftcodeSync } = await import("@/lib/giftcodes");
        await runGiftcodeSync(40).catch((e) => console.error("[cron-sync] giftcodes:", e));
      }
    } finally {
      running = false;
    }
  })();

  return NextResponse.json({ ok: true, started: true, providers: codes });
}

export async function POST(req: Request) {
  return handle(req);
}

export async function GET(req: Request) {
  return handle(req);
}
