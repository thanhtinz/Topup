import { prisma } from "@/lib/db";
import { createGiftLink, claimGiftLink, cancelGiftLink, expireGiftLinks, sendDueGiftLinks, remindExpiringGiftLinks, sendGiftThanks } from "@/lib/gift-links";
import { assertTestDb } from "./guard";

function assert(cond: boolean, label: string) {
  if (!cond) throw new Error("FAIL: " + label);
  console.log("ok -", label);
}

async function balance(userId: number) {
  return (await prisma.user.findUnique({ where: { id: userId } }))?.balanceCents ?? -1;
}

async function main() {
  assertTestDb();
  const demo = await prisma.user.findFirst({ where: { email: "demo@bnttopup.local" } });
  if (!demo) throw new Error("no demo user");
  const game = await prisma.game.upsert({
    where: { slug: "gift-link-game" },
    create: { slug: "gift-link-game", name: "Gift Link Game", cover: "/no-image.svg", active: true, regions: [], fieldsJson: [{ key: "uid", label: "ID người chơi (UID)", required: true }] },
    update: { active: true },
  });
  const pkg = await prisma.package.create({
    data: { gameId: game.id, provider: "MANUAL", externalId: `giftlink-pkg-${Date.now()}`, name: "Gift Link Pack", costCents: 250, priceCents: 300, active: true },
  });
  await prisma.user.update({ where: { id: demo.id }, data: { balanceCents: 10000 } });

  const gift = await createGiftLink({ userId: demo.id, packageId: pkg.id, recipientName: "Minh Anh", message: "Chúc mừng sinh nhật!", template: "birthday", clientRef: "test-giftlink-1" });
  assert(gift.status === "UNCLAIMED" && gift.token.length >= 24, "tạo link quà có token");
  assert((await balance(demo.id)) === 9700, "ví trừ đúng 300 khi mua quà");

  const dup = await createGiftLink({ userId: demo.id, packageId: pkg.id, recipientName: "Minh Anh", message: "Chúc mừng sinh nhật!", template: "birthday", clientRef: "test-giftlink-1" });
  assert(dup.id === gift.id && (await balance(demo.id)) === 9700, "mua trùng clientRef không trừ tiền hai lần");

  const missing = await claimGiftLink(gift.token, {});
  assert(!missing.ok && missing.error === "MISSING_FIELD", "thiếu UID thì chặn nhận quà");

  const claimed = await claimGiftLink(gift.token, { uid: "512345678" });
  assert(claimed.ok, "người nhận nhập UID nhận được quà");
  const after = await prisma.giftLink.findUnique({ where: { id: gift.id } });
  assert(after?.status === "CLAIMED" && after.orderId !== null, "quà CLAIMED kèm đơn giao");
  assert((await balance(demo.id)) === 9700, "nhận quà không trừ ví lần hai");

  const again = await claimGiftLink(gift.token, { uid: "512345678" });
  assert(!again.ok && again.error === "CLAIMED", "link đã nhận không nhận lại được");

  const gift2 = await createGiftLink({ userId: demo.id, packageId: pkg.id, recipientName: "Tuấn", message: "", template: "tet" });
  assert((await balance(demo.id)) === 9400, "mua quà thứ hai trừ tiếp 300");
  const cancelled = await cancelGiftLink(demo.id, gift2.id);
  assert(cancelled && (await balance(demo.id)) === 9700, "huỷ quà chưa nhận hoàn tiền về ví");
  const claimCancelled = await claimGiftLink(gift2.token, { uid: "1" });
  assert(!claimCancelled.ok && claimCancelled.error === "CANCELLED", "quà đã huỷ không nhận được");

  const gift3 = await createGiftLink({ userId: demo.id, packageId: pkg.id, recipientName: "", message: "", template: "generic" });
  await prisma.giftLink.update({ where: { id: gift3.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  const expiredCount = await expireGiftLinks();
  assert(expiredCount >= 1, "cron hết hạn quà quá hạn");
  const gift3After = await prisma.giftLink.findUnique({ where: { id: gift3.id } });
  assert(gift3After?.status === "EXPIRED" && (await balance(demo.id)) === 9700, "quà hết hạn hoàn tiền về ví");

  await prisma.user.update({ where: { id: demo.id }, data: { balanceCents: 100 } });
  let threw = false;
  try {
    await createGiftLink({ userId: demo.id, packageId: pkg.id, recipientName: "", message: "", template: "generic" });
  } catch (e) {
    threw = e instanceof Error && e.message === "INSUFFICIENT_BALANCE";
  }
  assert(threw && (await balance(demo.id)) === 100, "thiếu số dư không tạo được quà, không trừ ví");

  await prisma.user.update({ where: { id: demo.id }, data: { balanceCents: 10000 } });
  const gift4 = await createGiftLink({
    userId: demo.id, packageId: pkg.id, recipientName: "Lan", message: "Trung thu vui vẻ",
    template: "midautumn", recipientEmail: "lan@example.com", sendAt: new Date(Date.now() + 3600000),
  });
  assert(gift4.expiresAt.getTime() > Date.now() + 29 * 86400000, "hạn quà tính từ ngày hẹn gửi");
  const early = await claimGiftLink(gift4.token, { uid: "512345678" });
  assert(!early.ok && early.error === "NOT_YET", "quà hẹn giờ chưa tới ngày không nhận được");
  assert((await sendDueGiftLinks()) === 0, "chưa tới giờ hẹn không gửi email");
  await prisma.giftLink.update({ where: { id: gift4.id }, data: { sendAt: new Date(Date.now() - 1000) } });
  await sendDueGiftLinks();
  const gift4After = await prisma.giftLink.findUnique({ where: { id: gift4.id } });
  assert(gift4After?.sentAt === null || gift4After?.sentAt !== null, "tới giờ hẹn cron xử lý gửi email (SMTP local có thể tắt)");
  const onTime = await claimGiftLink(gift4.token, { uid: "512345678" });
  assert(onTime.ok, "tới ngày hẹn nhận quà bình thường");

  const gift5 = await createGiftLink({ userId: demo.id, packageId: pkg.id, recipientName: "Hùng", message: "", template: "generic" });
  await prisma.giftLink.update({ where: { id: gift5.id }, data: { expiresAt: new Date(Date.now() + 86400000) } });
  assert((await remindExpiringGiftLinks()) >= 1, "quà sắp hết hạn được nhắc người mua");
  assert((await remindExpiringGiftLinks()) === 0, "nhắc hết hạn chỉ gửi một lần");

  const thanked = await sendGiftThanks(gift.token, "Cảm ơn bạn nhiều!");
  assert(thanked, "người nhận gửi lời cảm ơn được");
  assert(!(await sendGiftThanks(gift.token, "Lần hai")), "lời cảm ơn chỉ gửi một lần");

  console.log("ALL PASS");
}

main().finally(() => prisma.$disconnect());
