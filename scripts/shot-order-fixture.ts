import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";

async function main() {
  assertTestDb();
  const game = await prisma.game.findFirst({ where: { slug: "free-fire" }, select: { id: true } }) ?? await prisma.game.findFirst({ select: { id: true } });
  const pkg = await prisma.package.findFirst({ where: { gameId: game!.id }, select: { id: true, priceCents: true } });
  const at = new Date(Date.now() - 10 * 60 * 1000);
  const code = `SHOT-${Date.now()}`;
  await prisma.order.create({
    data: {
      code, userId: 2, gameId: game!.id, totalCents: pkg!.priceCents, status: "PROCESSING", createdAt: at, updatedAt: at,
      items: { create: { packageId: pkg!.id, qty: 1, priceCents: pkg!.priceCents, status: "PROCESSING", providerRef: "prov-123", fulfillProvider: "FZR", fieldsJson: { uid: "555123456" } } },
    },
  });
  console.log(code);
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
