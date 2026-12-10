import { spawn } from "node:child_process";

const CHROME = "/home/hatch/workspace/tools/pptr-browsers/chrome-headless-shell/linux-157.0.8103.78/chrome-headless-shell-linux64/chrome-headless-shell";
const proc = spawn(CHROME, ["--headless", "--remote-debugging-port=9375", "--no-sandbox", "--disable-gpu", "--user-data-dir=/tmp/cdp-apng-profile", "--window-size=420,900", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(4000);
const targets = await (await fetch("http://127.0.0.1:9375/json")).json();
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
let seq = 0; const pend = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pend.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
await send("Page.enable"); await send("Runtime.enable");
async function evalJs(expr) { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); return r?.result?.value ?? r?.exceptionDetails?.text; }

await send("Page.navigate", { url: "http://localhost:3107/game/trang-tri-discord" });
await sleep(4000);
const snap = `(() => {
  const c = [...document.querySelectorAll('.dcard')].find(x => x.innerText.includes('Hydro Blast'));
  const img = c.querySelector('img');
  const cv = document.createElement('canvas'); cv.width = 90; cv.height = 176;
  const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0, 90, 176);
  const d = ctx.getImageData(0, 0, 90, 176).data;
  let s = 0; for (let i = 0; i < d.length; i += 40) s += d[i] * 3 + d[i+1] * 5 + d[i+2] * 7;
  return s;
})()`;
const s1 = await evalJs(snap);
await sleep(1500);
const s2 = await evalJs(snap);
console.log("canvas checksum t0:", s1, "| t+1.5s:", s2, "| ANIMATING:", s1 !== s2);
proc.kill();
process.exit(0);
