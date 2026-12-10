import { assertTestDb } from "./guard";
import { readFileSync } from "node:fs";
import { prisma } from "@/lib/db";
import { parseGiftcodePage, runGiftcodeSync } from "@/lib/giftcodes";

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = "") => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x); } };

async function main() {
  assertTestDb();
  const kalye = parseGiftcodePage(readFileSync("/tmp/rc-kalye.html", "utf8"));
  ok("parse kalye có dữ liệu", !!kalye);
  ok("kalye name", kalye?.name === "Kalye", kalye?.name);
  ok("kalye platform Roblox", kalye?.platform === "Roblox", kalye?.platform);
  ok("kalye publisher", kalye?.publisher === "Istetik Studios", kalye?.publisher);
  ok("kalye cover sạch", kalye?.cover === "https://img.codemoi.net/covers/kalye.png", kalye?.cover);
  ok("kalye 15 working", kalye?.working.length === 15, JSON.stringify(kalye?.working));
  ok("kalye có KULAY", !!kalye?.working.includes("KULAY"));
  ok("kalye 0 expired", kalye?.expired.length === 0);
  ok("kalye redeem guide nhắc Roblox", /Roblox/.test(kalye?.redeemGuide ?? ""));
  ok("kalye sourceUpdatedAt", !!kalye?.sourceUpdatedAt);

  const renpo = parseGiftcodePage(readFileSync("/tmp/rc-renpo.html", "utf8"));
  ok("parse renpo có dữ liệu", !!renpo);
  ok("renpo 3 working", renpo?.working.length === 3, JSON.stringify(renpo?.working));
  ok("renpo working có RobertCCU", !!renpo?.working.includes("RobertCCU"));
  ok("renpo 2 expired", renpo?.expired.length === 2, JSON.stringify(renpo?.expired));
  ok("renpo expired có 3KCCU", !!renpo?.expired.includes("3KCCU"));

  const st = await runGiftcodeSync(3);
  ok("sync chạy xong", st.status === "done", st.message);
  ok("sync xử lý 3 trang", st.processed === 3, String(st.processed));
  const games = await prisma.giftCodeGame.count();
  const codes = await prisma.giftCode.count({ where: { status: "ACTIVE" } });
  ok("sync nhập được game", games > 0, `games=${games}`);
  ok("sync có code ACTIVE", codes > 0, `codes=${codes}`);
  console.log(`RESULT pass=${pass} fail=${fail}`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
