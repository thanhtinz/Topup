import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const CHROME = "/home/hatch/workspace/tools/pptr-browsers/chrome-headless-shell/linux-157.0.8103.78/chrome-headless-shell-linux64/chrome-headless-shell";
const adminTok = readFileSync("/tmp/tok-admin.txt", "utf8").trim();
mkdirSync("shots", { recursive: true });
const proc = spawn(CHROME, ["--headless", "--remote-debugging-port=9371", "--no-sandbox", "--disable-gpu", "--window-size=1280,900", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(3500);
const targets = await (await fetch("http://127.0.0.1:9371/json")).json();
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
let seq = 0; const pend = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pend.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
const shot = async (name) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`shots/${name}`, Buffer.from(r.data, "base64")); console.log("SHOT", name); };
const ev = (expression) => send("Runtime.evaluate", { expression, returnByValue: true });

// Homepage desktop -> scroll to partners
await send("Page.navigate", { url: "http://localhost:3107/" });
await sleep(3500);
await ev(`document.querySelector('.partners-marquee')?.scrollIntoView({block:'center'})`);
await sleep(700);
await shot("partners-home-desktop.png");
const info = await ev(`(() => { const m = document.querySelector('.partners-marquee'); const chips = document.querySelectorAll('.partner-chip'); return { found: !!m, chips: chips.length, trackAnim: m ? getComputedStyle(m.querySelector('.partners-track')).animationName : null }; })()`);
console.log("HOME_INFO", JSON.stringify(info.result.value));
// Click first chip -> modal
await ev(`document.querySelector('.partner-chip')?.click()`);
await sleep(800);
await shot("partners-modal-desktop.png");
const modal = await ev(`(() => { const c = document.querySelector('.modal-card'); return c ? c.innerText.slice(0, 300) : null; })()`);
console.log("MODAL_TEXT", JSON.stringify(modal.result.value));
// Admin partners page
await send("Network.setCookie", { name: "bnttopup_session", value: adminTok, url: "http://localhost:3107/" });
await send("Page.navigate", { url: "http://localhost:3107/admin/partners" });
await sleep(3000);
await shot("partners-admin.png");
const adm = await ev(`document.title + ' | ' + (document.querySelector('h1,h2')?.innerText ?? '')`);
console.log("ADMIN_INFO", JSON.stringify(adm.result.value));
proc.kill();
