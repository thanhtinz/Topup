import { decryptSecret } from "./crypto";
import { prisma } from "./db";
import { ceilMoney, priceWithMarkup } from "./money";
import { translateErisName } from "./eris-names";
import { canonicalGameName, platformOfGameName } from "./game-alias";


export type CatalogPkg = {
  externalId: string;
  name: string;
  region: string;
  method: string;
  costCents: number;
  imageUrl?: string;
  gameImageUrl?: string;
  fields: Array<{ key: string; label: string; required: boolean; placeholder?: string; options?: Array<{ value: string; label: string }> }>;
  gameName: string;
  gameExternalId: string;
  gameSlug?: string;
};

export type ProviderCodeSync = "FZR" | "ERIS" | "ARCADEZY" | "RECHARGEGAME";

async function providerConfig(code: ProviderCodeSync) {
  const p = await prisma.provider.findUnique({ where: { code } });
  if (!p || !p.enabled) return null;
  const apiKey = decryptSecret(p.apiKeyEnc);
  if (!apiKey) return null;
  return { ...p, apiKey };
}

const REGION_WORDS: Record<string, string> = {
  asia: "Asia", europe: "Europe", americas: "Americas", america: "America",
  sea: "SEA", mena: "MENA", latam: "LATAM", cis: "CIS", global: "Global",
};
function popRegionSuffix(name: string): { base: string; region: string } | null {
  const m = name.match(/^(.*?)\s*\(([^()]*)\)\s*$/);
  if (!m) return null;
  const label = m[2].trim();
  const word = REGION_WORDS[label.toLowerCase()];
  if (word) return { base: m[1].trim(), region: word };
  if (/^[A-Z]{2,3}(\/[A-Z]{2,3})*$/.test(label)) return { base: m[1].trim(), region: label };
  if (/^[A-Z][a-z]{3,}$/.test(label)) return { base: m[1].trim(), region: label };
  return null;
}

export function parseGameName(raw: string): { base: string; region: string; method: string } {
  let name = raw.replace(/\s*\(Ưu Đãi\)\s*/gi, " ").replace(/\s+/g, " ").trim();
  let method = "";
  const pre = name.match(/^Nạp\s+(Login|UID)\s+/i);
  if (pre) {
    method = pre[1].toLowerCase() === "login" ? "Login" : "UID";
    name = name.slice(pre[0].length).trim();
  }
  let region = "";
  for (let i = 0; i < 3; i++) {
    let m: RegExpMatchArray | null;
    if (!method && (m = name.match(/\s*\((?:Auto\s+)?Via\s+Login\)\s*$/i))) {
      method = "Login"; name = name.slice(0, m.index ?? undefined).trim(); continue;
    }
    if (!method && (m = name.match(/\s*\((Login|UID)\)\s*$/i))) {
      method = m[1].toLowerCase() === "login" ? "Login" : "UID"; name = name.slice(0, m.index ?? undefined).trim(); continue;
    }
    if (!method && (m = name.match(/\s+(Login|UID)\s*$/i)) && (m.index ?? 0) >= 3) {
      method = m[1].toLowerCase() === "login" ? "Login" : "UID"; name = name.slice(0, m.index ?? undefined).trim(); continue;
    }
    if (!region) {
      const r = popRegionSuffix(name);
      if (r) { region = r.region; name = r.base; continue; }
    }
    break;
  }
  return { base: name, region: region || "Global", method };
}

export function inferMethod(fields: Array<{ key: string }>): string {
  return fields.some((f) => f.key === "password") ? "Login" : "UID";
}

class ErisApiError extends Error {
  definitive: boolean;
  syncCode: string;
  constructor(message: string, definitive: boolean, syncCode: string) {
    super(message);
    this.definitive = definitive;
    this.syncCode = syncCode;
  }
}

const ERIS_DEFINITIVE = [400, 401, 402, 403, 404, 422];

async function erisFetch<T = { data?: unknown }>(cfg: { baseUrl: string | null; apiKey: string }, path: string, init?: RequestInit): Promise<T> {
  const base = (cfg.baseUrl || "https://naperis.com").replace(/\/+$/, "");
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      ...init,
      headers: {
        "x-api-key": cfg.apiKey,
        "User-Agent": "BNTTopUp/1.0",
        "Content-Type": "application/json",
        ...(init?.headers || {}),
      },
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw new ErisApiError("Không kết nối được nhà cung cấp", false, "PROVIDER_UNREACHABLE");
  }
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try { json = JSON.parse(text) as Record<string, unknown>; } catch { /* giữ null */ }
  if (!res.ok) {
    const msg = String(json?.message ?? `HTTP ${res.status}`).slice(0, 300);
    throw new ErisApiError(msg, ERIS_DEFINITIVE.includes(res.status), `ERIS_HTTP_${res.status}`);
  }
  if (!json) throw new ErisApiError("Nhà cung cấp trả dữ liệu không hợp lệ", false, "PROVIDER_UNREACHABLE");
  const bodyCode = typeof json.code === "number" ? json.code : 200;
  if (bodyCode !== 200) {
    const msg = String(json.message ?? `Lỗi ${bodyCode}`).slice(0, 300);
    throw new ErisApiError(msg, ERIS_DEFINITIVE.includes(bodyCode), `ERIS_CODE_${bodyCode}`);
  }
  return json as T;
}

export class ArcadezyApiError extends Error {
  definitive: boolean;
  syncCode: string;
  constructor(message: string, definitive: boolean, syncCode: string) {
    super(message);
    this.definitive = definitive;
    this.syncCode = syncCode;
  }
}

// Theo tài liệu Arcadezy (arcadezy.com/api-guide): 401/402/403/404/409/422 là lỗi dứt điểm
// (sai khoá, hết số dư, hết hàng, sai trường) — không thử lại mù; 429/503/mất mạng thì tạm thời.
const ARCADEZY_DEFINITIVE_HTTP = [400, 401, 402, 403, 404, 409, 422];

