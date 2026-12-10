"use server";
import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { prisma } from "@/lib/db";
import { makeSessionToken, SESSION_COOKIE_NAME, TWOFA_COOKIE } from "@/lib/session";
import { getCurrentUser, safeNextPath } from "@/lib/auth";
import { buyPackage, newDepositCode } from "@/lib/orders";
import { buySteamTopup, STEAM_SLUG } from "@/lib/steam";
import { buyTelegram, TG_SLUG } from "@/lib/telegram";
import { parseMoneyToCents, fmtUSD } from "@/lib/money";
import { audit, getSettings } from "@/lib/settings";
import { dict } from "@/lib/i18n";
import { getPrefs } from "@/lib/prefs";

async function setSession(userId: number, role: string, sessionVersion = 0) {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, makeSessionToken(userId, role, sessionVersion), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 30 * 24 * 3600,
  });
}


function formClientRef(formData: FormData): string | undefined {
  const raw = String(formData.get("clientRef") ?? "");
  return /^[A-Za-z0-9_-]{4,64}$/.test(raw) ? raw : undefined;
}

async function finishRegistration(name: string, email: string, passwordHash: string, refRaw: string): Promise<never> {
  const t = dict((await getPrefs()).lang);
  let referredById: number | null = null;
  const refMatch = /^KH(\d+)$/i.exec(refRaw.trim());
  if (refMatch) {
    const referrer = await prisma.user.findUnique({ where: { id: parseInt(refMatch[1], 10) }, select: { id: true } });
    if (referrer) referredById = referrer.id;
  }
  const user = await prisma.user.create({
    data: { name: name.slice(0, 60), email: email.slice(0, 254), passwordHash, referredById },
  });
  await setSession(user.id, user.role, user.sessionVersion);
  redirect("/account?msg=" + encodeURIComponent(t.m_register_success));
}

export async function registerAction(formData: FormData) {
  const t = dict((await getPrefs()).lang);
  if (String(formData.get("agree") ?? "") !== "1") {
    redirect("/?auth=register&err=" + encodeURIComponent(t.m_agree_terms));
  }
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (name.length < 2) redirect("/?auth=register&err=" + encodeURIComponent(t.m_name_too_short));
  // Trần độ dài (audit P3-23): trước đây tên/email dài tuỳ ý lọt vào DB và
  // payload mã xác nhận; updateNameAction vốn đã chặn tên ở 60 ký tự.
  if (name.length > 60) redirect("/?auth=register&err=" + encodeURIComponent(t.m_name_too_long));
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) redirect("/?auth=register&err=" + encodeURIComponent(t.m_email_invalid));
  if (password.length < 8) redirect("/?auth=register&err=" + encodeURIComponent(t.m_password_min));
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) redirect("/?auth=register&err=" + encodeURIComponent(t.m_email_registered));
  const passwordHash = await bcrypt.hash(password, 10);
  const refRaw = String(formData.get("ref") ?? "");
  const { isMailConfigured, sendCodeEmail } = await import("@/lib/mailer");
  if (await isMailConfigured()) {
    const { issueEmailCode } = await import("@/lib/emailcodes");
    const issued = await issueEmailCode(email, "REGISTER", JSON.stringify({ name, passwordHash, ref: refRaw }));
    if ("cooldown" in issued) {
      redirect(`/?auth=verify&email=${encodeURIComponent(email)}&err=${encodeURIComponent(t.m_code_cooldown_register)}`);
    }
    if ("error" in issued) redirect("/?auth=register&err=" + encodeURIComponent(t.m_code_create_failed));
    const sent = await sendCodeEmail(email, issued.code, "REGISTER");
    if (!sent) redirect("/?auth=register&err=" + encodeURIComponent(t.m_email_send_failed_register));
    redirect(`/?auth=verify&email=${encodeURIComponent(email)}&msg=${encodeURIComponent(t.m_code_sent_to.replace("{email}", email))}`);
  }
  return finishRegistration(name, email, passwordHash, refRaw);
}

export async function verifyRegisterAction(formData: FormData) {
  const t = dict((await getPrefs()).lang);
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const code = String(formData.get("code") ?? "");
  const back = (err: string): never => redirect(`/?auth=verify&email=${encodeURIComponent(email)}&err=${encodeURIComponent(err)}`);
  const { verifyEmailCode, codeErrorText } = await import("@/lib/emailcodes");
  const res = await verifyEmailCode(email, "REGISTER", code);
  if (!res.ok) back(codeErrorText(res.reason, (await getPrefs()).lang));
  const payloadJson = res.ok ? res.payload : "";
  let payload: { name?: string; passwordHash?: string; ref?: string } = {};
  try { payload = JSON.parse(payloadJson || "{}"); } catch { /* payload hỏng = coi như phiên hết hạn */ }
  const pName = payload.name ?? "";
  const pHash = payload.passwordHash ?? "";
  if (!pName || !pHash) back(t.m_verify_session_invalid);
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) redirect("/?auth=login&err=" + encodeURIComponent(t.m_email_registered_login));
  return finishRegistration(pName, email, pHash, payload.ref ?? "");
}

export async function loginAction(formData: FormData) {
  const t = dict((await getPrefs()).lang);
  const next = String(formData.get("next") ?? "");
  const nextSafe = safeNextPath(next, "");
  const nextQ = nextSafe ? "&next=" + encodeURIComponent(nextSafe) : "";
  if (String(formData.get("agree") ?? "") !== "1") {
    redirect("/?auth=login&err=" + encodeURIComponent(t.m_agree_terms) + nextQ);
  }
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const { loginLocked, recordLoginFailure, clearLoginFailures } = await import("@/lib/login-guard");
  const guardKey = `login:${email}`;
  if (loginLocked(guardKey)) {
    redirect("/?auth=login&err=" + encodeURIComponent(t.m_account_locked) + nextQ);
  }
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.active || !(await bcrypt.compare(password, user.passwordHash))) {
    recordLoginFailure(guardKey);
    redirect("/?auth=login&err=" + encodeURIComponent(t.m_login_wrong) + nextQ);
  }
  clearLoginFailures(guardKey);
  await setSession(user.id, user.role, user.sessionVersion);
  redirect(nextSafe || "/account");
}

