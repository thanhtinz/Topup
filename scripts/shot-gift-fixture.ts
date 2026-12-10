import { prisma } from "@/lib/db";
import { assertTestDb } from "./guard";

async function main() {
  assertTestDb();
  const demo = await prisma.user.findFirst({ where: { email: "demo@bnttopup.local" } });
  if (!demo) throw new Error("no demo");
  await prisma.user.update({ where: { id: demo.id }, data: { balanceCents: 50000 } });
  const ff = await prisma.game.findFirst({ where: { slug: "free-fire" } });
  const genshin = await prisma.game.findFirst({ where: { slug: "genshin-impact" } });
  if (!ff) throw new Error("no free-fire seed game");
  const pkg = await prisma.package.findFirst({ where: { gameId: ff.id, active: true }, orderBy: { priceCents: "asc" } });
  if (!pkg) throw new Error("no package");

  const a = await prisma.giftRecipient.create({ data: { userId: demo.id, name: "Minh Anh", note: "bạn cùng lớp" } });
  await prisma.giftRecipientUid.create({ data: { recipientId: a.id, gameId: ff.id, uid: "512345678" } });
  if (genshin) {
    await prisma.giftRecipientUid.create({ data: { recipientId: a.id, gameId: genshin.id, uid: "800123456" } });
  }
  const b = await prisma.giftRecipient.create({ data: { userId: demo.id, name: "Tuấn", note: "" } });
  await prisma.giftRecipientUid.create({ data: { recipientId: b.id, gameId: ff.id, uid: "598765432" } });

  const order = await prisma.order.findFirst({ where: { userId: demo.id }, orderBy: { id: "desc" } });
  await prisma.scheduledGift.create({
    data: { userId: demo.id, packageId: pkg.id, recipientId: a.id, recipientName: a.name, fieldsJson: JSON.stringify({ uid: "512345678" }), message: "Chúc mừng sinh nhật!", sendAt: new Date(Date.now() - 86400000), status: "SENT", orderId: order?.id ?? null },
  });
  await prisma.scheduledGift.create({
    data: { userId: demo.id, packageId: pkg.id, recipientId: b.id, recipientName: b.name, fieldsJson: JSON.stringify({ uid: "598765432" }), message: "Quà Tết nè", sendAt: new Date(Date.now() + 3 * 86400000), status: "PENDING" },
  });
  console.log("FIXTURE OK", ff.slug);
}

main().finally(() => prisma.$disconnect());