async function arcadezyFetch<T = Record<string, unknown>>(cfg: { baseUrl: string | null; apiKey: string }, path: string, init?: RequestInit): Promise<T> {
  const base = (cfg.baseUrl || "https://arcadezy.com").replace(/\/+$/, "");
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      ...init,
      headers: {
        "X-API-Key": cfg.apiKey,
        "User-Agent": "BNTTopUp/1.0",
        "Content-Type": "application/json",
        ...(init?.headers || {}),
      },
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw new ArcadezyApiError("Không kết nối được nhà cung cấp", false, "PROVIDER_UNREACHABLE");
  }
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try { json = JSON.parse(text) as Record<string, unknown>; } catch { /* giữ null */ }
  if (!res.ok || !json || json.ok === false) {
    const apiCode = typeof json?.code === "string" ? (json.code as string) : "";
    const msg = String(json?.error ?? json?.message ?? `HTTP ${res.status}`).slice(0, 300);
    throw new ArcadezyApiError(msg, ARCADEZY_DEFINITIVE_HTTP.includes(res.status), apiCode ? `ARCADEZY_${apiCode}` : `ARCADEZY_HTTP_${res.status}`);
  }
  return json as T;
}

export class RgApiError extends Error {
  definitive: boolean;
  syncCode: string;
  constructor(message: string, definitive: boolean, syncCode: string) {
    super(message);
    this.definitive = definitive;
    this.syncCode = syncCode;
  }
}

// Theo tài liệu RechargeGame (api.rechargegame.games/docs): lỗi trả dạng { error: { code, message } }.
// 400/401/402/403/404/409/422 là lỗi dứt điểm (sai khoá, chưa phải reseller, thiếu số dư, hết hàng,
// không có giá cho sản phẩm) — không thử lại mù; 429/5xx/mất mạng thì tạm thời.
const RG_DEFINITIVE_HTTP = [400, 401, 402, 403, 404, 409, 422];

async function rgFetch<T = Record<string, unknown>>(cfg: { baseUrl: string | null; apiKey: string }, path: string, init?: RequestInit): Promise<T> {
  const base = (cfg.baseUrl || "https://api.rechargegame.games").replace(/\/+$/, "");
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      ...init,
      headers: {
        "X-API-Key": cfg.apiKey,
        "User-Agent": "BNTTopUp/1.0",
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(init?.headers || {}),
      },
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw new RgApiError("Không kết nối được nhà cung cấp", false, "PROVIDER_UNREACHABLE");
  }
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try { json = JSON.parse(text) as Record<string, unknown>; } catch { /* giữ null — Cloudflare có thể trả HTML */ }
  const errObj = (json?.error ?? null) as { code?: string; message?: string } | null;
  if (!res.ok || errObj) {
    const apiCode = typeof errObj?.code === "string" ? errObj.code : "";
    const msg = String(errObj?.message ?? `HTTP ${res.status}`).slice(0, 300);
    throw new RgApiError(msg, RG_DEFINITIVE_HTTP.includes(res.status), apiCode ? `RG_${apiCode.toUpperCase()}` : `RG_HTTP_${res.status}`);
  }
  if (!json) throw new RgApiError("Nhà cung cấp trả dữ liệu không hợp lệ", false, "PROVIDER_UNREACHABLE");
  return json as T;
}

