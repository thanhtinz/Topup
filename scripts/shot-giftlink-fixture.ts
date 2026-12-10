import { prisma } from "@/lib/db";
import { createGiftLink } from "@/lib/gift-links";
import { assertTestDb } from "./guard";

async function main() {
  assertTestDb();
  const demo = await prisma.user.findFirst({ where: { email: "demo@bnttopup.local" } });
  if (!demo) throw new Error("no demo");
  await prisma.user.update({ where: { id: demo.id }, data: { balanceCents: 50000, name: "Tín" } });
  const ff = await prisma.game.findFirst({ where: { slug: "free-fire" } });
  if (!ff) throw new Error("no free-fire");
  const pkg = await prisma.package.findFirst({ where: { gameId: ff.id, active: true }, orderBy: { priceCents: "desc" } });
  if (!pkg) throw new Error("no package");
  const gift = await createGiftLink({
    userId: demo.id,
    packageId: pkg.id,
    recipientName: "Minh Anh",
    message: "Chúc mừng sinh nhật Minh Anh! Tặng bạn gói nạp này, leo rank thật vui nhé!",
    template: "birthday",
  });
  const gift2 = await createGiftLink({
    userId: demo.id,
    packageId: pkg.id,
    recipientName: "Tuấn",
    message: "Giáng sinh an lành!",
    template: "christmas",
  });
  const gift3 = await createGiftLink({
    userId: demo.id,
    packageId: pkg.id,
    recipientName: "Minh Anh",
    message: "Năm mới phát tài, leo rank lên đỉnh nhé!",
    template: "tet",
  });
  console.log("TOKEN3", gift3.token);
  const gift4 = await createGiftLink({
    userId: demo.id,
    packageId: pkg.id,
    recipientName: "Gà con",
    message: "Tặng em gói nạp này, chơi cùng anh nhé!",
    template: "valentine",
  });
  console.log("TOKEN4", gift4.token);
  console.log("TOKEN", gift.token);
  console.log("TOKEN2", gift2.token);
}

main().finally(() => prisma.$disconnect());
