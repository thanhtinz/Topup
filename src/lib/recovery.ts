import { prisma } from "./db";
import { fulfillWithProvider, fulfillSteamTopup, fulfillTelegramStars, fulfillTelegramPremium, type FulfillResult, type ProviderCodeSync } from "./providers";
import { failOrderWithRefund, partialRefund, sanitizeFields } from "./orders";
import { providerCandidates, providerStale, type CandidatePkg } from "./provider-choice";

export type RecoverySummary = {
  scanned: number;
  delivered: number;
  refunded: number;
  partial: number;
  stillProcessing: number;
  escalated: number;
  skipped: number;
  delayNotified: number;
};

const DELAY_NOTIFY_MS = 30 * 60 * 1000;

export async function notifyDelayedOrders(): Promise<number> {
  const cutoff = new Date(Date.now() - DELAY_NOTIFY_MS);
  const orders = await prisma.order.findMany({
    where: { status: { in: ["PROCESSING", "PARTIAL"] }, createdAt: { lt: cutoff }, delayNotifiedAt: null },
    orderBy: { createdAt: "asc" },
    take: 20,
    select: { id: true, code: true, userId: true },
  });
  if (!orders.length) return 0;
  const { notifyUser } = await import("./notify");
  let sent = 0;
  for (const o of orders) {
    const claim = await prisma.order.updateMany({
      where: { id: o.id, delayNotifiedAt: null },
      data: { delayNotifiedAt: new Date() },
    });
    if (claim.count !== 1) continue;
    await notifyUser(o.userId, "ORDER", "Đơn hàng đang chậm hơn dự kiến", `Đơn ${o.code} đang mất nhiều thời gian hơn thường lệ. Hệ thống vẫn đang xử lý và sẽ thông báo ngay khi giao xong — bạn không cần làm gì thêm.`, `/account/orders/${o.code}`);
    sent++;
  }
  return sent;
}

const STUCK_MS = 15 * 60 * 1000;
const ESCALATE_MS = 48 * 3600 * 1000;
const ERIS_ESCALATE_MS = 24 * 3600 * 1000;
const ESCALATED_MARK = "[RECOVERY_ESCALATED]";

type OrderWithItems = Awaited<ReturnType<typeof findStuck>>[number];

async function findStuck() {
  const cutoff = new Date(Date.now() - STUCK_MS);
  const include = {
    items: { include: { package: { select: { id: true, gameId: true, name: true, region: true, provider: true, externalId: true, method: true, costCents: true } } } },
    game: { select: { fieldsJson: true, methodFieldsJson: true, priority: true } },
  } as const;
  const stuck = await prisma.order.findMany({
    where: { status: "PROCESSING", updatedAt: { lt: cutoff } },
    orderBy: { updatedAt: "asc" },
    take: 20,
    include,
  });
  // Đơn Arcadezy thường hoàn tất trong vài phút — hỏi lại sớm sau 60 giây thay vì chờ 15 phút.
  const freshSubsavr = await prisma.order.findMany({
    where: {
      status: "PROCESSING",
      updatedAt: { lt: new Date(Date.now() - 60 * 1000), gte: cutoff },
      items: { some: { OR: [{ fulfillProvider: "ARCADEZY" }, { package: { provider: "ARCADEZY" } }] } },
    },
    orderBy: { updatedAt: "asc" },
    take: 10,
    include,
  });
  const seen = new Set(stuck.map((o) => o.id));
  return [...stuck, ...freshSubsavr.filter((o) => !seen.has(o.id))];
}

async function escalate(order: { id: number; code: string; userId: number; note: string | null }, reason: string): Promise<boolean> {
  if (order.note?.includes(ESCALATED_MARK)) return false;
  await prisma.order.update({
    where: { id: order.id },
    data: { note: `${order.note ? order.note + " " : ""}${ESCALATED_MARK} ${reason}` },
  });
  const admins = await prisma.user.findMany({ where: { role: "ADMIN" }, select: { id: true } });
  const { notifyUser } = await import("./notify");
  for (const a of admins) {
    await notifyUser(a.id, "ORDER", "Đơn kẹt cần đối soát tay", `Đơn ${order.code} vẫn ở trạng thái đang xử lý quá lâu — ${reason}. Kiểm tra ở Admin → Đơn hàng.`, "/admin/orders").catch(() => undefined);
  }
  return true;
}