const RG_REGION_LABELS: Record<string, string> = {
  global: "Global", eu: "Europe", europe: "Europe", usa: "USA", us: "USA", uk: "UK",
  vn: "VN", vietnam: "VN", mena: "MENA", latam: "LATAM", sea: "SEA", cis: "CIS",
  asia: "Asia", brazil: "Brazil", india: "India", indonesia: "Indonesia", thailand: "Thailand",
  philippines: "Philippines", malaysia: "Malaysia", singapore: "Singapore", japan: "Japan",
  korea: "Korea", taiwan: "Taiwan", turkey: "Turkey", russia: "Russia",
};
function rgRegionLabel(slug: string): string {
  const key = slug.trim().toLowerCase();
  return RG_REGION_LABELS[key] ?? key.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function pickArray(j: unknown, keys: string[]): Array<Record<string, unknown>> {
  if (Array.isArray(j)) return j as Array<Record<string, unknown>>;
  const o = (j ?? {}) as Record<string, unknown>;
  for (const k of keys) if (Array.isArray(o[k])) return o[k] as Array<Record<string, unknown>>;
  return [];
}

type RawField = { key: string; label: string; required: boolean; placeholder?: string; options?: Array<{ value: string; label: string }> };

function normalizeArcadezyFields(raw: unknown): RawField[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((f): RawField | null => {
      if (typeof f === "string") return { key: f, label: f, required: true };
      const o = (f ?? {}) as Record<string, unknown>;
      const key = String(o.key ?? o.name ?? o.id ?? "");
      if (!key) return null;
      const options = Array.isArray(o.options)
        ? (o.options as Array<Record<string, unknown> | string>)
            .map((op) => (typeof op === "string" ? { value: op, label: op } : { value: String(op.value ?? op.label ?? ""), label: String(op.label ?? op.value ?? "") }))
            .filter((op) => op.value)
        : undefined;
      return {
        key,
        label: String(o.label ?? o.title ?? key),
        required: o.required !== false,
        placeholder: typeof o.placeholder === "string" ? o.placeholder : undefined,
        options: options?.length ? options : undefined,
      };
    })
    .filter((f): f is RawField => f !== null);
}

export async function getProviderBalance(code: ProviderCodeSync): Promise<string> {
  const cfg = await providerConfig(code);
  if (!cfg) return "Chưa cấu hình hoặc đang tắt";
  try {
    if (code === "ARCADEZY") {
      const j = await arcadezyFetch<{ balance_usd?: string | number }>(cfg, "/api/v1/balance");
      const bal = Number(j?.balance_usd ?? NaN);
      return Number.isFinite(bal) ? `${bal.toLocaleString("vi-VN")} USD` : "Không đọc được số dư";
    }
    if (code === "RECHARGEGAME") {
      const j = await rgFetch<{ balance_usdt?: string | number }>(cfg, "/v1/balance");
      const bal = Number(j?.balance_usdt ?? NaN);
      return Number.isFinite(bal) ? `${bal.toLocaleString("vi-VN")} USDT` : "Không đọc được số dư";
    }
    if (code === "ERIS") {
      const j = await erisFetch<{ data?: { balance?: number } }>(cfg, "/api/public/balance");
      const bal = Number(j?.data?.balance ?? NaN);
      return Number.isFinite(bal) ? `${bal.toLocaleString("vi-VN")} VNĐ` : "Không đọc được số dư";
    }
    const res = await fetch(`${cfg.baseUrl || "https://api.fzr.cards"}/api/v2/balance`, {
      headers: { "X-API-Key": cfg.apiKey },
    });
    if (!res.ok) return `Lỗi ${res.status}`;
    const j = await res.json();
    return j?.balance !== undefined ? `${j.balance} ${j.currency ?? "USD"}` : JSON.stringify(j).slice(0, 200);
  } catch (e) {
    if (e instanceof ErisApiError || e instanceof ArcadezyApiError || e instanceof RgApiError) return `Lỗi: ${e.message}`;
    return "Không kết nối được nhà cung cấp";
  }
}

export type SyncProgress = { phase: string; done: number; total: number };
/**
 * Các sản phẩm KHÔNG đồng bộ từ bất kỳ nguồn nào (chỉ đạo của Tín 2026-11-25):
 * - Telegram (Stars/Premium): đã có khu Telegram riêng đấu giá qua FZR — đồng bộ thêm chỉ tạo sản phẩm trùng.
 * - Các app live stream / chat voice xã hội: không bán trên web này.
 * Khớp theo TỪ nguyên vẹn trong tên (token) để tránh bắn nhầm, ví dụ "Aniimo" không chứa token "imo".
 */
const SYNC_SKIP_TOKENS = new Set([
  "telegram",
  "bigo", "poppo", "chamet", "dazz", "firefly", "mico", "migo", "nimo", "likee", "imo",
  "hago", "livu", "sugo", "soulchill", "starmaker", "wesing", "yoho", "yalla", "lita",
  "jaco", "sawa", "toptop", "tango", "stripchat", "kumu", "tiktok",
]);

export function isSyncSkippedGame(name: string): boolean {
  const tokens = name.toLowerCase().replace(/[^a-z0-9]+/g, " ").split(/\s+/).filter(Boolean);
  if (tokens.some((t) => SYNC_SKIP_TOKENS.has(t))) return true;
  if (tokens.includes("tik") && tokens.includes("tok")) return true;
  return false;
}

// Tên lõi của game sau khi bỏ các từ biến thể ở cuối (Top Up / Recharge / Login / UID / Global)
// để game biến thể mượn bìa của game gốc cùng tên, ví dụ "Zenless Zone Zero Top Up" -> "zenlesszonezero".
export function coreGameName(name: string): string {
  const tokens = name.toLowerCase().replace(/[^a-z0-9]+/g, " ").split(/\s+/).filter(Boolean);
  const drop = new Set(["top", "up", "recharge", "login", "uid", "global"]);
  while (tokens.length > 1 && drop.has(tokens[tokens.length - 1])) tokens.pop();
  return tokens.join("");
}

// Khoá nối tiếp TOÀN CỤC cho mọi lượt đồng bộ trong tiến trình: hai sync
// khác nguồn chạy đồng thời từng tạo game/gói trùng vì bước tìm-rồi-tạo
// không nguyên tử (audit P3-13). Sync là tác vụ nền ít khi chạy, nối tiếp
// hoá không ảnh hưởng trải nghiệm; lớp bắt P2002 ở bước tạo game vẫn giữ
// làm phòng thủ tầng hai.
let syncChain: Promise<unknown> = Promise.resolve();
export function syncProvider(code: ProviderCodeSync, fxRate: number, onProgress?: (p: SyncProgress) => void): Promise<{ games: number; packages: number } | { error: string }> {
  const run = syncChain.then(() => syncProviderInner(code, fxRate, onProgress));
  syncChain = run.then(() => undefined, () => undefined);
  return run;
}

async function syncProviderInner(code: ProviderCodeSync, fxRate: number, onProgress?: (p: SyncProgress) => void): Promise<{ games: number; packages: number } | { error: string }> {
  const cfg = await providerConfig(code);
  if (!cfg) return { error: "PROVIDER_NOT_CONFIGURED" };
  let items: CatalogPkg[] = [];
  try {
    if (code === "ERIS") {
      const j = await erisFetch<{ data?: Array<Record<string, unknown>> }>(cfg, "/api/public/categories");
      const cats = (Array.isArray(j?.data) ? j.data : []).filter((c) => String(c.type ?? "TOPUP") === "TOPUP");
      onProgress?.({ phase: "Đã lấy danh mục — đang lấy trường nạp và ảnh của từng game...", done: 0, total: cats.length });
      for (let i = 0; i < cats.length; i += 6) {
        const chunk = cats.slice(i, i + 6);
        const details = await Promise.all(chunk.map(async (cat) => {
          try {
            const d = await erisFetch<{ data?: Record<string, unknown> }>(cfg, `/api/public/categories/${encodeURIComponent(String(cat.id ?? ""))}`);
            return d?.data ?? null;
          } catch { return null; }
        }));
        chunk.forEach((cat, k) => {
          const detail = details[k];
          // Không lấy được chi tiết danh mục: BỎ QUA game này ở lượt đồng bộ
          // này. Trước đây lỗi bị nuốt, fields rỗng làm method suy đoán sai
          // ("UID") rồi ghi đè lên gói đang có, lệch gộp nhóm tới lần sync
          // sau (audit P3-8). Bỏ qua thì gói cũ giữ nguyên, và lượt quét tắt
          // gói (P2-9) cũng không chạm game này vì nó không được chạm tới.
          if (!detail) return;
          const fields = ((detail?.formFields ?? []) as Array<Record<string, unknown>>)
            .map((f) => ({
              key: String(f.key ?? ""),
              label: String(f.label ?? f.key ?? ""),
              required: Boolean(f.isRequired),
              options: Array.isArray(f.options)
                ? (f.options as Array<Record<string, unknown> | string>)
                    .map((o) => {
                      if (typeof o === "string") return { value: o, label: o };
                      const value = String(o.value ?? o.label ?? "");
                      return { value, label: String(o.label ?? o.value ?? "") };
                    })
                    .filter((o) => o.value)
                : undefined,
            }))
            .filter((f) => f.key);
          const gameImage = typeof detail?.image === "string" && detail.image.trim() ? detail.image.trim() : undefined;
          const { base, region, method: parsedMethod } = parseGameName(String(cat.name ?? ""));
          const method = parsedMethod || inferMethod(fields);
          const products = (cat.products ?? []) as Array<Record<string, unknown>>;
          for (const pk of products) {
            const costVND = Number(pk.price ?? 0);
            if (!(costVND > 0) || pk.id == null || pk.id === "") continue; // Giá <= 0/âm/NaN không được nhập (audit P3-7)
            items.push({
              externalId: `${String(cat.id ?? "")}::${String(pk.id)}`,
              name: translateErisName(String(pk.name ?? "")),
              region,
              method,
              costCents: ceilMoney((costVND / fxRate) * 100),
              imageUrl: typeof pk.image === "string" && pk.image.trim() ? pk.image.trim() : undefined,
              gameImageUrl: gameImage,
              gameName: base,
              gameExternalId: String(cat.id ?? ""),
              fields,
            });
          }
        });
        onProgress?.({ phase: "Đang lấy trường nạp và ảnh của từng game...", done: Math.min(i + 6, cats.length), total: cats.length });
      }
    } else if (code === "ARCADEZY") {
      // Arcadezy: GET /api/v1/categories?type=topup (48/trang) + GET /categories/<slug>/offers.
      // Giá USD dạng chuỗi, một giá cho mọi khoá. Chỉ lấy type=topup cho kho gói chính.
      const cats: Array<Record<string, unknown>> = [];
      for (let page = 1; page <= 60; page++) {
        const j = await arcadezyFetch(cfg, `/api/v1/categories?type=topup&page=${page}&sort=az`);
        const arr = pickArray(j, ["categories", "items", "data", "results"]);
        cats.push(...arr);
        if (arr.length === 0) break;
        const totalPages = Number((j as Record<string, unknown>)?.total_pages ?? ((j as Record<string, unknown>)?.meta as Record<string, unknown> | undefined)?.total_pages ?? NaN);
        if (Number.isFinite(totalPages)) { if (page >= totalPages) break; }
        else if (arr.length < 48) break;
      }
      onProgress?.({ phase: "Đã lấy danh mục — đang lấy gói của từng game...", done: 0, total: cats.length });
      for (let i = 0; i < cats.length; i += 6) {
        const chunk = cats.slice(i, i + 6);
        const got = await Promise.all(chunk.map(async (cat) => {
          const slug = String(cat.slug ?? cat.id ?? "");
          if (!slug) return { cat, offersRaw: null as Record<string, unknown> | null };
          try {
            const j = await arcadezyFetch(cfg, `/api/v1/categories/${encodeURIComponent(slug)}/offers`);
            return { cat, offersRaw: j as Record<string, unknown> };
          } catch { return { cat, offersRaw: null as Record<string, unknown> | null }; }
        }));
        for (const { cat, offersRaw } of got) {
          if (!offersRaw) continue;
          const slug = String(cat.slug ?? cat.id ?? "");
          if (!slug) continue;
          const { base: gameName, region, method: parsedMethod } = parseGameName(String(cat.name ?? cat.title ?? slug));
          const gameImageUrl = typeof cat.image_url === "string" && cat.image_url.trim() ? cat.image_url.trim() : undefined;
          const rootFields = normalizeArcadezyFields((offersRaw as Record<string, unknown>).fields ?? cat.fields);
          const offers = pickArray(offersRaw, ["offers", "items", "data"]);
          for (const o of offers) {
            const offerId = o.offer_id != null && o.offer_id !== "" ? String(o.offer_id) : o.id != null && o.id !== "" ? String(o.id) : "";
            const priceRaw = o.price_usd ?? o.price ?? o.cost_usd;
            const costUSD = typeof priceRaw === "string" ? parseFloat(priceRaw) : Number(priceRaw ?? NaN);
            if (!offerId || !Number.isFinite(costUSD) || costUSD <= 0) continue;
            const ownFields = normalizeArcadezyFields(o.fields);
            const fields = ownFields.length ? ownFields : rootFields;
            items.push({
              externalId: `${slug}::${offerId}`,
              name: String(o.name ?? o.title ?? gameName),
              region,
              method: parsedMethod || inferMethod(fields),
              costCents: ceilMoney(costUSD * 100),
              imageUrl: typeof o.image_url === "string" && o.image_url.trim() ? o.image_url.trim() : undefined,
              gameImageUrl,
              gameName,
              gameExternalId: slug,
              fields,
            });
          }
        }
        onProgress?.({ phase: "Đang lấy gói của từng game...", done: Math.min(i + 6, cats.length), total: cats.length });
      }
    } else if (code === "RECHARGEGAME") {
      // RechargeGame: GET /v1/products?all=true — một lần lấy toàn bộ catalog.
      // categories[].groups[] là các khu vực; products[] có product_key (khoá đặt hàng chính xác),
      // price là số USDT (≈ USD). Chỉ lấy kind=topup + delivery=player_id (nạp thẳng vào tài khoản).
      const j = await rgFetch(cfg, "/v1/products?all=true");
      const categories = pickArray(j, ["categories", "items", "data"]);
      onProgress?.({ phase: "Đã lấy danh mục — đang đọc gói...", done: 0, total: categories.length });
      let ci = 0;
      for (const cat of categories) {
        ci++;
        if (String(cat.kind ?? "topup") !== "topup") continue;
        const gameName = String(cat.name ?? cat.slug ?? "").trim();
        if (!gameName) continue;
        const gameImageUrl = typeof cat.image_url === "string" && cat.image_url.trim() ? cat.image_url.trim()
          : typeof cat.image === "string" && cat.image.trim() ? cat.image.trim() : undefined;
        const needsServer = /mobile legends|magic chess/i.test(gameName);
        const groups = Array.isArray(cat.groups) ? (cat.groups as Array<Record<string, unknown>>) : [];
        for (const g of groups) {
          const region = rgRegionLabel(String(g.slug ?? "global"));
          const products = Array.isArray(g.products) ? (g.products as Array<Record<string, unknown>>) : [];
          for (const p of products) {
            if (p.out_of_stock === true) continue;
            if (String(p.delivery ?? "player_id") !== "player_id") continue;
            const productKey = String(p.product_key ?? "");
            const price = Number(p.price ?? NaN);
            if (!productKey || !Number.isFinite(price) || price <= 0) continue;
            const fields: CatalogPkg["fields"] = [{ key: "player_id", label: "Player ID", required: true }];
            if (needsServer) fields.push({ key: "server_id", label: "Server ID", required: true });
            items.push({
              externalId: productKey,
              name: String(p.name ?? gameName),
              region,
              method: "UID",
              costCents: ceilMoney(price * 100),
              gameImageUrl,
              gameName,
              gameExternalId: String(cat.slug ?? gameName),
              fields,
            });
          }
        }
        if (ci % 10 === 0 || ci === categories.length) onProgress?.({ phase: "Đang đọc gói của từng game...", done: ci, total: categories.length });
      }
    } else {
      const base = cfg.baseUrl || "https://api.fzr.cards";
      const headers = { "X-API-Key": cfg.apiKey };
      const cats: Array<Record<string, unknown>> = [];
      let cursor: string | undefined;
      for (let page = 0; page < 50; page++) {
        const q = new URLSearchParams({ limit: "100", include_ui: "1" });
        if (cursor) q.set("cursor", cursor);
        const res = await fetch(`${base}/api/v2/topups?${q}`, { headers });
        if (!res.ok) return { error: `FZR_HTTP_${res.status}` };
        const j = await res.json();
        const pageItems = (j?.items ?? []) as Array<Record<string, unknown>>;
        cats.push(...pageItems);
        const next = j?.meta?.next_cursor;
        if (!j?.meta?.has_more || !next || pageItems.length === 0) break;
        cursor = String(next);
      }
      onProgress?.({ phase: "Đã lấy danh mục — đang lấy gói của từng game...", done: 0, total: cats.length });
      const perCat: Array<{ cat: Record<string, unknown>; offersRaw: Record<string, unknown> | null }> = [];
      for (let i = 0; i < cats.length; i += 6) {
        const chunk = cats.slice(i, i + 6);
        const got = await Promise.all(chunk.map(async (cat) => {
          try {
            const r = await fetch(`${base}/api/v2/topups/offers?category_id=${encodeURIComponent(String(cat.category_id ?? ""))}&include_ui=1`, { headers });
            if (!r.ok) return { cat, offersRaw: null };
            return { cat, offersRaw: (await r.json()) as Record<string, unknown> };
          } catch { return { cat, offersRaw: null }; }
        }));
        perCat.push(...got);
        onProgress?.({ phase: "Đang lấy gói của từng game...", done: Math.min(i + 6, cats.length), total: cats.length });
      }
      for (const { cat, offersRaw } of perCat) {
        if (!offersRaw) continue;
        const categoryId = String(cat.category_id ?? "");
        if (!categoryId) continue;
        const { base: gameName, region, method: parsedMethod } = parseGameName(String(cat.name ?? offersRaw.name ?? ""));
        const img = (offersRaw.imageurl ?? cat.imageurl) as string | null | undefined;
        const fields = ((offersRaw.fields ?? []) as Array<Record<string, unknown>>)
          .map((f) => ({ key: String(f.key ?? ""), label: String(f.label ?? f.key ?? ""), required: true }))
          .filter((f) => f.key);
        const offers = (offersRaw.offers ?? []) as Array<Record<string, unknown>>;
        for (const o of offers) {
          const offerId = o.offer_id != null && o.offer_id !== "" ? String(o.offer_id) : "";
          const costUSD = Number(o.price_usd ?? NaN);
          if (!offerId || !Number.isFinite(costUSD) || costUSD <= 0) continue; // Giá <= 0/âm không được nhập (audit P3-7)
          items.push({
            externalId: `${categoryId}::${offerId}`,
            name: String(o.name ?? gameName),
            region,
            method: parsedMethod || inferMethod(fields),
            costCents: ceilMoney(costUSD * 100),
            gameImageUrl: img ? String(img) : undefined,
            gameName,
            gameExternalId: categoryId,
            fields,
          });
        }
      }
    }
  } catch (e) {
    if (e instanceof ErisApiError || e instanceof ArcadezyApiError || e instanceof RgApiError) return { error: e.syncCode };
    return { error: "PROVIDER_UNREACHABLE" };
  }

  onProgress?.({ phase: "Đang lưu gói vào kho...", done: 0, total: items.length });
  let saved = 0;
  let games = 0;
  let skipped = 0;
  const gameCache = new Map<string, number>();
  // Kho bìa mượn: tên lõi -> bìa của game gốc đã có bìa (nạp lười một lần khi cần).
  let coverPool: Array<{ core: string; cover: string }> | null = null;
  const borrowCover = async (name: string): Promise<string> => {
    if (coverPool === null) {
      const rows = await prisma.game.findMany({ where: { cover: { not: "" } }, select: { name: true, cover: true } });
      coverPool = rows.map((r) => ({ core: coreGameName(r.name), cover: r.cover }));
    }
    const core = coreGameName(name);
    return coverPool.find((c) => c.core === core)?.cover ?? "";
  };
  const mfCache = new Map<number, Record<string, CatalogPkg["fields"]>>();
  const mfDirty = new Set<number>();
  const artCache = new Map<number, { cover: string; bannerUrl: string | null }>();
  const touchedGames = new Set<number>();
  for (const it of items) {
    saved++;
    if (saved % 10 === 0 || saved === items.length) onProgress?.({ phase: "Đang lưu gói vào kho...", done: saved, total: items.length });
    if (!it.gameName || !it.name || !it.externalId) continue;
    const cleanName = it.gameName
      .replace(/\s*\(\s*c[oòó]\s*bill\s*\)\s*/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (isSyncSkippedGame(cleanName)) { skipped++; continue; }
    // Lớp chống lỗi đơn vị giá của nguồn (bảo vệ nhiều lớp): gói nạp lẻ cho
    // khách không có giá vốn trên $10.000 — nguồn trả cao hơn vậy là lệch
    // đơn vị ×1000 (đã gặp thật ở Ace Racer 2026-11-26: FZR và RechargeGame
    // cùng trả giá USD×1000 cho riêng game đó, gói 65 Tokens thành $13.371).
    // Chia lại 1000 khi kết quả rơi về vùng hợp lệ; chia xong vẫn phi lý
    // thì bỏ gói, tuyệt đối không nhập giá sai vào kho.
    if (it.costCents > 1_000_000) {
      const divided = Math.ceil(it.costCents / 1000);
      if (divided > 1_000_000) { skipped++; continue; }
      console.warn(`[sync ${code}] ${it.gameName}/${it.name}: giá vốn ${it.costCents}¢ phi lý — đã chia 1000 thành ${divided}¢ (lỗi đơn vị của nguồn)`);
      it.costCents = divided;
    }
    // Tên chuẩn: nguồn gọi lệch tên (bản Garena, bản khu vực, tên viết tắt...)
    // thì gói vẫn đổ về game chuẩn đã gộp, không sinh game trùng mới.
    const gameName = canonicalGameName(cleanName);
    // Nền tảng lấy từ tên gốc của nguồn TRƯỚC khi gộp tên (bản PC/Mobile
    // là game riêng phía nguồn) — panel mua dùng nhãn này cho chỗ chọn
    // PC/Mobile ở những game có cả hai nền tảng.
    const platform = platformOfGameName(cleanName);
    // Game vừa có bản Mobile vừa có bản PC (bản PC là tên lệch bị gộp vào
    // game Mobile) thì bỏ hẳn phía PC (lệnh Tín 2026-11-26) — không nhập
    // gói PC của các bản đó nữa, chỉ giữ phía Mobile/dùng chung.
    if (platform === "PC" && gameName !== cleanName) { skipped++; continue; }
    let gameId = gameCache.get(gameName);
    if (gameId === undefined) {
      let existing = await prisma.game.findFirst({ where: { name: { equals: gameName, mode: "insensitive" } } });
      let slug = it.gameSlug || gameName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      if (!existing) {
        const slugOwner = await prisma.game.findUnique({ where: { slug } });
        if (slugOwner) {
          // Slug đã có chủ: nếu chủ chính là game cùng tên (lượt sync khác
          // vừa tạo xong) thì dùng lại, chỉ thêm hậu tố khi slug trùng của
          // một game KHÁC tên (audit P3-13).
          if (slugOwner.name.toLowerCase() === gameName.toLowerCase()) existing = slugOwner;
          else slug = `${slug}-${code.toLowerCase()}`;
        }
      }
      let g = existing;
      if (!g) {
        try {
          g = await prisma.game.create({
            data: {
              name: gameName, slug, cover: "", regions: [it.region], fieldsJson: it.fields, compareApproved: false,
              methodFieldsJson: it.method && it.fields.length ? { [it.method]: it.fields } : undefined,
            },
          });
        } catch (e) {
          // Hai lượt đồng bộ khác nguồn chạy đồng thời cùng tạo một game:
          // slug @unique làm một bên văng P2002 — lấy lại game bên kia vừa
          // tạo thay vì sập cả lượt đồng bộ (audit P3-13).
          if ((e as { code?: string })?.code !== "P2002") throw e;
          g = (await prisma.game.findUnique({ where: { slug } })) ?? (await prisma.game.findFirst({ where: { name: { equals: gameName, mode: "insensitive" } } }));
          if (!g) throw e;
        }
      }
      if (!g.cover && !it.gameImageUrl) {
        const borrowed = await borrowCover(gameName);
        if (borrowed) {
          await prisma.game.update({ where: { id: g.id }, data: { cover: borrowed } });
          g.cover = borrowed;
        }
      }
      if (!mfCache.has(g.id)) {
        mfCache.set(g.id, (g.methodFieldsJson as Record<string, CatalogPkg["fields"]> | null) ?? {});
      }
      if (!existing) games++;
      gameId = g.id;
      gameCache.set(gameName, gameId);
      artCache.set(gameId, { cover: g.cover, bannerUrl: g.bannerUrl });
    }
    if (it.method && it.fields.length) {
      const mf = mfCache.get(gameId);
      if (mf && JSON.stringify(mf[it.method]) !== JSON.stringify(it.fields)) {
        mf[it.method] = it.fields;
        mfDirty.add(gameId);
      }
    }
    touchedGames.add(gameId);
    if (it.gameImageUrl) {
      const art = artCache.get(gameId);
      if (art && !art.cover) {
        art.cover = it.gameImageUrl;
        await prisma.game.update({ where: { id: gameId }, data: { cover: it.gameImageUrl } });
      }
    }
    const price = priceWithMarkup(it.costCents, cfg.markupPercent);
    const found = await prisma.package.findFirst({ where: { provider: code, externalId: it.externalId } });
    if (found) {
      await prisma.package.update({ where: { id: found.id }, data: { gameId, costCents: it.costCents, priceCents: price, name: it.name, region: it.region, method: it.method, platform, fieldsJson: JSON.stringify(it.fields), ...(it.imageUrl ? { imageUrl: it.imageUrl } : {}) } });
      if (price < found.priceCents) {
        const { checkPriceAlerts, checkGamePriceDrop } = await import("./engage");
        await checkPriceAlerts(found.id, price).catch(() => 0);
        await checkGamePriceDrop(gameId, it.name, found.priceCents, price).catch(() => 0);
      }
    } else {
      await prisma.package.create({
        data: { gameId, name: it.name, region: it.region, method: it.method, platform, costCents: it.costCents, priceCents: price, provider: code, externalId: it.externalId, imageUrl: it.imageUrl, fieldsJson: JSON.stringify(it.fields) },
      });
    }
  }
  for (const gid of mfDirty) {
    await prisma.game.update({ where: { id: gid }, data: { methodFieldsJson: mfCache.get(gid) } });
  }
  for (const gid of touchedGames) {
    const pkgs = await prisma.package.findMany({ where: { gameId: gid }, select: { region: true } });
    const regions = Array.from(new Set(pkgs.map((p) => p.region))).sort();
    if (regions.length) await prisma.game.update({ where: { id: gid }, data: { regions } });
  }
  // Quét tắt các gói đã biến mất khỏi catalog của nguồn (audit P2-9): vòng
  // lấy catalog ở trên lỗi là đã thoát { error } nên tới được đây nghĩa là
  // catalog đầy đủ. Phạm vi quét chỉ gồm các game vừa chạm tới trong lượt
  // đồng bộ này, và loại trừ các gói do luồng riêng quản lý (Telegram
  // stars/premium) — externalId của chúng không bao giờ
  // xuất hiện trong catalog nguồn này. Catalog rỗng thì bỏ qua lượt quét
  // (nghi lỗi phía nguồn hơn là nguồn xoá sạch hàng).
  if (items.length > 0 && touchedGames.size > 0) {
    const seenIds = new Set(items.map((i) => i.externalId).filter(Boolean));
    await prisma.package.updateMany({
      where: {
        provider: code,
        active: true,
        gameId: { in: [...touchedGames] },
        externalId: { notIn: [...seenIds] },
        NOT: { externalId: { startsWith: "telegram_" } },
      },
      data: { active: false },
    });
  }
  await prisma.provider.update({ where: { code }, data: { lastSyncAt: new Date() } });
  onProgress?.({ phase: "Đang lưu gói vào kho...", done: items.length, total: items.length });
  return { games, packages: items.length - skipped };
}

export type FulfillResult =
  | { status: "DELIVERED" | "PROCESSING"; providerRef?: string; deliveryItems?: string[] }
  | { status: "PENDING"; reason: string }
  | { status: "FAILED"; reason: string };

export type FzrStarsQuote = { pricePerStar: number; minAmount: number; maxAmount: number };

export async function fzrTelegramStarsQuote(): Promise<FzrStarsQuote | null> {
  const cfg = await providerConfig("FZR");
  if (!cfg) return null;
  const base = cfg.baseUrl || "https://api.fzr.cards";
  const res = await fetch(`${base}/api/v2/telegram/stars`, { headers: { "X-API-Key": cfg.apiKey } });
  if (!res.ok) throw new Error(`FZR_TG_STARS_HTTP_${res.status}`);
  const j: any = await res.json().catch(() => null);
  const pricePerStar = parseFloat(String(j?.price_per_star ?? j?.pricePerStar ?? j?.price ?? "0"));
  if (!Number.isFinite(pricePerStar) || pricePerStar <= 0) return null;
  return {
    pricePerStar,
    minAmount: Number(j?.min_amount ?? j?.minAmount) || 50,
    maxAmount: Number(j?.max_amount ?? j?.maxAmount) || 100000,
  };
}

export async function fzrTelegramPremiumPlans(): Promise<{ months: number; priceUsd: number }[]> {
  const cfg = await providerConfig("FZR");
  if (!cfg) return [];
  const base = cfg.baseUrl || "https://api.fzr.cards";
  const res = await fetch(`${base}/api/v2/telegram/premium`, { headers: { "X-API-Key": cfg.apiKey } });
  if (!res.ok) throw new Error(`FZR_TG_PREMIUM_HTTP_${res.status}`);
  const j: any = await res.json().catch(() => null);
  const plans = Array.isArray(j?.plans) ? j.plans : [];
  return plans
    .map((p: any) => ({ months: Number(p?.months ?? p?.durationMonths), priceUsd: parseFloat(String(p?.price_usd ?? p?.finalPrice ?? p?.price ?? "0")) }))
    .filter((p: { months: number; priceUsd: number }) => Number.isInteger(p.months) && p.months > 0 && Number.isFinite(p.priceUsd) && p.priceUsd > 0)
    .sort((a: { months: number }, b: { months: number }) => a.months - b.months);
}

async function fzrTelegramBuy(orderCode: string, itemIndex: number, path: string, body: Record<string, unknown>): Promise<FulfillResult> {
  const cfg = await providerConfig("FZR");
  if (!cfg) return { status: "PENDING", reason: "PROVIDER_NOT_CONFIGURED" };
  const base = cfg.baseUrl || "https://api.fzr.cards";
  try {
    const res = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { "X-API-Key": cfg.apiKey, "Content-Type": "application/json", "Idempotency-Key": `${orderCode}-${itemIndex}` },
      body: JSON.stringify(body),
    });
    if (res.status === 400 || res.status === 404 || res.status === 422) return { status: "FAILED", reason: `FZR_HTTP_${res.status}` };
    if (!res.ok) return { status: "PENDING", reason: `FZR_HTTP_${res.status}` };
    const j = await res.json().catch(() => null);
    const order = (j?.order ?? j) as Record<string, unknown> | null;
    const ref = order?.id ?? order?.order_id;
    const st = String(order?.status ?? "").toLowerCase();
    if (st === "completed") return { status: "DELIVERED", providerRef: ref ? String(ref) : undefined };
    if (st === "refunded" || st === "cancelled" || st === "failed") return { status: "FAILED", reason: `FZR_ORDER_${st.toUpperCase()}` };
    return { status: "PROCESSING", providerRef: ref ? String(ref) : undefined };
  } catch {
    return { status: "PENDING", reason: "NETWORK_AMBIGUOUS" };
  }
}

