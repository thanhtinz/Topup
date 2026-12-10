import crypto from "crypto";
import { ceilMoney } from "./money";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./db";
import { getSettings } from "./settings";
import { encryptSecret, decryptSecret } from "./crypto";
import { applyBalance } from "./wallet";


export const BNTPAY_DEFAULT_API_URL = "https://bntpays.com";
const ENC_PREFIX = "enc:";

export function sealSecret(plain: string): string {
  return plain ? ENC_PREFIX + encryptSecret(plain) : "";
}
export function openSecret(stored: string | undefined): string {
  if (!stored) return "";
  return stored.startsWith(ENC_PREFIX) ? decryptSecret(stored.slice(ENC_PREFIX.length)) : stored;
}


export type SepayConfig = {
  enabled: boolean;
  bankName: string;
  bankBin: string;
  accountNumber: string;
  accountName: string;
  secret: string;
};
export async function getSepayConfig(): Promise<SepayConfig> {
  const s = await getSettings();
  const secret = openSecret(s.sepay_secret);
  return {
    enabled: s.pay_sepay_enabled === "1" && !!s.sepay_account_number && !!secret,
    bankName: s.sepay_bank_name || "",
    bankBin: s.sepay_bank_bin || "",
    accountNumber: s.sepay_account_number || "",
    accountName: s.sepay_account_name || "",
    secret,
  };
}

export const BNTPAY_NETWORKS = ["TRON", "BSC", "ETHEREUM", "POLYGON", "SOLANA", "BASE"] as const;
const BNTPAY_API_NETWORK: Record<string, string> = {
  TRON: "TRC20", ETHEREUM: "ERC20", BSC: "BEP20", POLYGON: "POLYGON", SOLANA: "SOLANA", BASE: "BASE",
};
export function bntpayApiNetwork(internal: string): string {
  return BNTPAY_API_NETWORK[String(internal || "").toUpperCase()] || "TRC20";
}

export type BntpayConfig = {
  enabled: boolean;
  configured: boolean;
  apiKey: string;
  webhookSecret: string;
  apiUrl: string;
  network: string;
  expiresMinutes: number;
};
export async function getBntpayConfig(): Promise<BntpayConfig> {
  const s = await getSettings();
  const apiKey = openSecret(s.bntpay_api_key);
  const webhookSecret = openSecret(s.bntpay_webhook_secret);
  const exp = parseInt(s.bntpay_expires_minutes || "30") || 30;
  return {
    enabled: s.pay_bntpay_enabled === "1" && !!apiKey && !!webhookSecret,
    configured: !!apiKey && !!webhookSecret,
    apiKey,
    webhookSecret,
    apiUrl: (String(s.bntpay_api_url || "").trim() || BNTPAY_DEFAULT_API_URL).replace(/\/+$/, ""),
    network: (BNTPAY_NETWORKS as readonly string[]).includes(s.bntpay_network || "") ? s.bntpay_network : "TRON",
    expiresMinutes: Math.min(60, Math.max(15, exp)),
  };
}


export async function currentVndRate(): Promise<number> {
  const vnd = await prisma.currency.findUnique({ where: { code: "VND" } }).catch(() => null);
  if (vnd && vnd.ratePerUsd > 0) return vnd.ratePerUsd;
  const s = await getSettings();
  return Number(s.fx_usd_vnd) || 0;
}

export function usdToVnd(cents: number, rate: number): number {
  return ceilMoney((cents / 100) * rate);
}

export function extractDepositCode(content: string, prefixes: string[] = ["NT"]): string | null {
  const upper = String(content || "").toUpperCase();
  for (const p of prefixes) {
    if (!p) continue;
    const esc = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = upper.match(new RegExp(esc + "\\s?\\d{4,}"));
    if (m) return m[0].replace(/\s/g, "");
  }
  return null;
}