async function markDelivered(order: { id: number; userId: number; code: string }, providerRef?: string): Promise<void> {
  const claim = await prisma.order.updateMany({
    where: { id: order.id, status: "PROCESSING" },
    data: { status: "DELIVERED", providerRef },
  });
  if (claim.count === 0) return;
  await prisma.orderItem.updateMany({ where: { orderId: order.id }, data: { status: "DELIVERED", providerRef } });
  const { notifyUser } = await import("./notify");
  await notifyUser(order.userId, "ORDER", "Đơn hàng đã giao", `Đơn ${order.code} đã hoàn tất thành công.`, "/account/orders").catch(() => undefined);
}

function lastRef(outcomes: FulfillResult[]): string | undefined {
  return [...outcomes].reverse().map((o) => (o.status === "DELIVERED" || o.status === "PROCESSING" ? o.providerRef : undefined)).find(Boolean);
}

async function settleMultiUnit(
  order: OrderWithItems,
  outcomes: FulfillResult[],
  qty: number,
  opts: { refundPartial: boolean },
): Promise<"delivered" | "refunded" | "partial" | "processing"> {
  const delivered = outcomes.filter((o) => o.status === "DELIVERED").length;
  const placed = outcomes.filter((o) => o.status === "DELIVERED" || o.status === "PROCESSING").length;
  const failed = outcomes.filter((o) => o.status === "FAILED").length;
  const ambiguous = outcomes.some((o) => o.status === "PENDING");
  const ref = lastRef(outcomes);
  const deliveredItems = outcomes.flatMap((o) => (o.status === "DELIVERED" ? (o.deliveryItems ?? []) : []));
  const itemStatus = failed > 0 && placed === 0 && !ambiguous ? "FAILED" : failed > 0 ? "PARTIAL" : delivered === qty ? "DELIVERED" : "PROCESSING";
  await prisma.orderItem.updateMany({ where: { orderId: order.id }, data: { status: itemStatus, providerRef: ref, ...(deliveredItems.length ? { deliveredJson: deliveredItems } : {}) } });
  if (failed > 0 && placed === 0 && !ambiguous) {
    await failOrderWithRefund(order.id, order.userId, order.code);
    return "refunded";
  }
  if (failed > 0 && !ambiguous && opts.refundPartial && placed === delivered) {
    // Chỉ kết toán khi không còn đơn vị PROCESSING treo (audit P2-6).
    await partialRefund({ id: order.id, userId: order.userId, code: order.code, totalCents: order.totalCents, pointsUsed: order.pointsUsed }, placed, qty);
    return "partial";
  }
  if (failed === 0 && delivered === qty) {
    await markDelivered(order, ref);
    return "delivered";
  }
  const pendingReason = outcomes.find((o) => o.status === "PENDING")?.reason;
  await prisma.order.update({
    where: { id: order.id },
    data: { status: "PROCESSING", providerRef: ref, note: pendingReason ? `Đối soát tay: ${pendingReason}` : failed > 0 ? `Đối soát tay: giao một phần ${placed}/${qty}` : order.note ?? undefined },
  });
  return "processing";
}

async function settleSingle(
  order: OrderWithItems,
  result: FulfillResult,
): Promise<"delivered" | "refunded" | "processing"> {
  await prisma.orderItem.updateMany({
    where: { orderId: order.id },
    data: {
      status: result.status === "DELIVERED" ? "DELIVERED" : result.status === "FAILED" ? "FAILED" : "PROCESSING",
      providerRef: "providerRef" in result ? result.providerRef : undefined,
      ...(result.status === "DELIVERED" && result.deliveryItems?.length ? { deliveredJson: result.deliveryItems } : {}),
    },
  });
  if (result.status === "FAILED") {
    await failOrderWithRefund(order.id, order.userId, order.code);
    return "refunded";
  }
  if (result.status === "DELIVERED") {
    await markDelivered(order, "providerRef" in result ? result.providerRef : undefined);
    return "delivered";
  }
  await prisma.order.update({
    where: { id: order.id },
    data: { status: "PROCESSING", providerRef: "providerRef" in result ? result.providerRef : undefined, note: result.status === "PENDING" ? `Đối soát tay: ${result.reason}` : order.note ?? undefined },
  });
  return "processing";
}

