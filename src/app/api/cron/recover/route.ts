import { NextResponse } from "next/server";
import { checkCronSecret } from "@/lib/cron-auth";
import { recoverStuckOrders } from "@/lib/recovery";
import { processDueGifts } from "@/lib/gifts";
import { expireGiftLinks, sendDueGiftLinks, remindExpiringGiftLinks } from "@/lib/gift-links";

export const dynamic = "force-dynamic";

async function handle(req: Request) {
  const gate = checkCronSecret(req);
  if (gate === "unconfigured") return NextResponse.json({ error: "CRON_SECRET_NOT_CONFIGURED" }, { status: 503 });
  if (gate !== "ok") return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const summary = await recoverStuckOrders();
  const gifts = await processDueGifts().catch(() => ({ sent: 0, failed: 0 }));
  const giftLinksExpired = await expireGiftLinks().catch(() => 0);
  const giftLinksSent = await sendDueGiftLinks().catch(() => 0);
  const giftLinksReminded = await remindExpiringGiftLinks().catch(() => 0);
  return NextResponse.json({ ok: true, ...summary, gifts, giftLinksExpired, giftLinksSent, giftLinksReminded });
}

export async function POST(req: Request) {
  return handle(req);
}

export async function GET(req: Request) {
  return handle(req);
}
