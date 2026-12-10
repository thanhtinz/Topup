import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const CHROME = "/home/hatch/workspace/tools/pptr-browsers/chrome-headless-shell/linux-157.0.8103.78/chrome-headless-shell-linux64/chrome-headless-shell";
const PORT = 9352;
const demoTok = readFileSync("/tmp/tok-demo.txt", "utf8").trim();
const proc = spawn(CHROME, ["--headless", `--remote-debugging-port=${PORT}`, "--user-data-dir=/tmp/chrome-gift-game-shot", "--no-sandbox", "--window-size=1280,1600", "about:blank"], { stdio: "ignore" });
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
await send("Page.navigate", { url: "http://localhost:3107/game/free-fire" });
await sleep(5000);
await send("Runtime.evaluate", {
  expression: `(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Tặng bạn bè'); if (b) { b.click(); return 'clicked'; } return 'not found'; })()`,
  returnByValue: true,
});
await sleep(800);
await send("Runtime.evaluate", {
  expression: `(() => { const s = document.getElementById('gift-recipient'); if (!s) return 'no select'; const opt = [...s.options].find(o => o.textContent.trim() === 'Minh Anh'); if (!opt) return 'no opt'; s.value = opt.value; s.dispatchEvent(new Event('change', { bubbles: true })); return 'picked ' + opt.value; })()`,
  returnByValue: true,
});
await sleep(800);
await send("Runtime.evaluate", {
  expression: `document.querySelector('.summary-card')?.scrollIntoView({ block: 'center' })`,
});
await sleep(600);
const shot = await send("Page.captureScreenshot", { format: "png" });
writeFileSync("shots/gift-in-product-88.png", Buffer.from(shot.data, "base64"));
console.log("SHOT shots/gift-in-product-88.png");
ws.close();
proc.kill();