export async function forgotPasswordAction(formData: FormData) {
  const t = dict((await getPrefs()).lang);
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect("/?auth=forgot&err=" + encodeURIComponent(t.m_email_invalid));
  }
  const { isMailConfigured, sendCodeEmail } = await import("@/lib/mailer");
  if (!(await isMailConfigured())) {
    redirect("/?auth=forgot&err=" + encodeURIComponent(t.m_reset_not_enabled));
  }
  const user = await prisma.user.findUnique({ where: { email } });
  if (user) {
    const { issueEmailCode } = await import("@/lib/emailcodes");
    const issued = await issueEmailCode(email, "RESET");
    if ("code" in issued) {
      const sent = await sendCodeEmail(email, issued.code, "RESET");
      if (!sent) redirect("/?auth=forgot&err=" + encodeURIComponent(t.m_email_send_failed_now));
    }
  }
  redirect(`/?auth=reset&email=${encodeURIComponent(email)}&msg=${encodeURIComponent(t.m_reset_code_sent_if_exists)}`);
}

export async function resetPasswordAction(formData: FormData) {
  const t = dict((await getPrefs()).lang);
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const code = String(formData.get("code") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const back = (err: string): never => redirect(`/?auth=reset&email=${encodeURIComponent(email)}&err=${encodeURIComponent(err)}`);
  if (password.length < 8) back(t.m_password_min);
  if (password !== confirm) back(t.m_password_mismatch);
  const user = await prisma.user.findUnique({ where: { email } });
  const userId = user?.id ?? 0;
  if (!userId) back(t.m_code_wrong);
  const { verifyEmailCode, codeErrorText } = await import("@/lib/emailcodes");
  const res = await verifyEmailCode(email, "RESET", code);
  if (!res.ok) back(codeErrorText(res.reason, (await getPrefs()).lang));
  await prisma.user.update({ where: { id: userId }, data: { passwordHash: await bcrypt.hash(password, 10), sessionVersion: { increment: 1 } } });
  redirect("/?auth=login&msg=" + encodeURIComponent(t.m_reset_success));
}

export async function resendCodeAction(formData: FormData) {
  const t = dict((await getPrefs()).lang);
  const purposeRaw = String(formData.get("purpose") ?? "");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const purpose = purposeRaw === "reset" ? "RESET" : "REGISTER";
  const mode = purpose === "RESET" ? "reset" : "verify";
  const back = (params: string): never => redirect(`/?auth=${mode}&email=${encodeURIComponent(email)}&${params}`);
  const { isMailConfigured, sendCodeEmail } = await import("@/lib/mailer");
  if (!(await isMailConfigured())) back(`err=${encodeURIComponent(t.m_email_not_configured)}`);
  const { issueEmailCode, peekEmailCodePayload } = await import("@/lib/emailcodes");
  let payload = "";
  if (purpose === "REGISTER") {
    payload = (await peekEmailCodePayload(email, "REGISTER")) ?? "";
    if (!payload) back(`err=${encodeURIComponent(t.m_verify_session_expired)}`);
  } else {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) back(`msg=${encodeURIComponent(t.m_reset_code_resent_if_exists)}`);
  }
  const issued = await issueEmailCode(email, purpose, payload);
  if ("cooldown" in issued) back(`err=${encodeURIComponent(t.m_code_cooldown_resend)}`);
  if ("error" in issued) back(`err=${encodeURIComponent(t.m_code_create_failed_short)}`);
  const sent = await sendCodeEmail(email, (issued as { code: string }).code, purpose);
  if (!sent) back(`err=${encodeURIComponent(t.m_email_send_failed_now)}`);
  back(`msg=${encodeURIComponent(t.m_code_resent)}`);
}

export async function adminLoginAction(formData: FormData) {
  const t = dict((await getPrefs()).lang);
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const { loginLocked, recordLoginFailure, clearLoginFailures } = await import("@/lib/login-guard");
  const guardKey = `admin:${email}`;
  if (loginLocked(guardKey)) {
    redirect("/admin/login?err=" + encodeURIComponent(t.m_account_locked));
  }
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.active || (user.role !== "ADMIN" && user.role !== "STAFF") || !(await bcrypt.compare(password, user.passwordHash))) {
    recordLoginFailure(guardKey);
    redirect("/admin/login?err=" + encodeURIComponent(t.m_admin_login_wrong));
  }
  clearLoginFailures(guardKey);
  // 2FA: mật khẩu đúng nhưng tài khoản đã bật TOTP thì CHƯA cấp phiên —
  // cấp cookie chờ 5 phút (ký HMAC) rồi sang bước nhập mã.
  if (user.totpEnabledAt && user.totpSecretEnc) {
    const { signSession } = await import("@/lib/crypto");
    const store = await cookies();
    store.set(TWOFA_COOKIE, signSession(JSON.stringify({ userId: user.id, purpose: "admin2fa", exp: Date.now() + 5 * 60 * 1000 })), {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/admin", maxAge: 5 * 60,
    });
    redirect("/admin/login/2fa");
  }
  await setSession(user.id, user.role, user.sessionVersion);
  redirect("/admin");
}

