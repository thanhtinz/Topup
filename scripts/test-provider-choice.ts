// Kiểm chứng hệ thống tự chọn nguồn: orderProviders + visiblePackages + providerCandidates.
// Luật: giá gốc thấp nhất trước; gói Login → Eris trước; *_ONLY khoá cứng; nguồn tắt/không khoá bị loại khỏi chuỗi.
import { assertTestDb } from "./guard";
import { prisma } from "../src/lib/db";
import { encryptSecret } from "../src/lib/crypto";
import { orderProviders, visiblePackages } from "../src/lib/visibility";
import { providerCandidates } from "../src/lib/provider-choice";

assertTestDb();

let fails = 0;
function eq(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}: got=${JSON.stringify(got)} want=${JSON.stringify(want)}`);
}

type P = { provider: string; costCents: number; name: string; region: string; method: string };
const mk = (provider: string, costCents: number, over: Partial<P> = {}): P => ({ provider, costCents, name: "86 Diamonds", region: "Global", method: "UID", ...over });

// 1) UID: rẻ nhất trước
eq("uid cheapest", orderProviders([mk("FZR", 100), mk("ERIS", 90), mk("RECHARGEGAME", 95)], { priority: "ERIS", method: "UID" }).map((p) => p.provider), ["ERIS", "RECHARGEGAME", "FZR"]);
// 2) Login: Eris trước dù đắt hơn, sau đó theo giá
eq("login eris first", orderProviders([mk("FZR", 80), mk("ERIS", 120), mk("RECHARGEGAME", 90)], { priority: "FZR", method: "Login" }).map((p) => p.provider), ["ERIS", "FZR", "RECHARGEGAME"]);
// 3) ONLY khoá cứng
eq("only", orderProviders([mk("FZR", 80), mk("ERIS", 120)], { priority: "FZR_ONLY", method: "UID" }).map((p) => p.provider), ["FZR"]);
// 4) Hoà giá: nguồn ưu tiên thắng
eq("tie prefer", orderProviders([mk("FZR", 100), mk("RECHARGEGAME", 100)], { priority: "RECHARGEGAME", method: "UID" }).map((p) => p.provider), ["RECHARGEGAME", "FZR"]);
// 5) visiblePackages: gộp nhóm, hiện gói rẻ nhất; MANUAL luôn hiện
const vis = visiblePackages({ priority: "ERIS" }, [mk("FZR", 100), mk("ERIS", 90), mk("MANUAL", 50, { name: "Gói tay riêng" })]);
eq("visible picks cheapest + manual", vis.map((p) => p.provider).sort(), ["ERIS", "MANUAL"]);
// 6) visiblePackages Login: hiện gói Eris
const visLogin = visiblePackages({ priority: "FZR" }, [mk("FZR", 80, { method: "Login" }), mk("ERIS", 120, { method: "Login" })]);
eq("visible login picks eris", visLogin.map((p) => p.provider), ["ERIS"]);

async function main() {
  // 7) providerCandidates với DB thật: FZR tắt → bị loại; còn ERIS + RECHARGEGAME xếp theo giá
  const game = await prisma.game.create({ data: { name: "Game Choice Test", slug: "game-choice-test", cover: "", regions: ["Global"], fieldsJson: [] } });
  const anchor = await prisma.package.create({ data: { gameId: game.id, name: "86 Diamonds", region: "Global", method: "UID", costCents: 100, priceCents: 110, provider: "FZR", externalId: "fzr::1" } });
  await prisma.package.create({ data: { gameId: game.id, name: "86 Diamonds", region: "Global", method: "UID", costCents: 90, priceCents: 99, provider: "ERIS", externalId: "eris::1" } });
  await prisma.package.create({ data: { gameId: game.id, name: "86 Diamonds", region: "Global", method: "UID", costCents: 95, priceCents: 104, provider: "RECHARGEGAME", externalId: "rg::1" } });
  for (const [code, enabled] of [["FZR", false], ["ERIS", true], ["RECHARGEGAME", true]] as const) {
    await prisma.provider.upsert({ where: { code }, create: { code, name: code, enabled, apiKeyEnc: encryptSecret("k") }, update: { enabled, apiKeyEnc: encryptSecret("k") } });
  }
  const cands = await providerCandidates(anchor, "ERIS");
  eq("candidates exclude disabled, cheapest first", cands.map((c) => c.provider), ["ERIS", "RECHARGEGAME"]);

  console.log(fails === 0 ? "ALL PASS" : `${fails} FAIL`);
  await prisma.$disconnect();
  process.exit(fails ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
