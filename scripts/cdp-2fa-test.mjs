import { spawn, execFileSync } from "node:child_process";

const CHROME = "/home/hatch/workspace/tools/pptr-browsers/chrome-headless-shell/linux-157.0.8103.78/chrome-headless-shell-linux64/chrome-headless-shell";
const proc = spawn(CHROME, ["--headless", "--remote-debugging-port=9377", "--no-sandbox", "--disable-gpu", "--user-data-dir=/tmp/cdp-2fa-profile", "--window-size=1100,900", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(4000);
const targets = await (await fetch("http://127.0.0.1:9377/json")).json();
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
let seq = 0; const pend = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pend.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
await send("Page.enable"); await send("Runtime.enable");
async function goto(url, wait = 2800) { await send("Page.navigate", { url }); await sleep(wait); }
async function evalJs(expr) { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true }); return r?.result?.value; }
const text = () => evalJs("document.body.innerText");
const codeFor = (secret) => execFileSync("npx", ["tsx", "scripts/gen-code-tmp.ts", secret], { cwd: "/home/hatch/workspace/bnt-topup", env: { ...process.env, CHECKPOINT_DISABLE: "1" } }).toString().trim();

// 1) Đăng nhập admin (chưa có 2FA)
await goto("http://localhost:3107/admin/login");
await evalJs(`(() => {
  document.querySelector('input[name="email"]').value = 'admin@bnttopup.local';
  document.querySelector('input[name="password"]').value = 'admin12345';
  document.querySelector('form').requestSubmit();
  return 'submitted';
})()`);
await sleep(3500);
console.log("after login URL:", await evalJs("location.href"));

// 2) Mở trang bảo mật, bắt đầu ghi danh
await goto("http://localhost:3107/admin/security");
let t = await text();
console.log("security shows enable:", t.includes("chưa bật") || t.includes("Bật"));
let secret = await evalJs(`document.querySelector('code')?.textContent.trim()`);
if (!secret) {
  await evalJs(`(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('Bật 2FA')); b?.click(); return b ? 'clicked' : 'no button'; })()`);
  await sleep(3000);
  t = await text();
  secret = await evalJs(`document.querySelector('code')?.textContent.trim()`);
}
console.log("secret found:", secret ? secret.slice(0, 4) + "…" : "NONE", "| has QR:", await evalJs(`!!document.querySelector('svg, img')`));
if (!secret) { console.log("PAGE:", t.slice(0, 600)); proc.kill(); process.exit(1); }

// 3) Xác nhận bằng mã TOTP tính từ secret
const code1 = codeFor(secret);
await evalJs(`(() => {
  const inp = document.querySelector('input[name="code"]');
  inp.value = '${code1}';
  inp.closest('form').requestSubmit();
  return 'confirmed';
})()`);
await sleep(3500);
t = await text();
console.log("after confirm: enabled:", t.includes("đang bật") || t.includes("Đang bật"), "| recovery shown:", /[0-9a-f]{4}-[0-9a-f]{4}/.test(t));
const recovery = (t.match(/[0-9a-f]{4}-[0-9a-f]{4}/) || [])[0];
console.log("recovery sample:", recovery ?? "NONE");

// 4) Xoá cookie → đăng nhập lại → phải qua trang 2FA
await send("Network.clearBrowserCookies");
await goto("http://localhost:3107/admin/login");
await evalJs(`(() => {
  document.querySelector('input[name="email"]').value = 'admin@bnttopup.local';
  document.querySelector('input[name="password"]').value = 'admin12345';
  document.querySelector('form').requestSubmit();
  return 'submitted';
})()`);
await sleep(3500);
console.log("login2 URL (expect /2fa):", await evalJs("location.href"));

// 5) Nhập mã TOTP → vào được /admin
const code2 = codeFor(secret);
await evalJs(`(() => {
  const inp = document.querySelector('input[name="code"]');
  inp.value = '${code2}';
  inp.closest('form').requestSubmit();
  return 'verified';
})()`);
await sleep(3500);
console.log("after 2fa URL:", await evalJs("location.href"));

// 6) Đăng nhập bằng MÃ KHÔI PHỤC: xoá cookie, login, dùng recovery code
await send("Network.clearBrowserCookies");
await goto("http://localhost:3107/admin/login");
await evalJs(`(() => {
  document.querySelector('input[name="email"]').value = 'admin@bnttopup.local';
  document.querySelector('input[name="password"]').value = 'admin12345';
  document.querySelector('form').requestSubmit();
  return 'submitted';
})()`);
await sleep(3500);
await evalJs(`(() => {
  const inp = document.querySelector('input[name="code"]');
  inp.value = '${recovery}';
  inp.closest('form').requestSubmit();
  return 'recovery submitted';
})()`);
await sleep(3500);
console.log("after recovery URL:", await evalJs("location.href"));

// 7) Dùng LẠI cùng mã khôi phục → phải bị từ chối (mã dùng một lần)
await send("Network.clearBrowserCookies");
await goto("http://localhost:3107/admin/login");
await evalJs(`(() => {
  document.querySelector('input[name="email"]').value = 'admin@bnttopup.local';
  document.querySelector('input[name="password"]').value = 'admin12345';
  document.querySelector('form').requestSubmit();
  return 'submitted';
})()`);
await sleep(3500);
await evalJs(`(() => {
  const inp = document.querySelector('input[name="code"]');
  inp.value = '${recovery}';
  inp.closest('form').requestSubmit();
  return 'recovery reuse submitted';
})()`);
await sleep(3500);
const url7 = await evalJs("location.href");
const t7 = await text();
console.log("reuse recovery: still on 2fa page:", url7.includes("/2fa"), "| error shown:", t7.includes("không đúng") || t7.includes("không hợp lệ") || t7.includes("sai"));

proc.kill();
process.exit(0);