export async function adminVerifyTotpAction(formData: FormData) {
  const store = await cookies();
  const token = store.get(TWOFA_COOKIE)?.value;
  const { verifySignedPayload, decryptSecret } = await import("@/lib/crypto");
  const payloadRaw = verifySignedPayload(token);
  let userId = 0;
  try {
    const p = payloadRaw ? (JSON.parse(payloadRaw) as { userId?: number; purpose?: string; exp?: number }) : null;
    if (p && p.purpose === "admin2fa" && typeof p.exp === "number" && Date.now() < p.exp && typeof p.userId === "number") userId = p.userId;
  } catch { userId = 0; }
  if (!userId) redirect("/admin/login?err=" + encodeURIComponent("Phiên xác thực đã hết hạn — đăng nhập lại."));
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.active || (user.role !== "ADMIN" && user.role !== "STAFF") || !user.totpEnabledAt || !user.totpSecretEnc) {
    redirect("/admin/login?err=" + encodeURIComponent("Phiên xác thực không hợp lệ — đăng nhập lại."));
  }
  const { loginLocked, recordLoginFailure, clearLoginFailures } = await import("@/lib/login-guard");
  const guardKey = `admin2fa:${user!.id}`;
  if (loginLocked(guardKey)) {
    redirect("/admin/login?err=" + encodeURIComponent("Nhập sai quá nhiều lần — đăng nhập lại sau ít phút."));
  }
  const code = String(formData.get("code") ?? "").trim();
  const { verifyTotp, consumeRecoveryCode } = await import("@/lib/totp");
  const secret = decryptSecret(user!.totpSecretEnc!);
  let ok = !!secret && verifyTotp(secret, code);
  if (!ok && code.replace(/[^a-zA-Z0-9]/g, "").length >= 8) {
    const remaining = consumeRecoveryCode(user!.totpRecoveryJson, code);
    if (remaining) {
      ok = true;
      await prisma.user.update({ where: { id: user!.id }, data: { totpRecoveryJson: JSON.stringify(remaining) } });
      await audit(user!.id, "admin.2fa_recovery_used", `Còn ${remaining.length} mã khôi phục`);
    }
  }
  if (!ok) {
    recordLoginFailure(guardKey);
    redirect("/admin/login/2fa?err=" + encodeURIComponent("Mã không đúng — kiểm tra lại ứng dụng xác thực."));
  }
  clearLoginFailures(guardKey);
  store.delete(TWOFA_COOKIE);
  await setSession(user!.id, user!.role, user!.sessionVersion);
  redirect("/admin");
}

export async function logoutAction() {
  const store = await cookies();
  store.delete(SESSION_COOKIE_NAME);
  redirect("/");
}

export async function buyAction(formData: FormData) {
  const t = dict((await getPrefs()).lang);
  const user = await getCurrentUser();
  const packageId = Number(formData.get("packageId"));
  if (!user) redirect(`/login?next=/game/${String(formData.get("slug") ?? "")}`);
  const fields: Record<string, string> = {};
  for (const [k, v] of formData.entries()) {
    if (k.startsWith("field_")) fields[k.slice(6)] = String(v);
  }
  try {
    const order = await buyPackage({
      userId: user.id,
      packageId,
      qty: Number(formData.get("qty") ?? 1),
      fields,
      promoCode: String(formData.get("promo") ?? "") || undefined,
      clientRef: formClientRef(formData),
      usePoints: parseInt(String(formData.get("usePoints") ?? "0"), 10) || 0,
    });
    redirect(`/account/orders?msg=${encodeURIComponent(t.m_order_placed.replace("{code}", order.code))}`);
  } catch (e) {
    unstable_rethrow(e); 
    const msg = e instanceof Error ? e.message : "BUY_FAILED";
    const friendly =
      msg === "INSUFFICIENT_BALANCE" ? t.m_insufficient_balance :
      msg === "PACKAGE_UNAVAILABLE" ? t.m_package_unavailable :
      msg === "PROMO_INVALID" ? t.m_promo_invalid :
      msg === "FLASH_SOLD_OUT" ? t.m_flash_sold_out :
      msg.startsWith("MISSING_FIELD:") ? t.m_missing_field.replace("{label}", msg.slice(13)) :
      t.m_buy_failed;
    redirect(`/game/${String(formData.get("slug") ?? "")}?err=${encodeURIComponent(friendly)}`);
  }
}

