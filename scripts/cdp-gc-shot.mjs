import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const CHROME = "/home/hatch/workspace/tools/pptr-browsers/chrome-headless-shell/linux-157.0.8103.78/chrome-headless-shell-linux64/chrome-headless-shell";
const PORT = 9331;
const BASE = "http://localhost:3107";

const proc = spawn(CHROME, ["--headless", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/chrome-gc-${Date.now()}`, "--no-sandbox", "--window-size=1280,900"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connect() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      const j = await r.json();
      return new WebSocket(j.webSocketDebuggerUrl);
    } catch { await sleep(500); }
  }
  throw new Error("no cdp");
}

const ws = await connect();
await new Promise((res) => { ws.onopen = res; });
let id = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
};
const send = (method, params = {}, sessionId) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });

const { targetId } = await send("Target.createTarget", { url: "about:blank" });
const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
await send("Page.enable", {}, sessionId);
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 2, mobile: false }, sessionId);

async function shot(url, file, clickText) {
  await send("Page.navigate", { url }, sessionId);
  await sleep(3500);
  if (clickText) {
    await send("Runtime.evaluate", {
      expression: `(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes(${JSON.stringify(clickText)})); if (b) { b.click(); b.scrollIntoView({block:'center'}); } return !!b; })()`,
      returnByValue: true,
    }, sessionId);
    await sleep(1200);
  }
  const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }, sessionId);
  writeFileSync(file, Buffer.from(data, "base64"));
  console.log("SHOT", file);
}

await shot(`${BASE}/game/free-fire`, "shots/giftcodes-dropdown-84.png", "Giftcode");
proc.kill();
process.exit(0);
