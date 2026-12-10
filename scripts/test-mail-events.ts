import { assertTestDb } from "./guard";
import { createServer, type Socket } from "node:net";
import { prisma } from "@/lib/db";
import { setSetting } from "@/lib/settings";
import { sealSecret } from "@/lib/gateways";
import { notifyUser } from "@/lib/notify";

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = "") => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x); } };

const captured: string[] = [];

function startSmtp(port: number) {
  const server = createServer((sock: Socket) => {
    let buf = "";
    let inData = false;
    let dataBuf = "";
    let authStep = 0;
    sock.write("220 localhost ESMTP\r\n");
    sock.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      for (;;) {
        if (inData) {
          const end = buf.indexOf("\r\n.\r\n");
          if (end === -1) { dataBuf += buf; buf = ""; break; }
          dataBuf += buf.slice(0, end);
          buf = buf.slice(end + 5);
          captured.push(dataBuf);
          dataBuf = "";
          inData = false;
          sock.write("250 OK queued\r\n");
          continue;
        }
        const nl = buf.indexOf("\r\n");
        if (nl === -1) break;
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 2);
        const up = line.toUpperCase();
        if (authStep === 1) { authStep = 2; sock.write("334 UGFzc3dvcmQ6\r\n"); continue; }
        if (authStep === 2) { authStep = 0; sock.write("235 2.7.0 Accepted\r\n"); continue; }
        if (up.startsWith("EHLO") || up.startsWith("HELO")) sock.write("250-localhost\r\n250 AUTH PLAIN LOGIN\r\n");
        else if (up.startsWith("AUTH PLAIN")) sock.write("235 2.7.0 Accepted\r\n");
        else if (up.startsWith("AUTH LOGIN")) { authStep = 1; sock.write("334 VXNlcm5hbWU6\r\n"); }
        else if (up.startsWith("MAIL FROM") || up.startsWith("RCPT TO") || up.startsWith("RSET") || up.startsWith("NOOP")) sock.write("250 OK\r\n");
        else if (up === "DATA") { inData = true; sock.write("354 End data with <CR><LF>.<CR><LF>\r\n"); }
        else if (up === "QUIT") { sock.write("221 Bye\r\n"); sock.end(); }
        else sock.write("250 OK\r\n");
      }
    });
    sock.on("error", () => undefined);
  });
  return new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve)).then(() => server);
}

function qpToUtf8(s: string): string {
  const clean = s.replace(/=\r\n/g, "");
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    if (clean[i] === "=" && /^[0-9A-F]{2}$/.test(clean.slice(i + 1, i + 3))) {
      bytes.push(parseInt(clean.slice(i + 1, i + 3), 16));
      i += 2;
    } else bytes.push(clean.charCodeAt(i) & 0xff);
  }
  return Buffer.from(bytes).toString("utf8");
}

function decodeMail(raw: string): string {
  let out = qpToUtf8(raw);
  const b64 = raw.match(/Content-Transfer-Encoding: base64\r\n\r\n([A-Za-z0-9+/=\r\n]+)/);
  if (b64) out += "\n" + Buffer.from(b64[1].replace(/\s+/g, ""), "base64").toString("utf8");
  const unfolded = raw.replace(/\r\n[ \t]+/g, " ");
  for (const m of unfolded.matchAll(/=\?UTF-8\?B\?([A-Za-z0-9+/=]+)\?=/g)) {
    out += "\nSUBJ:" + Buffer.from(m[1], "base64").toString("utf8");
  }
  return out;
}

async function waitCaptured(n: number, ms = 6000): Promise<boolean> {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (captured.length >= n) return true;
    await new Promise((r) => setTimeout(r, 150));
  }
  return captured.length >= n;
}

async function main() {
  assertTestDb();
  const PORT = 4599;
  const server = await startSmtp(PORT);
  try {
    await setSetting("site_url", "http://test.local");
    await setSetting("smtp_host", "127.0.0.1");
    await setSetting("smtp_port", String(PORT));
    await setSetting("smtp_secure", "0");
    await setSetting("smtp_user", "noreply@test.local");
    await setSetting("smtp_from", "noreply@test.local");
    await setSetting("smtp_pass", sealSecret("secret"));
    await setSetting("mail_ev_order", "1");
    await setSetting("mail_ev_deposit", "1");
    await setSetting("mail_ev_support", "1");

    const demo = await prisma.user.findUnique({ where: { email: "demo@bnttopup.local" }, select: { id: true } });
    if (!demo) throw new Error("no demo user");
    const notifBefore = await prisma.notification.count({ where: { userId: demo.id } });

    await notifyUser(demo.id, "ORDER", "Đơn hàng đã giao", "Đơn aniimo-0000001 đã nạp thành công.", "/account/orders");
    ok("ORDER bật → có mail", await waitCaptured(1));
    const m1 = decodeMail(captured[0] ?? "");
    ok("mail ORDER chứa tiêu đề", m1.includes("Đơn hàng đã giao"));
    ok("mail ORDER chứa nút về site", m1.includes("http://test.local/account/orders"));

    await setSetting("mail_ev_order", "0");
    await notifyUser(demo.id, "ORDER", "Đơn hàng đã giao", "Đơn aniimo-0000002 đã nạp thành công.", "/account/orders");
    await new Promise((r) => setTimeout(r, 1800));
    ok("ORDER tắt → không mail", captured.length === 1, `captured=${captured.length}`);
    await setSetting("mail_ev_order", "1");

    await notifyUser(demo.id, "SYSTEM", "Giá gói vừa giảm", "Gói X đã giảm giá.", "/game/free-fire");
    await new Promise((r) => setTimeout(r, 1800));
    ok("SYSTEM → không mail qua notify (engage tự gửi)", captured.length === 1, `captured=${captured.length}`);

    await notifyUser(demo.id, "DEPOSIT", "Nạp tiền thành công", "Lệnh nạp BNT100001 đã được cộng vào ví.", "/account/deposit");
    ok("DEPOSIT bật → có mail", await waitCaptured(2));
    const m2 = decodeMail(captured[1] ?? "");
    ok("mail DEPOSIT chứa tiêu đề", m2.includes("Nạp tiền thành công"));

    await notifyUser(demo.id, "SUPPORT", "Hỗ trợ đã trả lời ticket của bạn", "TK000001 — Hỏi về đơn hàng", "/account/tickets/TK000001");
    ok("SUPPORT bật → có mail", await waitCaptured(3));

    const notifAfter = await prisma.notification.count({ where: { userId: demo.id } });
    ok("thông báo trong web vẫn tạo đủ 5", notifAfter - notifBefore === 5, `delta=${notifAfter - notifBefore}`);
  } finally {
    server.close();
  }
  console.log(`RESULT pass=${pass} fail=${fail}`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