export async function buySteamAction(formData: FormData) {
  const t = dict((await getPrefs()).lang);
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/game/${STEAM_SLUG}`);
  const login = String(formData.get("steamLogin") ?? "").trim();
  const amountRaw = String(formData.get("amount") ?? "").trim();
  const back = (err: string): never => redirect(`/game/${STEAM_SLUG}?err=${encodeURIComponent(err)}`);
  if (!login) return back(t.m_steam_login_required);
  const am = /^(\d+)(?:\.(\d{1,2}))?$/.exec(amountRaw);
  if (!am) return back(t.m_steam_amount_format);
  const amountCents = parseInt(am[1]) * 100 + parseInt((am[2] || "0").padEnd(2, "0"));
  try {
    const order = await buySteamTopup({ userId: user.id, login, amountCents, clientRef: formClientRef(formData) });
    redirect(`/account/orders?msg=${encodeURIComponent(t.m_order_placed.replace("{code}", order.code))}`);
  } catch (e) {
    unstable_rethrow(e);
    const msg = e instanceof Error ? e.message : "BUY_FAILED";
    const friendly =
      msg === "INSUFFICIENT_BALANCE" ? t.m_insufficient_balance :
      msg === "STEAM_LOGIN_REQUIRED" ? t.m_steam_login_required :
      msg === "STEAM_AMOUNT_INVALID" ? t.m_steam_amount_range :
      msg === "STEAM_UNAVAILABLE" ? t.m_steam_unavailable :
      t.m_buy_failed;
    back(friendly);
  }
}

export async function buyTelegramAction(formData: FormData) {
  const t = dict((await getPrefs()).lang);
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/game/${TG_SLUG}`);
  const back = (err: string): never => redirect(`/game/${TG_SLUG}?err=${encodeURIComponent(err)}`);
  const kind = String(formData.get("kind") ?? "") === "premium" ? "premium" : "stars";
  const itemKey = String(formData.get("itemKey") ?? "").trim().slice(0, 16);
  const quantity = parseInt(String(formData.get("quantity") ?? "1"), 10);
  const username = String(formData.get("username") ?? "").trim();
  if (!itemKey) return back(t.m_tg_choose_package);
  if (!username) return back(t.m_tg_username_required);
  const promoCode = String(formData.get("promo") ?? "").trim().slice(0, 64) || undefined;
  const usePointsRaw = parseInt(String(formData.get("usePoints") ?? "0"), 10);
  try {
    const order = await buyTelegram({ userId: user.id, kind, itemKey, quantity: Number.isInteger(quantity) ? quantity : 1, username, clientRef: formClientRef(formData), promoCode, usePoints: Number.isInteger(usePointsRaw) && usePointsRaw > 0 ? usePointsRaw : undefined });
    redirect(`/account/orders?msg=${encodeURIComponent(t.m_order_placed_telegram.replace("{code}", order.code))}`);
  } catch (e) {
    unstable_rethrow(e);
    const msg = e instanceof Error ? e.message : "BUY_FAILED";
    const friendly =
      msg === "PROMO_INVALID" ? t.m_promo_invalid_used :
      msg === "INSUFFICIENT_BALANCE" ? t.m_insufficient_balance :
      msg === "TG_USERNAME_INVALID" ? t.m_tg_username_invalid :
      msg === "TG_STARS_RANGE" ? t.m_tg_stars_range :
      msg === "TG_PACKAGE_UNAVAILABLE" ? t.m_tg_package_unavailable :
      msg === "TG_QTY_INVALID" ? t.m_qty_invalid :
      msg === "TG_UNAVAILABLE" ? t.m_tg_unavailable :
      t.m_buy_failed;
    back(friendly);
  }
}

export async function createDepositAction(formData: FormData) {
  const t = dict((await getPrefs()).lang);
  const user = await getCurrentUser();
  if (!user) redirect("/?auth=login&next=/account/deposit");
  const method = String(formData.get("method") ?? "");
  const fail = (m: string): never => redirect("/account/deposit?err=" + encodeURIComponent(m));
  const { getSepayConfig, getBntpayConfig, getPaymegateConfig, currentVndRate, usdToVnd, bntpayCreateOrder, BntpayError, paymegateCreateOrder, PaymegateError, depositTexts, fillTpl } = await import("@/lib/gateways");

  const rawVnd = String(formData.get("amountVnd") ?? "").replace(/\D/g, "");
  let cents = 0;
  let vndAmount: number | null = null;
  if (rawVnd) {
    const vnd = parseInt(rawVnd, 10) || 0;
    const { getSettings } = await import("@/lib/settings");
    const st = await getSettings();
    const minVnd = parseInt(st.deposit_min_vnd ?? "", 10) || 130000;
    const maxVnd = parseInt(st.deposit_max_vnd ?? "", 10) || 13000000;
    if (vnd < minVnd) fail(t.m_deposit_min_vnd.replace("{amount}", minVnd.toLocaleString("vi-VN")));
    if (vnd > maxVnd) fail(t.m_deposit_max_vnd.replace("{amount}", maxVnd.toLocaleString("vi-VN")));
    const rate = await currentVndRate();
    if (!rate) fail(t.m_no_vnd_rate);
    cents = Math.round((vnd / rate) * 100);
    if (cents < 100) fail(t.m_deposit_too_small);
    vndAmount = vnd;
  } else {
    cents = parseMoneyToCents(String(formData.get("amount") ?? "")) ?? 0;
    if (cents < 1000) fail(t.m_deposit_min_usd);
    if (cents > 500000) fail(t.m_deposit_max_usd);
  }

  if (method === "SEPAY") {
    const cfg = await getSepayConfig();
    if (!cfg.enabled) fail(t.m_sepay_not_ready);
    if (vndAmount == null) {
      const rate = await currentVndRate();
      if (!rate) fail(t.m_no_vnd_rate);
      vndAmount = usdToVnd(cents, rate);
    }
  } else if (method === "BNTPAY") {
    const cfg = await getBntpayConfig();
    if (!cfg.enabled) fail(t.m_bntpay_not_ready);
  } else if (method === "PAYMEGATE") {
    const cfg = await getPaymegateConfig();
    if (!cfg.enabled) fail(t.m_paymegate_not_ready);
  } else {
    fail(t.m_gateway_invalid);
  }

  const created = await prisma.depositRequest.create({
    data: { code: "TMP", userId: user.id, amountCents: cents, method, vndAmount },
  });
  const { getSettings, sanitizeCodePrefix } = await import("@/lib/settings");
  const code = newDepositCode(created.id, sanitizeCodePrefix((await getSettings()).deposit_code_prefix));
  await prisma.depositRequest.update({ where: { id: created.id }, data: { code } });
  await audit(user.id, "deposit.create", `${code} ${cents} ${method}`);

  if (method === "BNTPAY") {
    const cfg = await getBntpayConfig();
    const h = await headers();
    const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost"}`;
    try {
      const order = await bntpayCreateOrder(cfg, { externalOrderId: code, amountUsd: cents / 100, origin });
      await prisma.depositRequest.update({
        where: { id: created.id },
        data: { providerData: JSON.stringify({ externalOrderId: code, network: cfg.network, ...order }) },
      });
      if (order.checkoutUrl) redirect(`/checkout/${code}`);
    } catch (e) {
      unstable_rethrow(e); 
      const msg = e instanceof BntpayError ? e.message : t.m_bntpay_create_failed;
      await prisma.depositRequest.update({ where: { id: created.id }, data: { status: "REJECTED", decidedAt: new Date(), note: msg } });
      fail("BNT Pay: " + msg);
    }
  }

  if (method === "PAYMEGATE") {
    const cfg = await getPaymegateConfig();
    const dt = await depositTexts();
    const h = await headers();
    const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost"}`;
    const expiresAt = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    try {
      const order = await paymegateCreateOrder(cfg, {
        amountCents: cents,
        externalId: code,
        description: fillTpl(dt.descTemplate, { site: dt.siteName, code }),
        backUrl: `${origin}/account/deposit/${code}`,
        customerEmail: user.email,
        customerName: user.name || undefined,
        expiresAt,
      });
      await prisma.depositRequest.update({
        where: { id: created.id },
        data: { providerData: JSON.stringify({ orderUUID: order.orderUUID ?? "", checkoutUrl: order.checkoutUrl ?? "", status: order.status ?? "UNPAID", expiresAt }) },
      });
      if (order.checkoutUrl) redirect(`/checkout/${code}`);
    } catch (e) {
      unstable_rethrow(e);
      const msg = e instanceof PaymegateError ? e.message : t.m_paymegate_create_failed;
      await prisma.depositRequest.update({ where: { id: created.id }, data: { status: "REJECTED", decidedAt: new Date(), note: msg } });
      fail(t.m_paymegate_fail_prefix + msg);
    }
  }
  redirect(`/account/deposit/${code}`);
}

