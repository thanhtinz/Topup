import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const CHROME = "/home/hatch/workspace/tools/pptr-browsers/chrome-headless-shell/linux-157.0.8103.78/chrome-headless-shell-linux64/chrome-headless-shell";
const proc = spawn(CHROME, ["--headless", "--remote-debugging-port=9381", "--no-sandbox", "--disable-gpu", "--user-data-dir=/tmp/cdp-dep-shot", "--window-size=390,844", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(4000);
const targets = await (await fetch("http://127.0.0.1:9381/json")).json();
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
let seq = 0; const pend = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pend.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

const token = readFileSync("/tmp/tok-demo.txt", "utf8").trim();
await send("Network.setCookie", { name: "bnttopup_session", value: token, domain: "localhost", path: "/" });
await send("Page.navigate", { url: "http://localhost:3107/account/deposit?tab=lichsu" });
await sleep(3500);
const url = await send("Runtime.evaluate", { expression: "location.href", returnByValue: true });
console.log("URL:", url?.result?.value);
const shot = await send("Page.captureScreenshot", { format: "png" });
writeFileSync("/home/hatch/workspace/bnt-topup/shots/deposit-history-iphone.png", Buffer.from(shot.data, "base64"));
console.log("shot saved");
proc.kill();
process.exit(0);
