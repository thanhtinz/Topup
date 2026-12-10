import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { buyPackage } from "@/lib/orders";

async function main() {
  assertTestDb();
  await prisma.user.update({ where: { id: 2 }, data: { balanceCents: 5000 } });
  const pkg = await prisma.package.findFirst({
    where: { game: { slug: "free-fire" }, active: true },
    orderBy: { priceCents: "asc" },
    select: { id: true },
  });
  const game = await prisma.game.findFirst({ where: { slug: "free-fire" }, select: { fieldsJson: true, methodFieldsJson: true } });
  const order = await buyPackage({ userId: 2, packageId: pkg!.id, qty: 1, fields: { uid: "555123456" } });
  console.log(order.code);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