export async function fulfillTelegramStars(orderCode: string, itemIndex: number, input: { username: string; quantity: number }): Promise<FulfillResult> {
  return fzrTelegramBuy(orderCode, itemIndex, "/api/v2/telegram/stars/buy", { telegram_username: input.username, quantity: input.quantity });
}

export async function fulfillTelegramPremium(orderCode: string, itemIndex: number, input: { username: string; months: number }): Promise<FulfillResult> {
  return fzrTelegramBuy(orderCode, itemIndex, "/api/v2/telegram/premium/buy", { telegram_username: input.username, months: input.months });
}

export async function fulfillSteamTopup(
  orderCode: string,
  itemIndex: number,
  login: string,
  amountCents: number,
): Promise<FulfillResult> {
  const cfg = await providerConfig("FZR");
  if (!cfg) return { status: "PENDING", reason: "PROVIDER_NOT_CONFIGURED" };
  const base = cfg.baseUrl || "https://api.fzr.cards";
  const headers = { "X-API-Key": cfg.apiKey, "Content-Type": "application/json" };
  try {
    try {
      const chk = await fetch(`${base}/api/v2/steam-topup/check-login`, {
        method: "POST",
        headers,
        body: JSON.stringify({ steamLogin: login }),
      });
      if (chk.status === 400 || chk.status === 422) return { status: "FAILED", reason: `FZR_CHECK_HTTP_${chk.status}` };
      if (chk.ok) {
        const cj = (await chk.json().catch(() => null)) as { can_refill?: boolean } | null;
        if (cj && cj.can_refill === false) return { status: "FAILED", reason: "STEAM_LOGIN_CANNOT_REFILL" };
      }
    } catch {
    }
    const amount = amountCents % 100 === 0 ? String(amountCents / 100) : (amountCents / 100).toFixed(2);
    const res = await fetch(`${base}/api/v2/steam-topup/order`, {
      method: "POST",
      headers: { ...headers, "Idempotency-Key": `${orderCode}-${itemIndex}` },
      body: JSON.stringify({ steamLogin: login, currency: "USD", amount }),
    });
    if (res.status === 400 || res.status === 404) return { status: "FAILED", reason: `FZR_HTTP_${res.status}` };
    if (!res.ok) return { status: "PENDING", reason: `FZR_HTTP_${res.status}` };
    const j = await res.json();
    const order = (j?.order ?? j) as Record<string, unknown>;
    const ref = order?.id ?? order?.order_id;
    const st = String(order?.status ?? "").toLowerCase();
    if (st === "completed") return { status: "DELIVERED", providerRef: ref ? String(ref) : undefined };
    if (st === "refunded" || st === "cancelled" || st === "failed") return { status: "FAILED", reason: `FZR_ORDER_${st.toUpperCase()}` };
    return { status: "PROCESSING", providerRef: ref ? String(ref) : undefined };
  } catch {
    return { status: "PENDING", reason: "NETWORK_AMBIGUOUS" };
  }
}