export async function toggleHelpfulAction(formData: FormData) {
  const backRaw = String(formData.get("back") ?? "");
  const dest = /^\/game\/[a-z0-9-]+$/i.test(backRaw) ? backRaw : "/";
  const user = await getCurrentUser();
  if (!user) redirect("/?auth=login&next=" + encodeURIComponent(dest));
  const reviewId = parseInt(String(formData.get("reviewId") ?? ""), 10) || 0;
  if (!reviewId) redirect(dest);
  const existing = await prisma.reviewVote.findUnique({ where: { reviewId_userId: { reviewId, userId: user.id } } });
  if (existing) {
    await prisma.$transaction([
      prisma.reviewVote.delete({ where: { id: existing.id } }),
      prisma.review.update({ where: { id: reviewId }, data: { helpfulCount: { decrement: 1 } } }),
    ]);
  } else {
    const review = await prisma.review.findUnique({ where: { id: reviewId }, select: { id: true } });
    if (review) {
      await prisma.$transaction([
        prisma.reviewVote.create({ data: { reviewId, userId: user.id } }),
        prisma.review.update({ where: { id: reviewId }, data: { helpfulCount: { increment: 1 } } }),
      ]);
    }
  }
  redirect(dest + "#reviews");
}

export async function reviewOrderAction(formData: FormData) {
  const t = dict((await getPrefs()).lang);
  const user = await getCurrentUser();
  if (!user) redirect("/?auth=login&next=/account/orders");
  const backRaw = String(formData.get("back") ?? "");
  const dest = /^\/game\/[a-z0-9-]+$/i.test(backRaw) ? backRaw : "/account/orders";
  const fail = (m: string): never => redirect(dest + "?err=" + encodeURIComponent(m));
  const orderId = parseInt(String(formData.get("orderId") ?? ""), 10) || 0;
  const stars = Math.min(5, Math.max(1, parseInt(String(formData.get("stars") ?? ""), 10) || 0));
  const comment = String(formData.get("comment") ?? "").trim().slice(0, 500) || null;
  if (!orderId || !stars) fail(t.m_review_stars_required);
  const found = await prisma.order.findFirst({ where: { id: orderId, userId: user.id } });
  if (!found) redirect(dest + "?err=" + encodeURIComponent(t.m_order_not_found));
  const order = found;
  if (order.status !== "DELIVERED") fail(t.m_review_not_delivered);
  const existing = await prisma.review.findUnique({ where: { orderId } });
  if (existing) fail(t.m_review_already);
  const { pointsConfig, awardReviewPoints } = await import("@/lib/points");
  const cfg = await pointsConfig();
  let awarded = 0;
  await prisma.$transaction(async (tx) => {
    awarded = await awardReviewPoints(tx, user.id, order.code, cfg);
    await tx.review.create({
      data: { userId: user.id, orderId, gameId: order.gameId, stars, comment, pointsAwarded: awarded },
    });
    const game = await tx.game.findUnique({ where: { id: order.gameId }, select: { ratingAvg: true, ratingCount: true } });
    if (game) {
      const newCount = game.ratingCount + 1;
      const newAvg = Math.round(((game.ratingAvg * game.ratingCount + stars) / newCount) * 10) / 10;
      await tx.game.update({ where: { id: order.gameId }, data: { ratingAvg: newAvg, ratingCount: newCount } });
    }
  });
  await audit(user.id, "review.create", `${order.code} ${stars}* +${awarded}đ`);
  redirect(dest + "?msg=" + encodeURIComponent(awarded > 0 ? t.m_review_thanks_points.replace("{points}", String(awarded)) : t.m_review_thanks));
}

export async function updateNameAction(formData: FormData) {
  const t = dict((await getPrefs()).lang);
  const user = await getCurrentUser();
  if (!user) redirect("/?auth=login&next=/account");
  const name = String(formData.get("name") ?? "").trim().slice(0, 60);
  if (name.length < 2) redirect("/account?err=" + encodeURIComponent(t.m_name_too_short));
  await prisma.user.update({ where: { id: user.id }, data: { name } });
  await audit(user.id, "profile.rename", name);
  redirect("/account");
}