// Khớp mã lệnh theo tiền tố đang cấu hình; vẫn nhận tiền tố NT cũ để các lệnh
// tạo trước khi đổi tiền tố còn chờ thanh toán vẫn cộng ví được.
export async function extractDepositCodeConfigured(content: string): Promise<string | null> {
  const { getSettings, sanitizeCodePrefix } = await import("./settings");
  const s = await getSettings();
  const cur = sanitizeCodePrefix(s.deposit_code_prefix);
  return extractDepositCode(content, cur === "NT" ? ["NT"] : [cur, "NT"]);
}

export function sepayQrUrl(cfg: SepayConfig, vndAmount: number, content: string): string {
  const q = new URLSearchParams({ amount: String(vndAmount), addInfo: content, accountName: cfg.accountName });
  return `https://img.vietqr.io/image/${encodeURIComponent(cfg.bankBin)}-${encodeURIComponent(cfg.accountNumber)}-compact2.png?${q.toString()}`;
}

// Nội dung chuyển khoản SePay theo mẫu cấu hình (Admin → SePay), biến {code} {site}.
// Webhook khớp tiền bằng cách tìm mã NT... trong nội dung nên mẫu nào cũng được
// miễn có chứa {code}.
export async function sepayTransferContent(code: string): Promise<string> {
  const { getSettings } = await import("./settings");
  const s = await getSettings();
  const tpl = s.sepay_content_template?.trim() ? s.sepay_content_template : "{code}";
  return fillTpl(tpl, { code, site: s.site_name || "BNT Game" });
}


// Văn bản tự động của luồng nạp lấy từ Cấu hình (Admin → Cấu hình nạp tiền),
// KHÔNG hardcode trong code. Mẫu hỗ trợ biến {site} {code} {amount}.
export function fillTpl(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
}

export async function depositTexts() {
  const { getSettings } = await import("./settings");
  const s = await getSettings();
  const pick = (v: string | undefined, dflt: string) => (v && v.trim() ? v : dflt);
  return {
    siteName: s.site_name || "BNT Game",
    descTemplate: pick(s.deposit_desc_template, "{site} {code}"),
    noteSepay: pick(s.deposit_note_sepay, "Nạp chuyển khoản qua SePay"),
    noteBntpay: pick(s.deposit_note_bntpay, "Nạp USDT qua BNT Pay"),
    notePaymegate: pick(s.deposit_note_paymegate, "Nạp thẻ quốc tế qua PayMeGate"),
    noteManual: pick(s.deposit_note_manual, "Duyệt nạp {code}"),
    notifyTitle: pick(s.deposit_notify_title, "Nạp tiền thành công"),
    notifyBody: pick(s.deposit_notify_body, "+{amount} đã cộng vào ví của bạn (lệnh {code})."),
  };
}

export async function creditNoteFor(method: string, code: string): Promise<string> {
  const t = await depositTexts();
  const tpl = method === "SEPAY" ? t.noteSepay : method === "BNTPAY" ? t.noteBntpay : method === "PAYMEGATE" ? t.notePaymegate : t.noteManual;
  return fillTpl(tpl, { code, site: t.siteName });
}

export async function claimAndCredit(
  tx: Prisma.TransactionClient,
  depositId: number,
  creditCents: number,
  note: string,
): Promise<boolean> {
  const dep = await tx.depositRequest.findUnique({ where: { id: depositId } });
  if (!dep) return false;
  const claim = await tx.depositRequest.updateMany({
    where: { id: depositId, status: "PENDING" },
    data: { status: "APPROVED", decidedAt: new Date(), note },
  });
  if (claim.count !== 1) return false;
  await applyBalance(tx, dep.userId, creditCents, "DEPOSIT", dep.code, note);
  const { notifyUser } = await import("./notify");
  const { fmtUSD } = await import("./money");
  const texts = await depositTexts();
  const vars = { code: dep.code, amount: fmtUSD(creditCents), site: texts.siteName };
  await notifyUser(dep.userId, "DEPOSIT", fillTpl(texts.notifyTitle, vars), fillTpl(texts.notifyBody, vars), "/account/deposit", tx);
  return true;
}


export function bntpaySign(secret: string, timestamp: string | number, rawBody: string): string {
  return crypto.createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
}

