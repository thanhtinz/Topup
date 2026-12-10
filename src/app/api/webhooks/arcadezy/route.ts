import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getArcadezyWebhookSecret, verifyArcadezySignature } from "@/lib/arcadezy-webhook";
import { recoverStuckOrders } from "@/lib/recovery";

export const dynamic = "force-dynamic";

// Sự kiện Arcadezy rất gọn ({event, order}) — trần 256KB thừa rộng, vẫn chặn body lạ.
const MAX_BODY = 262_144;

/** Webhook Arcadezy (tài liệu arcadezy.com/api-guide mục 6):
 *  - Sự kiện: order.completed, order.failed. Arcadezy gửi ít nhất một lần —
 *    khử trùng theo (event + order.id) qua webhookReceipt.
 *  - KHÔNG tự chốt đơn ở đây: đánh thức vòng phục hồi đơn (đường chốt đã
 *    kiểm chứng — phát lại POST /orders bằng cùng Idempotency-Key trả về
 *    đúng đơn cũ kèm trạng thái mới nhất, không trừ tiền hai lần). Chạy ngay
 *    một lượt + một lượt sau 75 giây để phủ đơn vừa tạo dưới ngưỡng 60 giây
 *    của nhánh hỏi-sớm trong findStuck.
 *  - Chưa có khoá ký -> 503; sai chữ ký -> 401 (Arcadezy tự tắt webhook sau
 *    10 lần lỗi liên tiếp nên hai trạng thái này chỉ xuất hiện khi cấu hình
 *    chưa xong hoặc khoá sai — đúng ý đồ để phát hiện sớm). */
export async function POST(req: NextRequest) {
  const raw = await req.text().catch(() => "");
  if (Buffer.byteLength(raw, "utf8") > MAX_BODY) {
    return NextResponse.json({ ok: false, error: "payload_too_large" }, { status: 413 });
  }
  const secret = await getArcadezyWebhookSecret().catch(() => "");
  if (!secret) {
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503 });
  }
  const ts = req.headers.get("x-arcadezy-timestamp") || "";
  const sig = req.headers.get("x-arcadezy-signature") || "";
  if (!verifyArcadezySignature(raw, ts, sig, secret)) {
    return NextResponse.json({ ok: false, error: "invalid signature" }, { status: 401 });
  }

  type ArcadezyEvent = { event?: string; order?: { id?: string; status?: string } | null };
  let event: ArcadezyEvent | null = null;
  try { event = JSON.parse(raw) as ArcadezyEvent; } catch { event = null; }
  if (!event) return NextResponse.json({ ok: false, error: "bad_json" }, { status: 400 });

  const type = String(event.event ?? "");
  const orderId = String(event.order?.id ?? "");

  // Sự kiện thử (test delivery) hoặc payload không có order: xác nhận 2xx là đủ.
  if (!orderId) return NextResponse.json({ ok: true });

  // Khử trùng: cùng (event, order.id) gửi lại thì bỏ qua, vẫn trả 2xx.
  try {
    await prisma.webhookReceipt.create({ data: { ref: `arcadezy:${type}:${orderId}` } });
  } catch {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  if (type === "order.completed" || type === "order.failed") {
    void recoverStuckOrders().catch((e) => console.error("[arcadezy-webhook] recover:", e));
    const t = setTimeout(() => {
      void recoverStuckOrders().catch((e) => console.error("[arcadezy-webhook] recover+75s:", e));
    }, 75_000);
    (t as unknown as { unref?: () => void }).unref?.();
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: true, ignored: type });
}
