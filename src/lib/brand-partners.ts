// Đối tác trình diễn (BrandPartner): dữ liệu thuần hiển thị — tên, logo,
// mô tả và các kênh MXH do admin nhập. Không liên quan hoa hồng/kiếm tiền.

export type PartnerSocial = { type: string; url: string };

export const SOCIAL_TYPES: Array<{ key: string; label: string }> = [
  { key: "facebook", label: "Facebook" },
  { key: "youtube", label: "YouTube" },
  { key: "tiktok", label: "TikTok" },
  { key: "discord", label: "Discord" },
  { key: "x", label: "X (Twitter)" },
  { key: "instagram", label: "Instagram" },
  { key: "twitch", label: "Twitch" },
  { key: "website", label: "Website" },
  { key: "other", label: "Kênh khác" },
];

const TYPE_KEYS = new Set(SOCIAL_TYPES.map((s) => s.key));

export function socialLabel(type: string): string {
  return SOCIAL_TYPES.find((s) => s.key === type)?.label ?? "Kênh khác";
}

export function isSafeSocialUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

// Đọc socialsJson phòng thủ: chỉ giữ mục có type thuộc danh sách và URL http(s).
export function parseSocials(json: string | null | undefined): PartnerSocial[] {
  if (!json) return [];
  try {
    const raw = JSON.parse(json) as unknown;
    if (!Array.isArray(raw)) return [];
    const out: PartnerSocial[] = [];
    for (const it of raw) {
      if (!it || typeof it !== "object") continue;
      const type = String((it as { type?: unknown }).type ?? "");
      const url = String((it as { url?: unknown }).url ?? "").trim();
      if (!TYPE_KEYS.has(type) || !isSafeSocialUrl(url)) continue;
      out.push({ type, url });
      if (out.length >= 12) break;
    }
    return out;
  } catch {
    return [];
  }
}

// Chuẩn hoá danh sách từ form admin (mảng type/url song song) trước khi lưu.
export function sanitizeSocials(types: string[], urls: string[]): PartnerSocial[] {
  const out: PartnerSocial[] = [];
  for (let i = 0; i < Math.max(types.length, urls.length); i++) {
    const type = String(types[i] ?? "");
    const url = String(urls[i] ?? "").trim();
    if (!url) continue;
    if (!TYPE_KEYS.has(type) || !isSafeSocialUrl(url)) continue;
    out.push({ type, url });
    if (out.length >= 12) break;
  }
  return out;
}
