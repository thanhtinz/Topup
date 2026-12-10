import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
const CHROME = "/home/hatch/workspace/tools/pptr-browsers/chrome-headless-shell/linux-157.0.8103.78/chrome-headless-shell-linux64/chrome-headless-shell";
mkdirSync("shots", { recursive: true });
const jobs = [
  ["mail-sample-code", 700], ["mail-sample-code", 380],
  ["mail-sample-order", 700], ["mail-sample-order", 380],
  ["mail-sample-price", 700],
];
const proc = spawn(CHROME, ["--headless", "--remote-debugging-port=9387", "--no-sandbox", "--disable-gpu", "--user-data-dir=/tmp/chrome-mail-shot", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(3500);
const targets = await (await fetch("http://127.0.0.1:9387/json")).json();
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
let seq = 0; const pend = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pend.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
await send("Page.enable"); await send("Runtime.enable");
for (const [name, w] of jobs) {
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 2, mobile: w < 500 });
  await send("Page.navigate", { url: `file:///home/hatch/workspace/bnt-topup/shots/${name}.html` });
  await sleep(1200);
  const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  const out = `shots/${name}-${w}.png`;
  writeFileSync(out, Buffer.from(r.data, "base64"));
  console.log("SHOT", out);
}
proc.kill();