export async function recoverStuckOrders(): Promise<RecoverySummary> {
  const summary: RecoverySummary = { scanned: 0, delivered: 0, refunded: 0, partial: 0, stillProcessing: 0, escalated: 0, skipped: 0, delayNotified: 0 };
  summary.delayNotified = await notifyDelayedOrders().catch(() => 0);
  const stuck = await findStuck();
  summary.scanned = stuck.length;
  for (const order of stuck) {
    const claim = await prisma.order.updateMany({
      where: { id: order.id, status: "PROCESSING", updatedAt: order.updatedAt },
      data: { updatedAt: new Date() },
    });
    if (claim.count === 0) {
      summary.skipped++;
      continue;
    }
    const item = order.items[0];
    if (!item) {
      summary.skipped++;
      continue;
    }
    const f = (item.fieldsJson ?? {}) as Record<string, unknown>;
    const ageMs = Date.now() - order.createdAt.getTime();
    let outcome: "delivered" | "refunded" | "partial" | "processing" | "manual" = "processing";

    if (typeof f.steamLogin === "string") {
      const amountCents = Math.round(parseFloat(String(f.amountUsd ?? "0")) * 100);
      const r = await fulfillSteamTopup(order.code, 1, f.steamLogin, amountCents);
      outcome = await settleSingle(order, r);
        } else if (f.kind === "stars" || f.kind === "premium") {
      const username = String(f.username ?? "");
      if (f.kind === "stars") {
        const r = await fulfillTelegramStars(order.code, 1, { username, quantity: Number(f.stars ?? 0) });
        outcome = await settleSingle(order, r);
      } else {
        const qty = Math.max(1, item.qty);
        const outcomes: FulfillResult[] = [];
        for (let i = 1; i <= qty; i++) {
          const r = await fulfillTelegramPremium(order.code, i, { username, months: Number(f.months ?? 0) });
          outcomes.push(r);
          if (r.status === "FAILED" || r.status === "PENDING") break;
        }
        outcome = await settleMultiUnit(order, outcomes, qty, { refundPartial: true });
      }
    } else if (item.package && (item.package.provider === "FZR" || item.package.provider === "ERIS" || item.package.provider === "ARCADEZY" || item.package.provider === "RECHARGEGAME")) {
      // Rẽ nhánh theo nguồn ĐÃ THỰC SỰ chạm vào đơn (fulfillProvider), không
      // theo nguồn của gói neo: gói FZR vẫn có thể do ERIS giao (Login ưu
      // tiên ERIS). ERIS không có khoá idempotency và không tra lại được —
      // phát lại sẽ mua trùng đơn vị đã giao (audit P1-3).
      const actualProvider = item.fulfillProvider || item.package.provider;
      if (actualProvider === "ERIS") {
        outcome = "manual";
      } else {
        // FZR, Arcadezy, RechargeGame đều có khoá idempotency (Idempotency-Key / buyer_ref):
        // phát lại cùng khoá trả về đúng đơn cũ, an toàn. Nguồn đã đặt đơn được hỏi TRƯỚC;
        // nếu nó báo lỗi dứt điểm thì lùi sang nguồn rẻ tiếp theo như lúc đặt đơn.
        const mfMap = (order.game?.methodFieldsJson as Record<string, Array<{ key: string; label: string; required: boolean }>> | null) ?? {};
        const gameFields = item.package.method && mfMap[item.package.method]?.length ? mfMap[item.package.method] : ((order.game?.fieldsJson as Array<{ key: string; label: string; required: boolean }>) ?? []);
        const fields = sanitizeFields({ fieldsJson: gameFields }, (item.fieldsJson ?? {}) as Record<string, string>);
        const candidates = await providerCandidates(item.package, order.game?.priority ?? "AUTO").catch(() => [] as CandidatePkg[]);
        const chain: CandidatePkg[] = candidates.length
          ? [...candidates]
          : [{ id: item.package.id, provider: item.package.provider as ProviderCodeSync, externalId: item.package.externalId ?? "", costCents: item.package.costCents, name: item.package.name }];
        const startProvider = item.fulfillProvider || item.package.provider;
        // Nguồn đã đặt đơn KHÔNG còn trong chuỗi ứng viên (gói/nguồn bị tắt
        // hoặc gỡ khoá sau khi đặt): không được lùi sang nguồn khác — đơn ở
        // nguồn gốc có thể vẫn đang xử lý, mua mới sẽ giao trùng (audit P2-5).
        // Thêm nữa: chuỗi rỗng mà game đang khoá <CODE>_ONLY sang nguồn khác
        // gói neo thì đường lùi [gói neo] cũng bị cấm (audit P3-10).
        const onlyCode = (order.game?.priority ?? "").endsWith("_ONLY") ? (order.game?.priority ?? "").slice(0, -"_ONLY".length) : null;
        const onlyViolated = candidates.length === 0 && !!onlyCode && onlyCode !== item.package.provider;
        // Chuỗi ứng viên rỗng vì nguồn gốc đang bị tạm dừng dữ liệu cũ: không
        // phát lại qua đường lùi gói neo (có thể thành mua mới theo giá cũ) —
        // chờ đồng bộ xong, vòng phục hồi sau xử lý tiếp (providerStale đã
        // kích hoạt đồng bộ ngay).
        const stalePaused = candidates.length === 0 && (await providerStale(startProvider));
        if (stalePaused || onlyViolated || !chain.some((c) => c.provider === startProvider)) {
          outcome = "manual";
        } else {
          chain.sort((a, b) => (a.provider === startProvider ? 0 : 1) - (b.provider === startProvider ? 0 : 1));
          const qty = Math.max(1, item.qty);
          const outcomes: FulfillResult[] = [];
          let usedProvider = "";
          let ambProvider = "";
          for (let i = 1; i <= qty; i++) {
            let unit: FulfillResult | null = null;
            for (const cand of chain) {
              const r = await fulfillWithProvider(cand.provider, order.code, i, cand, fields);
              unit = r;
              if (r.status === "DELIVERED" || r.status === "PROCESSING") usedProvider = cand.provider;
              if (r.status === "PENDING") ambProvider = cand.provider;
              if (r.status !== "FAILED") break;
            }
            outcomes.push(unit as FulfillResult);
            if ((unit as FulfillResult).status === "FAILED" || (unit as FulfillResult).status === "PENDING") break;
          }
          outcome = await settleMultiUnit(order, outcomes, qty, { refundPartial: true });
          const touchedProvider = usedProvider || ambProvider;
          if (touchedProvider && touchedProvider !== item.fulfillProvider) {
            await prisma.orderItem.updateMany({ where: { orderId: order.id }, data: { fulfillProvider: touchedProvider } }).catch(() => undefined);
          }
        }
      }
    } else {
      outcome = "manual";
    }

    if (outcome === "delivered") summary.delivered++;
    else if (outcome === "refunded") summary.refunded++;
    else if (outcome === "partial") summary.partial++;
    else summary.stillProcessing++;

    const isEris = (item.package?.provider === "ERIS" || item.fulfillProvider === "ERIS") && typeof f.steamLogin !== "string" && typeof f.inviteUrl !== "string" && f.kind === undefined;
    const escalateAfter = isEris ? ERIS_ESCALATE_MS : ESCALATE_MS;
    if ((outcome === "processing" || outcome === "manual") && ageMs > escalateAfter) {
      const fresh = await prisma.order.findUnique({ where: { id: order.id }, select: { note: true, status: true } });
      if (fresh?.status === "PROCESSING") {
        const did = await escalate({ id: order.id, code: order.code, userId: order.userId, note: fresh.note }, isEris ? "đơn qua nguồn không hỗ trợ phát lại tự động" : "quá 48 giờ chưa hoàn tất");
        if (did) summary.escalated++;
      }
    }
  }
  return summary;
}
