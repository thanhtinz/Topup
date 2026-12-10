import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";

const CHROME = "/home/hatch/workspace/tools/pptr-browsers/chrome-headless-shell/linux-157.0.8103.78/chrome-headless-shell-linux64/chrome-headless-shell";
mkdirSync("/tmp/shots-pro", { recursive: true });
const proc = spawn(CHROME, ["--headless", "--remote-debugging-port=9367", "--no-sandbox", "--disable-gpu", "--window-size=1280,900", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(4000);
const targets = await (await fetch("http://127.0.0.1:9367/json")).json();
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
let seq = 0; const pend = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pend.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
await send("Page.enable"); await send("Runtime.enable"); await send("Emulation.enable");

async function shot(name, url, w, h) {
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
  await send("Page.navigate", { url });
  await sleep(4500);
  const r = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`/tmp/shots-pro/${name}.png`, Buffer.from(r.data, "base64"));
  console.log("shot", name);
}

await shot("home-desktop", "http://localhost:3107/", 1280, 900);
await shot("home-mobile", "http://localhost:3107/", 390, 844);
await shot("notfound-desktop", "http://localhost:3107/trang-khong-ton-tai-xyz", 1280, 900);
await shot("game-mobile", "http://localhost:3107/game/free-fire", 390, 844);
proc.kill();
