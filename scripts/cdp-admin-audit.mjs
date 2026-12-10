import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const CHROME = "/home/hatch/workspace/tools/pptr-browsers/chrome-headless-shell/linux-157.0.8103.78/chrome-headless-shell-linux64/chrome-headless-shell";
const TOK = {
  admin: readFileSync("/tmp/tok-admin.txt", "utf8").trim(),
  demo: readFileSync("/tmp/tok-demo.txt", "utf8").trim(),
  aff: readFileSync("/tmp/tok-afftest.txt", "utf8").trim(),
};
mkdirSync("/tmp/shots-admin2", { recursive: true });
const proc = spawn(CHROME, ["--headless", "--remote-debugging-port=9376", "--no-sandbox", "--disable-gpu", "--window-size=390,844", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(4000);
const targets = await (await fetch("http://127.0.0.1:9376/json")).json();
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
let seq = 0; const pend = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pend.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable"); await send("Emulation.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

const ADMIN = [
  "/admin", "/admin/audit", "/admin/blog", "/admin/compare", "/admin/creators", "/admin/creators/applications",
  "/admin/creators/campaigns", "/admin/creators/commissions", "/admin/creators/levels", "/admin/creators/list",
  "/admin/creators/media", "/admin/creators/payouts", "/admin/creators/settings", "/admin/currencies",
  "/admin/deposits", "/admin/discounts", "/admin/flash-sales", "/admin/games", "/admin/games/new",
  "/admin/languages", "/admin/modules", "/admin/orders", "/admin/payments", "/admin/payments/bntpay",
  "/admin/payments/sepay", "/admin/points", "/admin/providers", "/admin/seo", "/admin/status", "/admin/steam",
  "/admin/telegram", "/admin/tickets", "/admin/users", "/admin/vip", "/admin/website", "/admin/widgets",
  "/admin/partnership", "/admin/partnership/applications", "/admin/partnership/applications/1",
  "/admin/partnership/partners", "/admin/partnership/partners/1", "/admin/partnership/campaigns",
  "/admin/partnership/campaigns/1", "/admin/partnership/deliverables", "/admin/partnership/agreements",
  "/admin/partnership/payments", "/admin/partnership/proposals", "/admin/partnership/types",
  "/admin/partnership/settings", "/admin/partnership/automation", "/admin/partnership/affiliate",
  "/admin/partnership/affiliate/campaigns", "/admin/partnership/affiliate/commissions",
  "/admin/partnership/affiliate/levels", "/admin/partnership/affiliate/list", "/admin/partnership/affiliate/media",
  "/admin/partnership/affiliate/payouts", "/admin/partnership/affiliate/settings",
];
const PAGES = [
  ...ADMIN.map((p) => [p.replaceAll("/", "_"), p, "admin"]),
  ["portal-sponsor-home", "/partner", "demo"],
  ["portal-sponsor-campaigns", "/partner/campaigns", "demo"],
  ["portal-aff-home", "/partner", "aff"],
  ["portal-aff-campaigns", "/partner/campaigns", "aff"],
  ["portal-aff-financials", "/partner/financials", "aff"],
];

let currentTok = null;
for (const [name, path, tok] of PAGES) {
  if (tok !== currentTok) {
    await send("Network.setCookie", { name: "bnttopup_session", value: TOK[tok], url: "http://localhost:3107/" });
    currentTok = tok;
  }
  await send("Page.navigate", { url: `http://localhost:3107${path}` });
  await sleep(1500);
  const r = await send("Runtime.evaluate", {
    expression: `(() => {
      const vw = document.documentElement.clientWidth;
      const sw = document.documentElement.scrollWidth;
      const wide = [];
      document.querySelectorAll("body *").forEach((el) => {
        const b = el.getBoundingClientRect();
        if (b.width > 0 && b.right > vw + 1) {
          let p = el.parentElement, inScroller = false;
          while (p) { const o = getComputedStyle(p).overflowX; if (o === "auto" || o === "scroll") { inScroller = true; break; } p = p.parentElement; }
          if (!inScroller) {
            const tag = el.tagName.toLowerCase() + (typeof el.className === "string" && el.className ? "." + el.className.split(" ").slice(0, 2).join(".") : "");
            if (!wide.some((w) => w.tag === tag)) wide.push({ tag, right: Math.round(b.right), w: Math.round(b.width) });
          }
        }
      });
      return { sw, overflow: sw - vw, url: location.pathname, wide: wide.slice(0, 3) };
    })()`,
    returnByValue: true,
  });
  const v = r?.result?.value;
  console.log(name, JSON.stringify(v));
  if (!v || v.overflow > 0 || name.startsWith("portal")) {
    const shot = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(`/tmp/shots-admin2/${name}.png`, Buffer.from(shot.data, "base64"));
  }
}
proc.kill();