export async function checkBntpayStatusAction(formData: FormData) {
  const t = dict((await getPrefs()).lang);
  const user = await getCurrentUser();
  if (!user) redirect("/?auth=login&next=/account/deposit");
  const code = String(formData.get("code") ?? "");
  const dep = await prisma.depositRequest.findFirst({ where: { code, userId: user.id, method: "BNTPAY" } });
  if (!dep) redirect("/account/deposit");
  const { pollBntpayDeposit } = await import("@/lib/gateways");
  const r = await pollBntpayDeposit(dep.id).catch(() => ({ ok: false, reason: "gateway_error" }));
  const fresh = await prisma.depositRequest.findUnique({ where: { id: dep.id } });
  if (fresh?.status === "APPROVED") redirect(`/account/deposit/${code}?msg=${encodeURIComponent(t.m_deposit_credited)}`);
  if (fresh?.status === "REJECTED") redirect(`/account/deposit/${code}?err=${encodeURIComponent(t.m_bntpay_expired_failed)}`);
  redirect(`/account/deposit/${code}?msg=${encodeURIComponent(t.m_deposit_pending_check.replace("{reason}", r.reason))}`);
}

export async function checkPaymegateStatusAction(formData: FormData) {
  const t = dict((await getPrefs()).lang);
  const user = await getCurrentUser();
  if (!user) redirect("/?auth=login&next=/account/deposit");
  const code = String(formData.get("code") ?? "");
  const dep = await prisma.depositRequest.findFirst({ where: { code, userId: user.id, method: "PAYMEGATE" } });
  if (!dep) redirect("/account/deposit");
  const { pollPaymegateDeposit } = await import("@/lib/gateways");
  const r = await pollPaymegateDeposit(dep.id).catch(() => ({ ok: false, reason: "gateway_error" }));
  const fresh = await prisma.depositRequest.findUnique({ where: { id: dep.id } });
  if (fresh?.status === "APPROVED") redirect(`/account/deposit/${code}?msg=${encodeURIComponent(t.m_deposit_credited)}`);
  if (fresh?.status === "REJECTED") redirect(`/account/deposit/${code}?err=${encodeURIComponent(t.m_paymegate_expired_failed)}`);
  redirect(`/account/deposit/${code}?msg=${encodeURIComponent(t.m_deposit_pending_check.replace("{reason}", r.reason))}`);
}

export async function markNotificationsReadAction() {
  const user = await getCurrentUser();
  if (!user) return;
  const { markAllRead } = await import("@/lib/notify");
  await markAllRead(user.id);
}

export async function setPrefsAction(formData: FormData) {
  const lang = String(formData.get("lang") ?? "");
  const cur = String(formData.get("cur") ?? "");
  const next = String(formData.get("next") ?? "/");
  const jar = await cookies();
  if (lang === "vi" || lang === "en") jar.set("tp_lang", lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  if (/^[A-Z]{3}$/.test(cur)) jar.set("tp_cur", cur, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  redirect(safeNextPath(next, "/"));
}


export async function createTicketAction(formData: FormData) {
  const t = dict((await getPrefs()).lang);
  const user = await getCurrentUser();
  if (!user) redirect("/?auth=login&next=/support");
  const fail = (m: string): never => redirect("/support?err=" + encodeURIComponent(m));
  const subject = String(formData.get("subject") ?? "").trim().slice(0, 120);
  const body = String(formData.get("body") ?? "").trim().slice(0, 4000);
  const orderCode = String(formData.get("orderCode") ?? "").trim().slice(0, 40);
  if (subject.length < 3) fail(t.m_ticket_subject_required);
  if (!body) fail(t.m_ticket_body_required);
  let validOrder: string | null = null;
  if (orderCode) {
    const o = await prisma.order.findFirst({ where: { code: { equals: orderCode, mode: "insensitive" }, userId: user.id }, select: { code: true } });
    if (!o) redirect("/support?err=" + encodeURIComponent(t.m_ticket_order_not_found));
    validOrder = o.code;
  }
  const { createTicket } = await import("@/lib/tickets");
  const ticket = await createTicket(user.id, subject, body, validOrder);
  await audit(user.id, "ticket.create", ticket.code);
  redirect(`/account/tickets/${ticket.code}?msg=` + encodeURIComponent(t.m_ticket_created));
}

export async function replyTicketAction(formData: FormData) {
  const t = dict((await getPrefs()).lang);
  const user = await getCurrentUser();
  if (!user) redirect("/?auth=login&next=/support");
  const code = String(formData.get("code") ?? "");
  const back = `/account/tickets/${code}`;
  const body = String(formData.get("body") ?? "").trim().slice(0, 4000);
  const ticket = await prisma.ticket.findFirst({ where: { code, userId: user.id } });
  if (!ticket) redirect("/support?err=" + encodeURIComponent(t.m_ticket_not_found));
  if (ticket.status === "CLOSED") redirect(back + "?err=" + encodeURIComponent(t.m_ticket_closed));
  if (!body) redirect(back + "?err=" + encodeURIComponent(t.m_ticket_reply_required));
  await prisma.ticketMessage.create({ data: { ticketId: ticket.id, authorId: user.id, fromStaff: false, body } });
  await prisma.ticket.update({ where: { id: ticket.id }, data: { status: "OPEN" } });
  redirect(back + "?msg=" + encodeURIComponent(t.m_ticket_reply_sent));
}

export async function closeTicketAction(formData: FormData) {
  const t = dict((await getPrefs()).lang);
  const user = await getCurrentUser();
  if (!user) redirect("/?auth=login");
  const code = String(formData.get("code") ?? "");
  const ticket = await prisma.ticket.findFirst({ where: { code, userId: user.id } });
  if (!ticket) redirect("/support?err=" + encodeURIComponent(t.m_ticket_not_found));
  await prisma.ticket.update({ where: { id: ticket.id }, data: { status: "CLOSED" } });
  await audit(user.id, "ticket.close", code);
  redirect(`/account/tickets/${code}?msg=` + encodeURIComponent(t.m_ticket_closed_done));
}

export async function saveGiftRecipientAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/?auth=login&next=/account/gifts");
  const id = parseInt(String(formData.get("id") ?? "0"), 10) || 0;
  const name = String(formData.get("name") ?? "").trim().slice(0, 60);
  const note = String(formData.get("note") ?? "").trim().slice(0, 200);
  if (name.length < 1) redirect("/account/gifts?err=" + encodeURIComponent("Vui lòng nhập tên người nhận."));
  if (id > 0) {
    const owned = await prisma.giftRecipient.findFirst({ where: { id, userId: user.id }, select: { id: true } });
    if (!owned) redirect("/account/gifts?err=" + encodeURIComponent("Không tìm thấy người nhận."));
    await prisma.giftRecipient.update({ where: { id }, data: { name, note } });
  } else {
    const count = await prisma.giftRecipient.count({ where: { userId: user.id } });
    if (count >= 100) redirect("/account/gifts?err=" + encodeURIComponent("Đã đạt giới hạn 100 người nhận."));
    await prisma.giftRecipient.create({ data: { userId: user.id, name, note } });
  }
  redirect("/account/gifts?msg=" + encodeURIComponent("Đã lưu người nhận."));
}

export async function deleteGiftRecipientAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/?auth=login&next=/account/gifts");
  const id = parseInt(String(formData.get("id") ?? "0"), 10) || 0;
  await prisma.giftRecipient.deleteMany({ where: { id, userId: user.id } });
  redirect("/account/gifts?msg=" + encodeURIComponent("Đã xoá người nhận."));
}

