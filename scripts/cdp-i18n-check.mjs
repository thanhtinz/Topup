import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";

const CHROME = "/home/hatch/workspace/tools/pptr-browsers/chrome-headless-shell/linux-157.0.8103.78/chrome-headless-shell-linux64/chrome-headless-shell";
mkdirSync("/tmp/shots-i18n", { recursive: true });
const proc = spawn(CHROME, ["--headless", "--remote-debugging-port=9369", "--no-sandbox", "--disable-gpu", "--window-size=420,900", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(3500);
const targets = await (await fetch("http://127.0.0.1:9369/json")).json();
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
let seq = 0; const pend = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pend.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
const demoTok = readFileSync("/tmp/tok-demo.txt", "utf8").trim();
await send("Network.setCookies", { cookies: [
  { name: "bnttopup_session", value: demoTok, domain: "localhost", path: "/" },
]});
await send("Emulation.setDeviceMetricsOverride", { width: 420, height: 900, deviceScaleFactor: 1, mobile: true });

const VIRE = /[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵÀÁẢÃẠÂĂĐÈÉÊÌÍÒÓÔƠÙÚƯÝ]/;
async function pageText(url) {
  await send("Page.navigate", { url });
  await sleep(3200);
  const r = await send("Runtime.evaluate", { expression: "document.body ? document.body.innerText : ''", returnByValue: true });
  return r.result?.value ?? "";
}
async function shot(name) {
  const r = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`/tmp/shots-i18n/${name}.png`, Buffer.from(r.data, "base64"));
  console.log("shot", name);
}
async function setLang(lang) {
  await send("Network.setCookies", { cookies: [{ name: "tp_lang", value: lang, domain: "localhost", path: "/" }] });
}

const PAGES = [
  ["/", "home"], ["/games", "games"], ["/game/free-fire", "game-ff"],
  ["/account", "account"], ["/account/orders", "orders"], ["/account/deposit", "deposit"],
  ["/support", "support"], ["/partnership", "partnership"], ["/affiliate", "affiliate"],
  ["/api-docs", "api-docs"], ["/status", "status"], ["/flash-sale", "flash"], ["/discounts", "discounts"],
  ["/terms", "terms"], ["/blog", "blog"],
];
await setLang("en");
let fail = 0;
for (const [path, name] of PAGES) {
  const txt = await pageText("http://localhost:3107" + path);
  const badLines = txt.split("\n").map((x) => x.trim()).filter((x) => x && VIRE.test(x));
  console.log(`EN ${name}: ${badLines.length} VI lines`, badLines.slice(0, 4));
  if (badLines.length) fail++;
}
// deposit: click the card tab (3rd method button) and screenshot EN + VI
await pageText("http://localhost:3107/account/deposit");
await send("Runtime.evaluate", { expression: `(() => { const b=[...document.querySelectorAll('.wl-method')]; const c=b[b.length-1]; if(c){c.click(); return c.textContent;} return 'none'; })()`, returnByValue: true });
await sleep(700);
await shot("deposit-en-card");
await setLang("vi");
await pageText("http://localhost:3107/account/deposit");
await send("Runtime.evaluate", { expression: `(() => { const b=[...document.querySelectorAll('.wl-method')]; const c=b[b.length-1]; if(c){c.click(); return c.textContent;} return 'none'; })()`, returnByValue: true });
await sleep(700);
await shot("deposit-vi-card");
const viHome = await pageText("http://localhost:3107/");
console.log("VI home has 'Trang chủ':", viHome.includes("Trang chủ"), "| 'Nạp game nhanh':", viHome.includes("Nạp game nhanh"));
console.log("EN pages with VI leftovers:", fail);
proc.kill();
