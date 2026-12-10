// Kiểm chứng cơ chế tạm dừng khi dữ liệu nhà cung cấp quá cũ (lệnh Tín
// 2026-11-27): quá 75 phút chưa đồng bộ → nguồn bị loại khỏi chuỗi ứng viên
// bán + providerStale()=true (đơn tạm dừng, tự kích hoạt đồng bộ). MANUAL và
// nguồn chưa từng đồng bộ (lastSyncAt=null) không bị đụng.
import { assertTestDb } from "./guard";
import { prisma } from "../src/lib/db";
import { encryptSecret } from "../src/lib/crypto";
import { providerCandidates, providerStale, isSyncStale, SYNC_STALE_MS } from "../src/lib/provider-choice";

assertTestDb();

let fails = 0;
function eq(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}: got=${JSON.stringify(got)} want=${JSON.stringify(want)}`);
}

async function main() {
  eq("null không coi là cũ", isSyncStale(null), false);
  eq("vừa đồng bộ không cũ", isSyncStale(new Date()), false);
  eq("quá ngưỡng là cũ", isSyncStale(new Date(Date.now() - SYNC_STALE_MS - 60_000)), true);

  const game = await prisma.game.create({ data: { name: "Game Stale Test", slug: "game-stale-test", cover: "", regions: ["Global"], fieldsJson: [] } });
  const anchor = await prisma.package.create({ data: { gameId: game.id, name: "86 Diamonds", region: "Global", method: "UID", costCents: 100, priceCents: 110, provider: "FZR", externalId: "fzr::stale1" } });
  await prisma.package.create({ data: { gameId: game.id, name: "86 Diamonds", region: "Global", method: "UID", costCents: 90, priceCents: 99, provider: "ERIS", externalId: "eris::stale1" } });
  const fresh = new Date();
  const old = new Date(Date.now() - 2 * 3600_000);
  for (const code of ["FZR", "ERIS"] as const) {
    await prisma.provider.upsert({ where: { code }, create: { code, name: code, enabled: true, apiKeyEnc: encryptSecret("k"), lastSyncAt: fresh }, update: { enabled: true, apiKeyEnc: encryptSecret("k"), lastSyncAt: fresh } });
  }

  let cands = await providerCandidates(anchor, "AUTO");
  eq("cả hai còn tươi: đủ 2 ứng viên, rẻ nhất trước", cands.map((c) => c.provider), ["ERIS", "FZR"]);

  await prisma.provider.update({ where: { code: "ERIS" }, data: { lastSyncAt: old } });
  cands = await providerCandidates(anchor, "AUTO");
  eq("ERIS quá cũ: bị loại khỏi ứng viên", cands.map((c) => c.provider), ["FZR"]);
  eq("providerStale(ERIS)", await providerStale("ERIS"), true);
  eq("providerStale(FZR)", await providerStale("FZR"), false);
  eq("providerStale(MANUAL)", await providerStale("MANUAL"), false);

  await prisma.provider.update({ where: { code: "FZR" }, data: { lastSyncAt: old } });
  cands = await providerCandidates(anchor, "AUTO");
  eq("cả hai đều cũ: ứng viên rỗng (đơn tạm dừng)", cands.map((c) => c.provider), []);
  eq("providerStale(FZR) khi cũ", await providerStale("FZR"), true);

  // Dọn: trả lastSyncAt tươi cho 2 nguồn dùng chung + xoá game test (cascade gói)
  for (const code of ["FZR", "ERIS"] as const) {
    await prisma.provider.update({ where: { code }, data: { lastSyncAt: new Date() } });
  }
  await prisma.game.delete({ where: { id: game.id } });

  console.log(fails === 0 ? "ALL PASS" : `${fails} FAIL`);
  await prisma.$disconnect();
  process.exit(fails ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
