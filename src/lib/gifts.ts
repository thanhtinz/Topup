import { prisma } from "./db";
import { buyPackage } from "./orders";
import { notifyUser } from "./notify";
import { getSettings } from "./settings";

export async function processGift(id: number): Promise<string> {
  const claimed = await prisma.scheduledGift.updateMany({
    where: { id, status: "PENDING" },
    data: { status: "SENDING" },
  });
  if (claimed.count === 0) return "skipped";
  const gift = await prisma.scheduledGift.findUnique({
    where: { id },
    include: { package: { include: { game: { select: { name: true } } } } },
  });
  if (!gift) return "skipped";
  let fields: Record<string, string> = {};
  try {
    fields = JSON.parse(gift.fieldsJson || "{}") as Record<string, string>;
  } catch {
    fields = {};
  }
  try {
    const order = await buyPackage({
      userId: gift.userId,
      packageId: gift.packageId,
      qty: 1,
      fields,
      clientRef: `gift-${gift.id}`,
    });
    await prisma.scheduledGift.update({
      where: { id },
      data: { status: "SENT", orderId: order.id, errorNote: "" },
    });
    await notifyUser(
      gift.userId,
      "ORDER",
      "Quà tặng đã được gửi",
      `${gift.package.name} (${gift.package.game.name}) đã gửi tặng ${gift.recipientName}. Mã đơn ${order.code}.`,
      `/account/orders/${order.code}`,
    );
    return "sent";
  } catch (e) {
    const code = e instanceof Error ? e.message : "ERROR";
    const note =
      code === "INSUFFICIENT_BALANCE"
        ? "Số dư ví không đủ tại thời điểm gửi."
        : code === "PACKAGE_UNAVAILABLE"
          ? "Gói quà không còn khả dụng."
          : code.startsWith("MISSING_FIELD")
            ? "Thiếu thông tin nhận quà (UID)."
            : "Gửi quà thất bại, vui lòng liên hệ hỗ trợ.";
    await prisma.scheduledGift.update({
      where: { id },
      data: { status: "FAILED", errorNote: note },
    });
    await notifyUser(
      gift.userId,
      "ORDER",
      "Quà tặng gửi không thành công",
      `Quà tặng ${gift.recipientName} (${gift.package.name}) không gửi được: ${note}`,
      "/account/gifts",
    );
    return "failed";
  }
}

export async function processDueGifts(limit = 20): Promise<{ sent: number; failed: number }> {
  const s = await getSettings();
  if (s.module_gifts === "0") return { sent: 0, failed: 0 };
  const due = await prisma.scheduledGift.findMany({
    where: { status: "PENDING", sendAt: { lte: new Date() } },
    orderBy: { sendAt: "asc" },
    take: Math.min(30, Math.max(1, limit)),
    select: { id: true },
  });
  let sent = 0;
  let failed = 0;
  for (const g of due) {
    const r = await processGift(g.id).catch(() => "failed");
    if (r === "sent") sent++;
    else if (r === "failed") failed++;
  }
  return { sent, failed };
}
