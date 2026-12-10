import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { notifyDelayedOrders } from "@/lib/recovery";
import { estimateDeliveryMinutes } from "@/lib/tracking";

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = "") => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x); } };

async function main() {
  assertTestDb();
  const game = await prisma.game.findFirst({ select: { id: true } });
  const pkg = await prisma.package.findFirst({ select: { id: true } });
  const old = new Date(Date.now() - 40 * 60 * 1000);
  const fresh = new Date(Date.now() - 5 * 60 * 1000);
  const mk = (code: string, at: Date) => prisma.order.create({
    data: { code, userId: 2, gameId: game!.id, totalCents: 100, status: "PROCESSING", createdAt: at, updatedAt: at, items: { create: { packageId: pkg!.id, qty: 1, priceCents: 100, status: "PROCESSING", fieldsJson: {} } } },
  });
  const stamp = Date.now();
  const delayed = await mk(`DL-A-${stamp}`, old);
  const recent = await mk(`DL-B-${stamp}`, fresh);
  await prisma.notification.deleteMany({ where: { userId: 2, kind: "ORDER" } });

  const sent1 = await notifyDelayedOrders();
  ok("gửi thông báo cho đơn chậm", sent1 >= 1, `sent=${sent1}`);
  const dAfter = await prisma.order.findUnique({ where: { id: delayed.id } });
  ok("đơn chậm được đánh dấu đã báo", dAfter?.delayNotifiedAt != null);
  const rAfter = await prisma.order.findUnique({ where: { id: recent.id } });
  ok("đơn mới chưa bị báo chậm", rAfter?.delayNotifiedAt == null);
  const notif = await prisma.notification.findFirst({ where: { userId: 2, kind: "ORDER", link: `/account/orders/${delayed.code}` } });
  ok("thông báo trỏ về trang đơn", !!notif, notif?.link ?? "none");

  const sent2 = await notifyDelayedOrders();
  const count2 = await prisma.notification.count({ where: { userId: 2, kind: "ORDER", link: `/account/orders/${delayed.code}` } });
  ok("chạy lại không báo trùng", sent2 === 0 && count2 === 1, `sent2=${sent2} count=${count2}`);

  const eta = await estimateDeliveryMinutes(game!.id);
  ok("ETA nằm trong khoảng hợp lệ", eta >= 2 && eta <= 180, `eta=${eta}`);

  console.log(`===== ${pass} PASS, ${fail} FAIL =====`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