export async function saveGiftRecipientUidAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/?auth=login&next=/account/gifts");
  const recipientId = parseInt(String(formData.get("recipientId") ?? "0"), 10) || 0;
  const gameId = parseInt(String(formData.get("gameId") ?? "0"), 10) || 0;
  const uid = String(formData.get("uid") ?? "").trim().slice(0, 120);
  if (!uid) redirect("/account/gifts?err=" + encodeURIComponent("Vui lòng nhập UID."));
  const recipient = await prisma.giftRecipient.findFirst({ where: { id: recipientId, userId: user.id }, select: { id: true } });
  const game = await prisma.game.findFirst({ where: { id: gameId, active: true }, select: { id: true } });
  if (!recipient || !game) redirect("/account/gifts?err=" + encodeURIComponent("Người nhận hoặc game không hợp lệ."));
  await prisma.giftRecipientUid.upsert({
    where: { recipientId_gameId: { recipientId, gameId } },
    create: { recipientId, gameId, uid },
    update: { uid },
  });
  redirect("/account/gifts?msg=" + encodeURIComponent("Đã lưu UID."));
}

export async function deleteGiftRecipientUidAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/?auth=login&next=/account/gifts");
  const id = parseInt(String(formData.get("id") ?? "0"), 10) || 0;
  const row = await prisma.giftRecipientUid.findFirst({ where: { id, recipient: { userId: user.id } }, select: { id: true } });
  if (row) await prisma.giftRecipientUid.delete({ where: { id } });
  redirect("/account/gifts?msg=" + encodeURIComponent("Đã xoá UID."));
}

export async function createGiftAction(formData: FormData) {
  const user = await getCurrentUser();
  const backSlug = String(formData.get("slug") ?? "").trim();
  const backBase = /^[a-z0-9-]{1,80}$/.test(backSlug) ? `/game/${backSlug}` : "/account/gifts";
  if (!user) redirect("/?auth=login&next=/account/gifts");
  const { getSettings } = await import("@/lib/settings");
  const s = await getSettings();
  if (s.module_gifts === "0") redirect(backBase + "?err=" + encodeURIComponent("Tính năng tặng quà đang tạm tắt."));
  const kind = String(formData.get("kind") ?? "");
  if (kind !== "now" && kind !== "schedule") redirect(backBase + "?err=" + encodeURIComponent("Yêu cầu không hợp lệ."));
  const packageId = parseInt(String(formData.get("packageId") ?? "0"), 10) || 0;
  const pkg = await prisma.package.findFirst({ where: { id: packageId, active: true, game: { active: true } }, select: { id: true } });
  if (!pkg) redirect(backBase + "?err=" + encodeURIComponent("Gói quà không còn khả dụng."));
  const recipientId = parseInt(String(formData.get("recipientId") ?? "0"), 10) || 0;
  let recipientName = String(formData.get("recipientName") ?? "").trim().slice(0, 60);
  let linkedRecipientId: number | null = null;
  if (recipientId > 0) {
    const recipient = await prisma.giftRecipient.findFirst({ where: { id: recipientId, userId: user.id }, select: { id: true, name: true } });
    if (!recipient) redirect(backBase + "?err=" + encodeURIComponent("Không tìm thấy người nhận."));
    linkedRecipientId = recipient.id;
    recipientName = recipient.name;
  }
  if (!recipientName) redirect(backBase + "?err=" + encodeURIComponent("Vui lòng chọn hoặc nhập tên người nhận."));
  const fields: Record<string, string> = {};
  for (const [k, v] of formData.entries()) {
    if (typeof v !== "string" || !v.trim()) continue;
    if (k.startsWith("field_")) fields[k.slice(6)] = v.trim().slice(0, 200);
    else if (k.startsWith("f_")) fields[k.slice(2)] = v.trim().slice(0, 200);
  }
  const message = String(formData.get("message") ?? "").trim().slice(0, 300);
  let sendAt = new Date();
  if (kind === "schedule") {
    const raw = String(formData.get("sendAt") ?? "");
    const parsed = new Date(raw);
    if (!raw || Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
      redirect(backBase + "?err=" + encodeURIComponent("Thời gian gửi phải ở tương lai."));
    }
    if (parsed.getTime() > Date.now() + 365 * 24 * 3600 * 1000) {
      redirect(backBase + "?err=" + encodeURIComponent("Chỉ lên lịch tối đa 1 năm."));
    }
    sendAt = parsed;
  }
  const gift = await prisma.scheduledGift.create({
    data: { userId: user.id, packageId, recipientId: linkedRecipientId, recipientName, fieldsJson: JSON.stringify(fields), message, sendAt },
  });
  await audit(user.id, "gift.create", `#${gift.id} ${kind}`);
  if (kind === "now") {
    const { processGift } = await import("@/lib/gifts");
    const r = await processGift(gift.id).catch(() => "failed");
    if (r === "sent") redirect(backBase + "?msg=" + encodeURIComponent("Đã gửi quà thành công."));
    redirect(backBase + "?err=" + encodeURIComponent("Gửi quà chưa thành công, xem chi tiết trong lịch sử quà."));
  }
  redirect(backBase + "?msg=" + encodeURIComponent("Đã lên lịch gửi quà."));
}

