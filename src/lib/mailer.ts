import nodemailer from "nodemailer";
import { getSettings } from "./settings";
import { openSecret } from "./gateways";

export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
  secure: boolean;
}

export async function getSmtpConfig(): Promise<SmtpConfig> {
  const s = await getSettings();
  return {
    host: (s.smtp_host ?? "").trim(),
    port: parseInt(s.smtp_port ?? "587", 10) || 587,
    user: (s.smtp_user ?? "").trim(),
    pass: openSecret(s.smtp_pass),
    from: (s.smtp_from ?? "").trim(),
    secure: s.smtp_secure === "1",
  };
}

export async function isMailConfigured(): Promise<boolean> {
  const c = await getSmtpConfig();
  return !!(c.host && c.user && c.pass);
}

export async function sendMail(to: string, subject: string, html: string): Promise<boolean> {
  const cfg = await getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) return false;
  const s = await getSettings();
  try {
    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: { user: cfg.user, pass: cfg.pass },
      connectionTimeout: 12000,
      greetingTimeout: 8000,
      socketTimeout: 15000,
    });
    await transporter.sendMail({
      from: `"${s.site_name || "BNT Game"}" <${cfg.from || cfg.user}>`,
      to,
      subject,
      html,
    });
    return true;
  } catch {
    return false;
  }
}

export function escHtml(x: string): string {
  return x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export async function mailLayout(opts: { title: string; bodyHtml: string; ctaText?: string; ctaUrl?: string }): Promise<string> {
  const s = await getSettings();
  const site = s.site_name || "BNT Game";
  const support = (s.support_email ?? "").trim();
  const cta = opts.ctaText && opts.ctaUrl
    ? `<tr><td style="padding:22px 0 4px"><a href="${escHtml(opts.ctaUrl)}" style="display:inline-block;background:#171E2C;color:#ffffff;text-decoration:none;padding:12px 26px;border-radius:10px;font-weight:700;font-size:15px">${escHtml(opts.ctaText)}</a></td></tr>`
    : "";
  return `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#F7F4EE">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F4EE">
  <tr><td align="center" style="padding:28px 12px">
    <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border:1px solid #E7E0D2;border-radius:16px;overflow:hidden">
      <tr><td style="background:#171E2C;padding:18px 28px">
        <span style="font-family:Arial,Helvetica,sans-serif;font-size:19px;font-weight:800;color:#ffffff;letter-spacing:.2px">${escHtml(site)}</span>
      </td></tr>
      <tr><td style="height:3px;background:#0B63E5;font-size:0;line-height:0">&nbsp;</td></tr>
      <tr><td style="padding:26px 28px 8px;font-family:Arial,Helvetica,sans-serif">
        <div style="font-size:20px;font-weight:800;color:#171310;line-height:1.3">${escHtml(opts.title)}</div>
      </td></tr>
      <tr><td style="padding:10px 28px 6px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.65;color:#3D4454">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.65;color:#3D4454">${opts.bodyHtml}</td></tr>${cta}</table>
      </td></tr>
      <tr><td style="padding:18px 28px 24px">
        <div style="border-top:1px solid #E7E0D2;padding-top:14px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:#8A97AB">
          ${support ? `Cần hỗ trợ? Liên hệ <a href="mailto:${escHtml(support)}" style="color:#0B63E5;text-decoration:none">${escHtml(support)}</a><br>` : ""}
          ${escHtml(site)} · Email tự động, vui lòng không trả lời thư này.
        </div>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
}

export async function composeCodeEmail(code: string, purpose: "REGISTER" | "RESET"): Promise<{ subject: string; html: string }> {
  const s = await getSettings();
  const site = s.site_name || "BNT Game";
  const isReg = purpose === "REGISTER";
  const title = isReg ? "Xác nhận đăng ký tài khoản" : "Đặt lại mật khẩu";
  const intro = isReg
    ? `Bạn vừa đăng ký tài khoản tại ${escHtml(site)}. Nhập mã dưới đây để hoàn tất đăng ký:`
    : `Bạn vừa yêu cầu đặt lại mật khẩu tại ${escHtml(site)}. Nhập mã dưới đây để tiếp tục:`;
  const bodyHtml = `
    <p style="margin:0 0 16px">${intro}</p>
    <div style="background:#EEF4FF;border:1px solid #B9D2F7;border-radius:12px;padding:18px;text-align:center">
      <span style="font-size:34px;font-weight:800;letter-spacing:10px;color:#0B63E5">${escHtml(code)}</span>
    </div>
    <p style="margin:16px 0 0;color:#5B6B84">Mã có hiệu lực trong 10 phút. Nếu bạn không thực hiện yêu cầu này, cứ bỏ qua email này.</p>`;
  return { subject: `[${site}] ${title} — mã ${code}`, html: await mailLayout({ title, bodyHtml }) };
}

export async function sendCodeEmail(to: string, code: string, purpose: "REGISTER" | "RESET"): Promise<boolean> {
  const { subject, html } = await composeCodeEmail(code, purpose);
  return sendMail(to, subject, html);
}

const EVENT_SETTING: Record<string, string> = {
  ORDER: "mail_ev_order",
  DEPOSIT: "mail_ev_deposit",
  SUPPORT: "mail_ev_support",
};

export function mailEventSettingKey(kind: string): string | null {
  return EVENT_SETTING[kind] ?? null;
}

export async function composeEventEmail(title: string, body: string, link?: string): Promise<{ subject: string; html: string }> {
  const s = await getSettings();
  const site = s.site_name || "BNT Game";
  const base = (s.site_url ?? "").replace(/\/+$/, "");
  const url = link && base ? base + (link.startsWith("/") ? link : "/" + link) : "";
  const bodyHtml = `<p style="margin:0">${escHtml(body).replace(/\n/g, "<br>")}</p>`;
  const html = await mailLayout({ title, bodyHtml, ctaText: url ? "Xem chi tiết" : undefined, ctaUrl: url || undefined });
  return { subject: `[${site}] ${title}`, html };
}

export async function sendEventMail(to: string, title: string, body: string, link?: string): Promise<boolean> {
  const { subject, html } = await composeEventEmail(title, body, link);
  return sendMail(to, subject, html);
}