export function bntpayVerifySignature(secret: string, timestamp: string, rawBody: string, signature: string): boolean {
  if (!secret || !timestamp || !signature) return false;
  const ts = parseInt(timestamp, 10);
  if (!ts || Math.abs(Date.now() - ts) > 5 * 60 * 1000) return false;
  const expected = bntpaySign(secret, timestamp, rawBody);
  const a = Buffer.from(expected);
  const b = Buffer.from(signature.toLowerCase());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export class BntpayError extends Error {
  httpStatus: number;
  constructor(message: string, httpStatus: number) { super(message); this.httpStatus = httpStatus; }
}

async function bntpayFetch<T = Record<string, unknown>>(cfg: BntpayConfig, path: string, body: Record<string, unknown>): Promise<T> {
  const rawBody = JSON.stringify(body);
  const ts = String(Date.now());
  const res = await fetch(`${cfg.apiUrl}${path}`, {
    method: "POST",
    headers: {
      "X-BntPay-Key": cfg.apiKey,
      "X-BntPay-Timestamp": ts,
      "X-BntPay-Signature": bntpaySign(cfg.webhookSecret, ts, rawBody),
      "Content-Type": "application/json",
    },
    body: rawBody,
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  }).catch((e: Error) => { throw new BntpayError(`BNT Pay lỗi mạng: ${e.message}`, 0); });
  const text = await res.text();
  let json: { code?: number; message?: string; data?: unknown } | null = null;
  try { json = JSON.parse(text); } catch { /* giữ null */ }
  if (!res.ok) throw new BntpayError(String(json?.message || `BNT Pay HTTP ${res.status}`), res.status);
  if (json && typeof json.code === "number" && json.code !== 200) {
    throw new BntpayError(String(json.message || `BNT Pay code ${json.code}`), json.code);
  }
  return ((json && typeof json === "object" && "data" in json) ? json.data : (json ?? {})) as T;
}

export type BntpayOrderCreated = {
  checkoutUrl?: string;
  paymentAddress?: string;
  cryptoAmount?: string;
  status?: string;
  expiresAt?: string;
};

export async function bntpayCreateOrder(
  cfg: BntpayConfig,
  input: { externalOrderId: string; amountUsd: number; origin: string },
): Promise<BntpayOrderCreated> {
  const data = await bntpayFetch<Record<string, unknown>>(cfg, "/api/v1/order/create", {
    amount: input.amountUsd,
    externalOrderId: input.externalOrderId,
    network: bntpayApiNetwork(cfg.network),
    currency: "USDT",
    notifyUrl: `${input.origin}/api/webhooks/bntpay`,
    returnUrl: `${input.origin}/account/deposit`,
    expiredMinutes: cfg.expiresMinutes,
    orderDesc: `BNT Top-Up ${input.externalOrderId}`,
  });
  const payment = (data?.payment ?? {}) as Record<string, unknown>;
  const time = (data?.time ?? {}) as Record<string, unknown>;
  return {
    checkoutUrl: typeof data?.checkoutUrl === "string" ? data.checkoutUrl : undefined,
    paymentAddress: typeof payment.address === "string" ? payment.address : undefined,
    cryptoAmount: payment.amount != null ? String(payment.amount) : undefined,
    status: typeof data?.status === "string" ? data.status : "PENDING",
    expiresAt: time.expireTimestamp ? new Date(Number(time.expireTimestamp)).toISOString() : undefined,
  };
}

export async function bntpayGetStatus(cfg: BntpayConfig, externalOrderId: string): Promise<Record<string, unknown>> {
  return bntpayFetch<Record<string, unknown>>(cfg, "/api/v1/order/status", { externalOrderId });
}

export async function bntpayPing(cfg: BntpayConfig): Promise<{ ok: boolean; detail: string }> {
  if (!cfg.apiKey || !cfg.webhookSecret) return { ok: false, detail: "Chưa điền Merchant API Key / Webhook Secret" };
  try {
    await bntpayGetStatus(cfg, "TOPUPPING000001");
    return { ok: true, detail: "Kết nối thành công (đơn dò tồn tại)" };
  } catch (e) {
    if (e instanceof BntpayError && e.httpStatus === 404) return { ok: true, detail: "Kết nối + chữ ký hợp lệ (đơn dò không tồn tại — đúng như kỳ vọng)" };
    if (e instanceof BntpayError) return { ok: false, detail: e.message };
    return { ok: false, detail: "Lỗi không xác định" };
  }
}


export function parseProviderData(raw: string | null | undefined): Record<string, unknown> {
  try { return raw ? (JSON.parse(raw) as Record<string, unknown>) : {}; } catch { return {}; }
}

// Link checkout của cổng + hạn thanh toán của một lệnh nạp, suy từ providerData.
// PAYMEGATE: hạn = expiresAt đã lưu khi tạo order (mặc định createdAt + 24h).
// BNTPAY: hạn = expiresAt BNT Pay trả về. SEPAY không có trang checkout.
export function depositCheckout(dep: { method: string; createdAt: Date; providerData: string | null }): { url: string | null; expiresAt: Date | null; expired: boolean } {
  const data = parseProviderData(dep.providerData);
  let url: string | null = null;
  let expiresAt: Date | null = null;
  if (dep.method === "PAYMEGATE") {
    url = typeof data.checkoutUrl === "string" && data.checkoutUrl ? data.checkoutUrl : null;
    const stored = typeof data.expiresAt === "string" ? new Date(data.expiresAt) : null;
    expiresAt = stored && !Number.isNaN(stored.getTime()) ? stored : new Date(dep.createdAt.getTime() + 24 * 3600 * 1000);
  } else if (dep.method === "BNTPAY") {
    url = typeof data.checkoutUrl === "string" && data.checkoutUrl ? data.checkoutUrl : null;
    const stored = typeof data.expiresAt === "string" ? new Date(data.expiresAt) : null;
    expiresAt = stored && !Number.isNaN(stored.getTime()) ? stored : null;
  }
  return { url, expiresAt, expired: expiresAt ? expiresAt.getTime() <= Date.now() : false };
}

type TxClient = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

export async function settleBntpayDepositTx(tx: TxClient, depositId: number, payload: Record<string, unknown>): Promise<{ ok: boolean; reason: string }> {
  const dep = await tx.depositRequest.findUnique({ where: { id: depositId } });
  if (!dep || dep.method !== "BNTPAY") return { ok: false, reason: "not_found" };
  const status = String(payload?.status || "").toUpperCase();
  if (status === "EXPIRED" || status === "FAILED") {
    await tx.depositRequest.updateMany({
      where: { id: dep.id, status: "PENDING" },
      data: { status: "REJECTED", decidedAt: new Date(), note: `BNT Pay: ${status === "EXPIRED" ? "hết hạn thanh toán" : "giao dịch thất bại"}` },
    });
    return { ok: true, reason: status.toLowerCase() };
  }
  if (status !== "CONFIRMED" && status !== "COMPLETED") return { ok: false, reason: "not_final" };
  if (dep.status === "APPROVED") return { ok: true, reason: "already" };
  if (dep.status !== "PENDING") return { ok: false, reason: "not_pending" };
  const actualUsd = [payload?.paidAmount, payload?.merchantNetAmount]
    .map((x) => (x === undefined || x === null || x === "" ? NaN : Number(x)))
    .find((x) => Number.isFinite(x) && x > 0);
  // Payload chốt hạ mà không có số tiền thực trả nào dùng được: KHÔNG cộng
  // theo số tiền yêu cầu (chưa được chứng thực) — để webhook thử lại/poll
  // đối soát, admin vẫn duyệt tay được (audit P3-4).
  if (actualUsd === undefined) return { ok: false, reason: "amount_missing" };
  const creditedCents = Math.round(actualUsd * 100);
  if (creditedCents <= 0) return { ok: false, reason: "bad_amount" };
  const credited = await claimAndCredit(tx, dep.id, creditedCents, await creditNoteFor("BNTPAY", dep.code));
  return { ok: credited, reason: credited ? "credited" : "raced" };
}

export async function settleBntpayDeposit(depositId: number, payload: Record<string, unknown>): Promise<{ ok: boolean; reason: string }> {
  return prisma.$transaction((tx) => settleBntpayDepositTx(tx, depositId, payload));
}

export async function pollBntpayDeposit(depositId: number): Promise<{ ok: boolean; reason: string }> {
  const dep = await prisma.depositRequest.findUnique({ where: { id: depositId } });
  if (!dep || dep.status !== "PENDING" || dep.method !== "BNTPAY") return { ok: false, reason: "not_pending" };
  const cfg = await getBntpayConfig();
  if (!cfg.configured) return { ok: false, reason: "not_configured" };
  const payload = await bntpayGetStatus(cfg, dep.code);
  return settleBntpayDeposit(depositId, payload);
}

// ===== PayMeGate — thẻ quốc tế + crypto qua hosted checkout =====
// Hợp đồng API: docs/PAYMEGATE-API-EXTRACT.md (đọc từ tài liệu chính thức
// paymegate.com/developers/api + OpenAPI tại api.paymegate.com).
// Phí nền tảng + phí provider trừ phía merchant; order chỉ sang PAID sau
// khi settlement được PayMeGate xác minh nên cộng ví đúng số tiền lệnh.

export function paymegateApiUrl(): string {
  return (process.env.PAYMEGATE_API_URL || "https://api.paymegate.com").replace(/\/+$/, "");
}

export type PaymegateConfig = {
  enabled: boolean;
  configured: boolean;
  apiKey: string;
  webhookSecret: string;
};
export async function getPaymegateConfig(): Promise<PaymegateConfig> {
  const s = await getSettings();
  const apiKey = openSecret(s.paymegate_api_key);
  const webhookSecret = openSecret(s.paymegate_webhook_secret);
  return {
    enabled: s.pay_paymegate_enabled === "1" && !!apiKey && !!webhookSecret,
    configured: !!apiKey && !!webhookSecret,
    apiKey,
    webhookSecret,
  };
}

export class PaymegateError extends Error {
  httpStatus: number;
  code: string;
  constructor(message: string, httpStatus: number, code = "") { super(message); this.httpStatus = httpStatus; this.code = code; }
}

async function paymegateFetch<T = Record<string, unknown>>(cfg: PaymegateConfig, path: string, init?: { method?: string; body?: Record<string, unknown> }): Promise<T> {
  const res = await fetch(`${paymegateApiUrl()}${path}`, {
    method: init?.method ?? "GET",
    headers: {
      "X-API-Key": cfg.apiKey,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
    },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  }).catch((e: Error) => { throw new PaymegateError(`PayMeGate lỗi mạng: ${e.message}`, 0); });
  const text = await res.text();
  let json: { success?: boolean; data?: unknown; error?: { code?: string; message?: string } } | null = null;
  try { json = JSON.parse(text); } catch { /* giữ null */ }
  if (!res.ok || !json || json.success === false) {
    const code = String(json?.error?.code || "");
    const msg = String(json?.error?.message || `PayMeGate HTTP ${res.status}`);
    throw new PaymegateError(code ? `${msg} (${code})` : msg, res.status, code);
  }
  return (json.data ?? {}) as T;
}

export type PaymegateOrder = Record<string, unknown> & {
  orderUUID?: string; checkoutUrl?: string; status?: string;
  externalId?: string | null; amount?: string; currency?: string; expiresAt?: string;
};

export async function paymegateCreateOrder(
  cfg: PaymegateConfig,
  input: { amountCents: number; externalId: string; description: string; backUrl: string; customerEmail: string; customerName?: string; expiresAt?: string },
): Promise<PaymegateOrder> {
  const data = await paymegateFetch<{ order: PaymegateOrder }>(cfg, "/v1/orders", {
    method: "POST",
    body: {
      amount: (input.amountCents / 100).toFixed(2),
      currency: "USD",
      paymentMethodsKeys: ["*"],
      externalId: input.externalId,
      description: input.description.slice(0, 512),
      backUrl: input.backUrl,
      customer: { email: input.customerEmail, ...(input.customerName ? { fullName: input.customerName } : {}) },
      metadata: { depositCode: input.externalId },
      ...(input.expiresAt ? { expiresAt: input.expiresAt } : {}),
    },
  });
  return data.order;
}

export async function paymegateGetOrder(cfg: PaymegateConfig, orderUUID: string): Promise<PaymegateOrder> {
  const data = await paymegateFetch<{ order: PaymegateOrder }>(cfg, `/v1/orders/${encodeURIComponent(orderUUID)}`);
  return data.order;
}

export async function paymegateFindByExternalId(cfg: PaymegateConfig, externalId: string): Promise<PaymegateOrder | null> {
  const data = await paymegateFetch<unknown>(cfg, `/v1/orders/by-external-id/${encodeURIComponent(externalId)}`);
  const d = data as { orders?: unknown; items?: unknown } | unknown[];
  const list = Array.isArray(d) ? d : Array.isArray(d?.orders) ? (d.orders as unknown[]) : Array.isArray(d?.items) ? (d.items as unknown[]) : [];
  return (list[0] as PaymegateOrder) ?? null;
}

export async function paymegatePing(cfg: PaymegateConfig): Promise<{ ok: boolean; detail: string }> {
  if (!cfg.apiKey) return { ok: false, detail: "Chưa điền API Key" };
  try {
    const data = await paymegateFetch<unknown>(cfg, "/v1/payment-methods");
    const d = data as { methods?: unknown } | unknown[];
    const n = Array.isArray(d) ? d.length : Array.isArray(d?.methods) ? (d.methods as unknown[]).length : 0;
    return { ok: true, detail: `Kết nối + API Key hợp lệ (${n} phương thức đang mở)` };
  } catch (e) {
    if (e instanceof PaymegateError) return { ok: false, detail: e.message };
    return { ok: false, detail: "Lỗi không xác định" };
  }
}

// Đăng ký/đổi URL webhook qua API (cần key có scope webhooks:write).
// signingSecret CHỈ trả về ở lần cấu hình đầu tiên — nơi gọi phải niêm phong
// lưu ngay; các lần sau PayMeGate giữ nguyên secret cũ.
export async function paymegateRegisterWebhook(cfg: PaymegateConfig, url: string): Promise<{ ok: boolean; detail: string; signingSecret?: string }> {
  if (!cfg.apiKey) return { ok: false, detail: "Chưa điền API Key" };
  try {
    const data = await paymegateFetch<{ webhook?: { url?: string }; signingSecret?: string }>(cfg, "/v1/webhook", { method: "PUT", body: { url } });
    const secret = typeof data?.signingSecret === "string" && data.signingSecret ? data.signingSecret : undefined;
    return { ok: true, detail: secret ? "Đã đăng ký webhook và nhận khoá ký mới" : "Đã đăng ký webhook (khoá ký giữ nguyên như cũ)", signingSecret: secret };
  } catch (e) {
    if (e instanceof PaymegateError) return { ok: false, detail: e.message };
    return { ok: false, detail: "Lỗi không xác định" };
  }
}

// Chữ ký webhook PayMeGate: HMAC-SHA256(secret, "<timestamp>.<raw body>")
// mã hoá Base64url KHÔNG đệm; header X-Paymegate-Signature. Chối timestamp
// lệch quá 5 phút (chống phát lại).
export function paymegateVerifySignature(webhookSecret: string, timestamp: string, rawBody: string, signatureHeader: string): boolean {
  if (!webhookSecret || !timestamp || !signatureHeader) return false;
  const ts = parseInt(timestamp, 10);
  if (!ts || Math.abs(Date.now() / 1000 - ts) > 5 * 60) return false;
  const expected = crypto.createHmac("sha256", webhookSecret).update(`${timestamp}.${rawBody}`).digest("base64url");
  const expectedBuf = Buffer.from(expected);
  for (const part of signatureHeader.split(/[\s,]+/)) {
    const sig = part.startsWith("v1=") ? part.slice(3) : part;
    if (!sig) continue;
    const b = Buffer.from(sig);
    if (b.length === expectedBuf.length && crypto.timingSafeEqual(b, expectedBuf)) return true;
  }
  return false;
}

// Chuỗi thập phân của PayMeGate ("49.00", "49.5") -> cent, không qua float.
// USD chỉ có 2 số lẻ: chữ số lẻ thứ ba khác 0 thì không quy ra cent được.
export function paymegateDecimalToCents(v: unknown): number | null {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const m = /^(\d+)(?:\.(\d{1,3}))?$/.exec(String(v).trim());
  if (!m) return null;
  const frac = (m[2] ?? "").padEnd(3, "0");
  if (frac[2] !== "0") return null;
  return parseInt(m[1], 10) * 100 + parseInt(frac.slice(0, 2), 10);
}

export async function settlePaymegateDepositTx(tx: TxClient, depositId: number, order: PaymegateOrder, receivedCents?: number | null): Promise<{ ok: boolean; reason: string }> {
  const dep = await tx.depositRequest.findUnique({ where: { id: depositId } });
  if (!dep || dep.method !== "PAYMEGATE") return { ok: false, reason: "not_found" };
  // Order phải đúng là order đã tạo cho lệnh này: externalId là mã lệnh,
  // orderUUID phải khớp bản đã lưu khi tạo (phòng order lạ/trùng nhãn).
  if (String(order?.externalId ?? "") !== dep.code) return { ok: false, reason: "external_mismatch" };
  const stored = parseProviderData(dep.providerData);
  if (typeof stored.orderUUID === "string" && stored.orderUUID && String(order?.orderUUID ?? "") !== stored.orderUUID) {
    return { ok: false, reason: "order_mismatch" };
  }
  if (String(order?.currency ?? "USD") !== "USD") return { ok: false, reason: "currency_mismatch" };
  const status = String(order?.status ?? "");
  if (status === "FAILED" || status === "EXPIRED" || status === "CANCELLED") {
    await tx.depositRequest.updateMany({
      where: { id: dep.id, status: "PENDING" },
      data: { status: "REJECTED", decidedAt: new Date(), note: `PayMeGate: ${status === "EXPIRED" ? "hết hạn thanh toán" : status === "CANCELLED" ? "đã huỷ" : "giao dịch thất bại"}` },
    });
    return { ok: true, reason: status.toLowerCase() };
  }
  if (status !== "PAID") return { ok: false, reason: "not_final" };
  if (dep.status === "APPROVED") return { ok: true, reason: "already" };
  if (dep.status !== "PENDING") return { ok: false, reason: "not_pending" };
  const amountCents = paymegateDecimalToCents(order?.amount);
  if (amountCents === null || amountCents !== dep.amountCents) return { ok: false, reason: "amount_mismatch" };
  // Webhook báo số thực nhận thấp hơn số phải trả (crypto trả thiếu): không
  // tự cộng, để admin đối soát tay. Order PAID từ API đọc lại không có
  // receivedAmount nên đường poll không truyền giá trị này.
  if (receivedCents != null && receivedCents < amountCents) return { ok: false, reason: "underpaid" };
  const credited = await claimAndCredit(tx, dep.id, dep.amountCents, await creditNoteFor("PAYMEGATE", dep.code));
  return { ok: credited, reason: credited ? "credited" : "raced" };
}

export async function settlePaymegateDeposit(depositId: number, order: PaymegateOrder, receivedCents?: number | null): Promise<{ ok: boolean; reason: string }> {
  return prisma.$transaction((tx) => settlePaymegateDepositTx(tx, depositId, order, receivedCents));
}

export async function pollPaymegateDeposit(depositId: number): Promise<{ ok: boolean; reason: string }> {
  const dep = await prisma.depositRequest.findUnique({ where: { id: depositId } });
  if (!dep || dep.status !== "PENDING" || dep.method !== "PAYMEGATE") return { ok: false, reason: "not_pending" };
  const cfg = await getPaymegateConfig();
  if (!cfg.configured) return { ok: false, reason: "not_configured" };
  const stored = parseProviderData(dep.providerData);
  const order = typeof stored.orderUUID === "string" && stored.orderUUID
    ? await paymegateGetOrder(cfg, stored.orderUUID)
    : await paymegateFindByExternalId(cfg, dep.code);
  if (!order) return { ok: false, reason: "not_found" };
  return settlePaymegateDeposit(depositId, order);
}