export async function cancelGiftAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/?auth=login&next=/account/gifts");
  const id = parseInt(String(formData.get("id") ?? "0"), 10) || 0;
  const r = await prisma.scheduledGift.updateMany({ where: { id, userId: user.id, status: "PENDING" }, data: { status: "CANCELLED" } });
  if (r.count === 0) redirect("/account/gifts?err=" + encodeURIComponent("Quà này không còn huỷ được."));
  redirect("/account/gifts?msg=" + encodeURIComponent("Đã huỷ quà đã lên lịch."));
}

export async function createGiftLinkAction(formData: FormData) {
  const user = await getCurrentUser();
  const slug = String(formData.get("slug") ?? "").trim();
  const backBase = /^[a-z0-9-]{1,80}$/.test(slug) ? `/game/${slug}` : "/account/gifts";
  if (!user) redirect(`/?auth=login&next=${encodeURIComponent(backBase)}`);
  const s = await getSettings();
  if (s.module_gifts === "0") redirect(backBase + "?err=" + encodeURIComponent("Tính năng tặng quà đang tắt."));
  const packageId = Number(formData.get("packageId") || 0);
  const template = String(formData.get("template") ?? "generic");
  const recipientName = String(formData.get("recipientName") ?? "").trim().slice(0, 60);
  const message = String(formData.get("message") ?? "").trim().slice(0, 300);
  const recipientEmail = String(formData.get("recipientEmail") ?? "").trim().slice(0, 160);
  if (recipientEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
    redirect(backBase + "?err=" + encodeURIComponent("Email người nhận không hợp lệ."));
  }
  const sendAtRaw = String(formData.get("sendAt") ?? "").trim();
  let sendAt: Date | null = null;
  if (sendAtRaw) {
    const parsed = new Date(sendAtRaw);
    if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now() + 60000 || parsed.getTime() > Date.now() + 365 * 86400000) {
      redirect(backBase + "?err=" + encodeURIComponent("Thời gian hẹn gửi quà không hợp lệ."));
    }
    if (!recipientEmail) {
      redirect(backBase + "?err=" + encodeURIComponent("Hẹn giờ gửi quà cần email người nhận."));
    }
    sendAt = parsed;
  }
  let gift;
  try {
    const { createGiftLink } = await import("@/lib/gift-links");
    gift = await createGiftLink({
      userId: user.id,
      packageId,
      recipientName,
      message,
      template,
      clientRef: formClientRef(formData),
      recipientEmail,
      sendAt,
    });
  } catch (e) {
    unstable_rethrow(e);
    const msg = e instanceof Error ? e.message : "";
    const friendly =
      msg === "INSUFFICIENT_BALANCE"
        ? "Số dư ví không đủ để mua quà tặng."
        : msg === "PACKAGE_UNAVAILABLE"
          ? "Gói quà không còn khả dụng."
          : "Mua quà tặng thất bại, vui lòng thử lại.";
    redirect(backBase + "?err=" + encodeURIComponent(friendly));
  }
  await audit(user.id, "giftlink.create", `#${gift.id}`);
  redirect("/account/gifts?msg=" + encodeURIComponent("Đã tạo link quà tặng. Sao chép link bên dưới và gửi cho bạn của bạn."));
}

export async function cancelGiftLinkAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/?auth=login&next=/account/gifts");
  const id = Number(formData.get("id") || 0);
  const { cancelGiftLink } = await import("@/lib/gift-links");
  const done = await cancelGiftLink(user.id, id);
  if (!done) redirect("/account/gifts?err=" + encodeURIComponent("Quà này không còn huỷ được."));
  redirect("/account/gifts?msg=" + encodeURIComponent("Đã huỷ quà tặng và hoàn tiền về ví."));
}

export async function claimGiftAction(formData: FormData) {
  const token = String(formData.get("token") ?? "").trim();
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) redirect("/");
  const fields: Record<string, string> = {};
  for (const [k, v] of formData.entries()) {
    if (k.startsWith("field_") && typeof v === "string" && v.trim()) fields[k.slice(6)] = v.trim().slice(0, 200);
  }
  const { claimGiftLink } = await import("@/lib/gift-links");
  const r = await claimGiftLink(token, fields);
  if (r.ok) redirect(`/gift/${token}?done=1`);
  redirect(`/gift/${token}?err=${r.error}${r.label ? "&label=" + encodeURIComponent(r.label) : ""}`);
}

export async function giftThanksAction(formData: FormData) {
  const token = String(formData.get("token") ?? "").trim();
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) redirect("/");
  const thanks = String(formData.get("thanks") ?? "").trim().slice(0, 300);
  const { sendGiftThanks } = await import("@/lib/gift-links");
  await sendGiftThanks(token, thanks);
  redirect(`/gift/${token}?done=1&thanked=1`);
}
