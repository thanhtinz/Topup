import { prisma } from "@/lib/db";
import { processDueGifts, processGift } from "@/lib/gifts";
import { assertTestDb } from "./guard";

function assert(cond: boolean, label: string) {
  if (!cond) throw new Error("FAIL: " + label);
  console.log("ok -", label);
}

async function main() {
  assertTestDb();
  const demo = await prisma.user.findFirst({ where: { email: "demo@bnttopup.local" } });
  if (!demo) throw new Error("no demo user");
  const game = await prisma.game.upsert({
    where: { slug: "gift-game" },
    create: { slug: "gift-game", name: "Gift Game", cover: "/no-image.svg", active: true, regions: [], fieldsJson: [{ key: "uid", label: "ID người chơi (UID)", required: true }] },
    update: { active: true },
  });
  const pkg = await prisma.package.create({
    data: { gameId: game.id, provider: "MANUAL", externalId: `gift-pkg-${Date.now()}`, name: "Gift Pack", costCents: 250, priceCents: 300, active: true },
  });
  await prisma.user.update({ where: { id: demo.id }, data: { balanceCents: 10000 } });

  const recipient = await prisma.giftRecipient.create({ data: { userId: demo.id, name: "Bạn A", note: "sinh nhật" } });
  const uidRow = await prisma.giftRecipientUid.create({ data: { recipientId: recipient.id, gameId: game.id, uid: "123456789" } });
  assert(uidRow.uid === "123456789", "lưu UID người nhận theo game");

  const due = await prisma.scheduledGift.create({
    data: { userId: demo.id, packageId: pkg.id, recipientId: recipient.id, recipientName: recipient.name, fieldsJson: JSON.stringify({ uid: "123456789" }), message: "Chúc mừng sinh nhật", sendAt: new Date(Date.now() - 60000) },
  });
  const future = await prisma.scheduledGift.create({
    data: { userId: demo.id, packageId: pkg.id, recipientName: "Bạn B", fieldsJson: JSON.stringify({ uid: "987654321" }), sendAt: new Date(Date.now() + 86400000) },
  });

  const r1 = await processDueGifts();
  assert(r1.sent === 1 && r1.failed === 0, "quà đến hạn được gửi, quà tương lai chưa gửi");
  const dueAfter = await prisma.scheduledGift.findUnique({ where: { id: due.id } });
  assert(dueAfter?.status === "SENT" && dueAfter.orderId !== null, "quà SENT kèm orderId");
  const futureAfter = await prisma.scheduledGift.findUnique({ where: { id: future.id } });
  assert(futureAfter?.status === "PENDING", "quà tương lai vẫn PENDING");
  const bal1 = (await prisma.user.findUnique({ where: { id: demo.id } }))?.balanceCents ?? 0;
  assert(bal1 === 9700, "ví trừ đúng 300 cent khi gửi");

  const again = await processGift(due.id);
  assert(again === "skipped", "gửi lại quà đã SENT bị bỏ qua");
  const bal2 = (await prisma.user.findUnique({ where: { id: demo.id } }))?.balanceCents ?? 0;
  assert(bal2 === 9700, "không trừ ví trùng");

  await prisma.user.update({ where: { id: demo.id }, data: { balanceCents: 100 } });
  const broke = await prisma.scheduledGift.create({
    data: { userId: demo.id, packageId: pkg.id, recipientName: "Bạn C", fieldsJson: JSON.stringify({ uid: "111" }), sendAt: new Date(Date.now() - 60000) },
  });
  const r2 = await processGift(broke.id);
  assert(r2 === "failed", "thiếu số dư thì quà FAILED");
  const brokeAfter = await prisma.scheduledGift.findUnique({ where: { id: broke.id } });
  assert(brokeAfter?.status === "FAILED" && brokeAfter.errorNote.includes("Số dư"), "FAILED kèm lý do số dư");
  const bal3 = (await prisma.user.findUnique({ where: { id: demo.id } }))?.balanceCents ?? 0;
  assert(bal3 === 100, "thất bại không trừ ví");

  const cancel = await prisma.scheduledGift.updateMany({ where: { id: future.id, userId: demo.id, status: "PENDING" }, data: { status: "CANCELLED" } });
  assert(cancel.count === 1, "huỷ quà đang chờ");

  const notif = await prisma.notification.count({ where: { userId: demo.id, link: { contains: "/account/orders/" } } });
  assert(notif >= 1, "có thông báo quà đã gửi kèm link đơn");

  console.log("ALL PASS");
}

main().finally(() => prisma.$disconnect());
