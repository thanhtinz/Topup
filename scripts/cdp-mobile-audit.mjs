import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const CHROME = "/home/hatch/workspace/tools/pptr-browsers/chrome-headless-shell/linux-157.0.8103.78/chrome-headless-shell-linux64/chrome-headless-shell";
const demoTok = readFileSync("/tmp/tok-demo.txt", "utf8").trim();
mkdirSync("/tmp/shots-mobile", { recursive: true });
const proc = spawn(CHROME, ["--headless", "--remote-debugging-port=9369", "--no-sandbox", "--disable-gpu", "--window-size=390,844", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(4000);
const targets = await (await fetch("http://127.0.0.1:9369/json")).json();
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
let seq = 0; const pend = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pend.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable"); await send("Emulation.enable");
await send("Network.setCookie", { name: "bnttopup_session", value: demoTok, url: "http://localhost:3107/" });
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

const PAGES = [
  ["home", "/"],
  ["games", "/games"],
  ["game-detail", "/game/free-fire"],
  ["partnership", "/partnership"],
  ["blog", "/blog"],
  ["account", "/account"],
  ["orders", "/account/orders"],
  ["deposit", "/account/deposit"],
  ["partner", "/partner"],
  ["partner-deliverables", "/partner/deliverables"],
];

for (const [name, path] of PAGES) {
  await send("Page.navigate", { url: `http://localhost:3107${path}` });
  await sleep(3200);
  const r = await send("Runtime.evaluate", {
    expression: `(() => {
      const vw = document.documentElement.clientWidth;
      const sw = document.documentElement.scrollWidth;
      const wide = [];
      document.querySelectorAll("body *").forEach((el) => {
        const b = el.getBoundingClientRect();
        if (b.width > 0 && (b.right > vw + 1 || b.left < -1) && b.width <= sw) {
          const tag = el.tagName.toLowerCase() + (el.className && typeof el.className === "string" ? "." + el.className.split(" ").slice(0, 2).join(".") : "");
          if (!wide.some((w) => w.tag === tag)) wide.push({ tag, right: Math.round(b.right), w: Math.round(b.width) });
        }
      });
      const smallTargets = [];
      document.querySelectorAll("a, button").forEach((el) => {
        const b = el.getBoundingClientRect();
        if (b.width > 0 && b.height > 0 && b.height < 36 && b.bottom > 0 && b.top < innerHeight) {
          const label = (el.innerText || el.getAttribute("aria-label") || "").trim().slice(0, 24);
          if (label) smallTargets.push({ label, h: Math.round(b.height) });
        }
      });
      const inputs = [];
      document.querySelectorAll("input, select, textarea").forEach((el) => {
        const fs = parseFloat(getComputedStyle(el).fontSize);
        if (fs && fs < 16) inputs.push({ name: el.name || el.type, fs });
      });
      return { vw, sw, overflow: sw - vw, wide: wide.slice(0, 5), smallTargets: smallTargets.slice(0, 6), smallTargetCount: smallTargets.length, inputs: inputs.slice(0, 4) };
    })()`,
    returnByValue: true,
  });
  console.log(name, JSON.stringify(r?.result?.value));
  const shot = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`/tmp/shots-mobile/${name}.png`, Buffer.from(shot.data, "base64"));
}
proc.kill();
