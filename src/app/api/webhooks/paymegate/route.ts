import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getPaymegateConfig, paymegateVerifySignature, paymegateGetOrder, paymegateDecimalToCents, settlePaymegateDepositTx, type PaymegateOrder } from "@/lib/gateways";

export const dynamic = "force-dynamic";

const MAX_BODY = 65_536;

// PayMeGate chỉ gửi sự kiện order.paid sau khi settlement đã xác minh
// (docs/PAYMEGATE-API-EXTRACT.md). Chữ ký HMAC-SHA256 trên RAW body, khử
// trùng theo event id; trước khi chốt lệnh phải ĐỌC LẠI order từ API và
// receipt + cộng tiền nằm trong CÙNG một giao dịch.
export async function POST(req: NextRequest) {
  const raw = await req.text().catch(() => "");
  if (Buffer.byteLength(raw, "utf8") > MAX_BODY) {
    return NextResponse.json({ ok: false, error: "payload_too_large" }, { status: 413 });
  }
  const cfg = await getPaymegateConfig().catch(() => null);
  if (!cfg || !cfg.webhookSecret) {
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503 });
  }
  const eventId = req.headers.get("x-paymegate-event-id") || "";
  const ts = req.headers.get("x-paymegate-timestamp") || "";
  const sig = req.headers.get("x-paymegate-signature") || "";
  if (!paymegateVerifySignature(cfg.webhookSecret, ts, raw, sig)) {
    return NextResponse.json({ ok: false, error: "invalid signature" }, { status: 401 });
  }

  type PmgEvent = { id?: string; type?: string; orderUUID?: string; externalId?: string | null; receivedAmount?: string; receivedCurrency?: string };
  let event: PmgEvent | null = null;
  try { event = JSON.parse(raw) as PmgEvent; } catch { event = null; }
  if (!event) return NextResponse.json({ ok: false, error: "bad_json" }, { status: 400 });
  if (String(event.type ?? "") !== "order.paid") return NextResponse.json({ ok: true, ignored: String(event.type ?? "") });

  const externalId = String(event.externalId ?? "");
  const orderUUID = String(event.orderUUID ?? "");
  if (!externalId || !orderUUID) {
    return NextResponse.json({ ok: false, processed: false, error: "missing_order" }, { status: 500 });
  }
  const dep = await prisma.depositRequest.findUnique({ where: { code: externalId } }).catch(() => null);
  if (!dep || dep.method !== "PAYMEGATE") {
    return NextResponse.json({ ok: false, processed: false, error: "deposit_not_found" }, { status: 500 });
  }

  // Đọc trạng thái hiện tại từ API thay vì tin payload trong event.
  let order: PaymegateOrder;
  try {
    order = await paymegateGetOrder(cfg, orderUUID);
  } catch {
    return NextResponse.json({ ok: false, processed: false, error: "order_fetch_failed" }, { status: 500 });
  }

  const receivedCents = typeof event.receivedAmount === "string" && (!event.receivedCurrency || event.receivedCurrency === "USD")
    ? paymegateDecimalToCents(event.receivedAmount)
    : null;
  const receiptRef = eventId ? `paymegate:${eventId}` : "";
  try {
    const r = await prisma.$transaction(async (tx) => {
      if (receiptRef) await tx.webhookReceipt.create({ data: { ref: receiptRef } });
      return settlePaymegateDepositTx(tx, dep.id, order, receivedCents);
    });
    return NextResponse.json({ ok: true, processed: r.ok, reason: r.reason });
  } catch (e) {
    if ((e as { code?: string })?.code === "P2002") {
      return NextResponse.json({ ok: true, duplicate: true });
    }
    return NextResponse.json({ ok: false, processed: false, error: "processing_failed" }, { status: 500 });
  }
}