function arcadezyOrderResult(order: Record<string, unknown>): FulfillResult {
  const ref = order?.id != null && order.id !== "" ? String(order.id) : undefined;
  const st = String(order?.status ?? "").toLowerCase();
  if (st === "completed") return { status: "DELIVERED", providerRef: ref };
  if (st === "refunded" || st === "cancelled") return { status: "FAILED", reason: `ARCADEZY_ORDER_${st.toUpperCase()}` };
  // "failed" phía Arcadezy = chưa giao, đang kiểm tra thủ công, có thể thành completed hoặc refunded — chờ recovery hỏi lại.
  if (st === "failed") return { status: "PENDING", reason: "ARCADEZY_ORDER_FAILED_CHECKING" };
  return { status: "PROCESSING", providerRef: ref };
}

export async function fulfillWithProvider(
  code: ProviderCodeSync,
  orderCode: string,
  itemIndex: number,
  pkg: { externalId: string | null },
  fields: Record<string, string>,
): Promise<FulfillResult> {
  const cfg = await providerConfig(code);
  if (!cfg) return { status: "PENDING", reason: "PROVIDER_NOT_CONFIGURED" };
  if (!pkg.externalId) return { status: "PENDING", reason: "NO_EXTERNAL_ID" };
  try {
    if (code === "ERIS") {
      const sep = pkg.externalId.indexOf("::");
      if (sep < 0) return { status: "PENDING", reason: "ERIS_BAD_EXTERNAL_ID" };
      let purchase: { data?: Record<string, unknown> };
      try {
        purchase = await erisFetch<{ data?: Record<string, unknown> }>(cfg, "/api/public/purchase", {
          method: "POST",
          body: JSON.stringify({
            categoryId: pkg.externalId.slice(0, sep),
            productId: pkg.externalId.slice(sep + 2),
            data: fields,
          }),
        });
      } catch (e) {
        if (e instanceof ErisApiError) {
          return e.definitive
            ? { status: "FAILED", reason: e.syncCode }
            : { status: "PENDING", reason: e.syncCode };
        }
        throw e;
      }
      const ref = purchase?.data?.id ?? purchase?.data?.orderId ?? purchase?.data?.order_id;
      return { status: "DELIVERED", providerRef: ref ? String(ref) : undefined };
    }
    if (code === "ARCADEZY") {
      const sep = pkg.externalId.indexOf("::");
      if (sep < 0) return { status: "PENDING", reason: "ARCADEZY_BAD_EXTERNAL_ID" };
      try {
        const j = await arcadezyFetch<{ order?: Record<string, unknown> }>(cfg, "/api/v1/orders", {
          method: "POST",
          headers: { "Idempotency-Key": `${orderCode}-${itemIndex}` },
          body: JSON.stringify({ offer_id: pkg.externalId.slice(sep + 2), qty: 1, fields }),
        });
        return arcadezyOrderResult((j?.order ?? j) as Record<string, unknown>);
      } catch (e) {
        if (e instanceof ArcadezyApiError) {
          return e.definitive
            ? { status: "FAILED", reason: e.syncCode }
            : { status: "PENDING", reason: e.syncCode };
        }
        throw e;
      }
    }
    if (code === "RECHARGEGAME") {
      // buyer_ref chính là khoá idempotency của RechargeGame: gửi lại cùng ref trả về đơn cũ, không trừ tiền hai lần.
      try {
        const playerId = fields.player_id ?? fields.uid ?? fields.user_id ?? fields.account_id ?? fields.id ?? "";
        const serverId = fields.server_id ?? fields.zone_id ?? fields.server ?? "";
        const extra: Record<string, string> = {};
        for (const [k, v] of Object.entries(fields)) {
          if (["player_id", "uid", "user_id", "account_id", "id", "server_id", "zone_id", "server"].includes(k)) continue;
          if (v) extra[k] = v;
        }
        const body: Record<string, unknown> = { product_key: pkg.externalId, buyer_ref: `${orderCode}-${itemIndex}`, quantity: 1 };
        if (playerId) body.player_id = playerId;
        if (serverId) body.server_id = serverId;
        if (Object.keys(extra).length) body.extra = extra;
        const j = await rgFetch(cfg, "/v1/orders", { method: "POST", body: JSON.stringify(body) });
        const order = (j?.order ?? j) as Record<string, unknown>;
        const ref = order?.order_id != null && order.order_id !== "" ? String(order.order_id) : undefined;
        const st = String(order?.status ?? "").toLowerCase();
        if (st === "delivered") return { status: "DELIVERED", providerRef: ref };
        if (st === "failed") return { status: "FAILED", reason: `RG_ORDER_FAILED${order?.failure_reason ? `: ${String(order.failure_reason).slice(0, 120)}` : ""}` };
        return { status: "PROCESSING", providerRef: ref };
      } catch (e) {
        if (e instanceof RgApiError) {
          return e.definitive
            ? { status: "FAILED", reason: e.syncCode }
            : { status: "PENDING", reason: e.syncCode };
        }
        throw e;
      }
    }
    const sep = pkg.externalId.indexOf("::");
    if (sep < 0) return { status: "PENDING", reason: "FZR_BAD_EXTERNAL_ID" };
    const res = await fetch(`${cfg.baseUrl || "https://api.fzr.cards"}/api/v2/topups/order`, {
      method: "POST",
      headers: {
        "X-API-Key": cfg.apiKey,
        "Content-Type": "application/json",
        "Idempotency-Key": `${orderCode}-${itemIndex}`,
      },
      body: JSON.stringify({ category_id: pkg.externalId.slice(0, sep), offer_id: pkg.externalId.slice(sep + 2), fields }),
    });
    if (res.status === 400 || res.status === 404) return { status: "FAILED", reason: `FZR_HTTP_${res.status}` };
    if (!res.ok) return { status: "PENDING", reason: `FZR_HTTP_${res.status}` };
    const j = await res.json();
    const order = (j?.order ?? j) as Record<string, unknown>;
    const ref = order?.id ?? order?.order_id;
    const st = String(order?.status ?? "").toLowerCase();
    if (st === "completed") return { status: "DELIVERED", providerRef: ref ? String(ref) : undefined };
    if (st === "refunded" || st === "cancelled" || st === "failed") return { status: "FAILED", reason: `FZR_ORDER_${st.toUpperCase()}` };
    return { status: "PROCESSING", providerRef: ref ? String(ref) : undefined };
  } catch {
    return { status: "PENDING", reason: "NETWORK_AMBIGUOUS" };
  }
}
