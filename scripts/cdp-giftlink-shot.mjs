import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const CHROME = "/home/hatch/workspace/tools/pptr-browsers/chrome-headless-shell/linux-157.0.8103.78/chrome-headless-shell-linux64/chrome-headless-shell";
const PORT = 9353;
const demoTok = readFileSync("/tmp/tok-demo.txt", "utf8").trim();
const tokens = readFileSync("/tmp/gift-tokens.txt", "utf8");
const token = tokens.match(/TOKEN (\S+)/)[1];
const token2 = tokens.match(/TOKEN2 (\S+)/)[1];
const token3 = tokens.match(/TOKEN3 (\S+)/)[1];
const token4 = tokens.match(/TOKEN4 (\S+)/)[1];
const proc = spawn(CHROME, ["--headless", `--remote-debugging-port=${PORT}`, "--user-data-dir=/tmp/chrome-giftlink-shot", "--no-sandbox", "--window-size=1280,1400", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitJson(url, tries = 40) {
  for (let i = 0; i < tries; i++) { try { const r = await fetch(url); if (r.ok) return await r.json(); } catch { } await sleep(500); }
  throw new Error("no devtools");
}
const targets = await waitJson(`http://127.0.0.1:${PORT}/json/list`);
const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.addEventListener("open", res, { once: true }); ws.addEventListener("error", rej, { once: true }); });
let seq = 0;
const pending = new Map();
ws.addEventListener("message", (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
});
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });

await send("Page.enable");
await send("Network.enable");
await send("Network.setCookie", { name: "bnttopup_session", value: demoTok, url: "http://localhost:3107/" });

await send("Page.navigate", { url: `http://localhost:3107/gift/${token}` });
await sleep(5000);
let shot = await send("Page.captureScreenshot", { format: "png" });
writeFileSync("shots/gift-claim-birthday-98.png", Buffer.from(shot.data, "base64"));
console.log("SHOT shots/gift-claim-birthday-98.png");

await send("Page.navigate", { url: `http://localhost:3107/gift/${token2}` });
await sleep(4500);
shot = await send("Page.captureScreenshot", { format: "png" });
writeFileSync("shots/gift-claim-christmas-98.png", Buffer.from(shot.data, "base64"));
console.log("SHOT shots/gift-claim-christmas-98.png");

await send("Page.navigate", { url: `http://localhost:3107/gift/${token3}` });
await sleep(4500);
shot = await send("Page.captureScreenshot", { format: "png" });
writeFileSync("shots/gift-claim-tet-98.png", Buffer.from(shot.data, "base64"));
console.log("SHOT shots/gift-claim-tet-98.png");

await send("Page.navigate", { url: `http://localhost:3107/gift/${token4}` });
await sleep(4500);
shot = await send("Page.captureScreenshot", { format: "png" });
writeFileSync("shots/gift-claim-valentine-93.png", Buffer.from(shot.data, "base64"));
console.log("SHOT shots/gift-claim-valentine-93.png");

await send("Page.navigate", { url: "http://localhost:3107/gift/preview?template=midautumn" });
await sleep(4500);
shot = await send("Page.captureScreenshot", { format: "png" });
writeFileSync("shots/gift-preview-midautumn-98.png", Buffer.from(shot.data, "base64"));
console.log("SHOT shots/gift-preview-midautumn-98.png");

await send("Page.navigate", { url: "http://localhost:3107/" });
await sleep(4000);
await send("Runtime.evaluate", { expression: "document.querySelectorAll('section').forEach(el=>{if(el.textContent.includes('Tặng gói nạp'))el.scrollIntoView({block:'center'})})" });
await sleep(1200);
shot = await send("Page.captureScreenshot", { format: "png" });
writeFileSync("shots/home-gift-96.png", Buffer.from(shot.data, "base64"));
console.log("SHOT shots/home-gift-96.png");

await send("Page.navigate", { url: "http://localhost:3107/game/free-fire" });
await sleep(5000);
await send("Runtime.evaluate", {
  expression: `(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Tặng bạn bè'); if (b) b.click(); return !!b; })()`,
  returnByValue: true,
});
await sleep(800);
await send("Runtime.evaluate", {
  expression: `document.querySelector('.summary-card')?.scrollIntoView({ block: 'center' })`,
});
await sleep(600);
shot = await send("Page.captureScreenshot", { format: "png" });
writeFileSync("shots/gift-buy-templates-98.png", Buffer.from(shot.data, "base64"));
console.log("SHOT shots/gift-buy-templates-98.png");
ws.close();
proc.kill();
