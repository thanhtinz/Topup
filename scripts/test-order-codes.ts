import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { buyPackage } from "@/lib/orders";

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = "") => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x); } };

async function main() {
  assertTestDb();
  await prisma.user.update({ where: { id: 2 }, data: { balanceCents: 1000000 } });
  const mkGame = async (slug: string) => {
    const g = await prisma.game.create({ data: { name: `Code Test ${slug}`, slug, cover: "", active: true, codeSeq: 0 } });
    const p = await prisma.package.create({ data: { gameId: g.id, name: "Pack", priceCents: 100, costCents: 90, provider: "MANUAL", active: true } });
    return { g, p };
  };
  const a = await mkGame("aniimo");
  const b = await mkGame("other-game");

  const o1 = await buyPackage({ userId: 2, packageId: a.p.id, qty: 1, fields: {} });
  ok("đơn đầu của game có mã slug-0000001", o1.code === "aniimo-0000001", o1.code);
  const o2 = await buyPackage({ userId: 2, packageId: a.p.id, qty: 1, fields: {} });
  ok("đơn thứ hai tăng dãy riêng của game", o2.code === "aniimo-0000002", o2.code);
  const o3 = await buyPackage({ userId: 2, packageId: b.p.id, qty: 1, fields: {} });
  ok("game khác bắt đầu lại từ 0000001", o3.code === "other-game-0000001", o3.code);

  const many = await Promise.all([0, 1, 2, 3, 4].map(() => buyPackage({ userId: 2, packageId: a.p.id, qty: 1, fields: {} })));
  const codes = many.map((o) => o.code).sort();
  ok("5 đơn đồng thời không trùng mã", new Set(codes).size === 5, codes.join(","));
  ok("dãy tiếp tục liền mạch 0000003..0000007", codes[0] === "aniimo-0000003" && codes[4] === "aniimo-0000007", codes.join(","));

  const found = await prisma.order.findFirst({ where: { code: { equals: "ANIIMO-0000001", mode: "insensitive" } } });
  ok("tra cứu mã không phân biệt hoa thường", found?.id === o1.id);

  console.log(`===== ${pass} PASS, ${fail} FAIL =====`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
