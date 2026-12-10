import { spawn } from "node:child_process";

const CHROME = "/home/hatch/workspace/tools/pptr-browsers/chrome-headless-shell/linux-157.0.8103.78/chrome-headless-shell-linux64/chrome-headless-shell";
const proc = spawn(CHROME, ["--headless", "--remote-debugging-port=9379", "--no-sandbox", "--disable-gpu", "--user-data-dir=/tmp/cdp-2fa-diag", "--window-size=1100,900", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(4000);
const targets = await (await fetch("http://127.0.0.1:9379/json")).json();
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
let seq = 0; const pend = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pend.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
await send("Page.enable"); await send("Runtime.enable");
async function goto(url, wait = 2800) { await send("Page.navigate", { url }); await sleep(wait); }
async function evalJs(expr) { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true }); return r?.result?.value; }

await goto("http://localhost:3107/admin/login");
await evalJs(`(() => {
  document.querySelector('input[name="email"]').value = 'admin@bnttopup.local';
  document.querySelector('input[name="password"]').value = 'admin12345';
  document.querySelector('form').requestSubmit();
  return 'ok';
})()`);
await sleep(3500);
await goto("http://localhost:3107/admin/security");
console.log("URL:", await evalJs("location.href"));
console.log("FORMS:", await evalJs(`[...document.querySelectorAll('form')].map(f => [...f.querySelectorAll('button')].map(b => b.textContent.trim()).join(',')).join(' || ')`));
console.log("CODES:", await evalJs(`[...document.querySelectorAll('code')].map(c => c.textContent.trim().slice(0, 40)).join(' || ')`));
console.log("TEXT:", (await evalJs("document.body.innerText")).slice(0, 500));
proc.kill();
process.exit(0);
