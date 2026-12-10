import { prisma } from "./db";
import { pkgsMatch } from "./pkg-images";
import { orderProviders, SOURCE_CODES, type SourceCode } from "./visibility";

/** Ngưỡng "dữ liệu cũ": đồng bộ tự động chạy mỗi giờ — quá 75 phút chưa đồng
 *  bộ xong lần nào thì dữ liệu của nguồn đó không còn đáng tin (lệnh Tín
 *  2026-11-27: bên mình chưa đồng bộ mà NCC đã đổi thì tạm dừng + đồng bộ ngay). */
export const SYNC_STALE_MS = 75 * 60_000;
const AUTO_SYNC_THROTTLE_MS = 10 * 60_000;
const lastAutoSync = new Map<string, number>();

export function isSyncStale(lastSyncAt: Date | null | undefined, now = Date.now()): boolean {
  // Chưa từng đồng bộ (null) thì KHÔNG coi là cũ: gói của nguồn đó hoặc chưa
  // tồn tại, hoặc do admin tạo tay — chặn oan sẽ làm kẹt đơn oan.
  return lastSyncAt != null && now - lastSyncAt.getTime() > SYNC_STALE_MS;
}

/** Kích hoạt đồng bộ ngay cho một nguồn (chạy nền, không chờ), chặn dồn 10 phút. */
export function triggerAutoSync(code: SourceCode): void {
  const now = Date.now();
  if (now - (lastAutoSync.get(code) ?? 0) < AUTO_SYNC_THROTTLE_MS) return;
  lastAutoSync.set(code, now);
  void import("./sync")
    .then((m) => m.runCatalogSync(code))
    .catch(() => {});
}

/** Nguồn này có đang bị tạm dừng vì dữ liệu cũ không (đang bật + có khoá nhưng
 *  quá hạn đồng bộ). Đúng thì đồng thời kích hoạt đồng bộ ngay. */
export async function providerStale(code: string): Promise<boolean> {
  if (!(SOURCE_CODES as readonly string[]).includes(code)) return false;
  const p = await prisma.provider
    .findUnique({ where: { code: code as SourceCode }, select: { lastSyncAt: true, enabled: true, apiKeyEnc: true } })
    .catch(() => null);
  if (!p || !p.enabled || !p.apiKeyEnc) return false;
  if (!isSyncStale(p.lastSyncAt)) return false;
  triggerAutoSync(code as SourceCode);
  return true;
}

export type CandidatePkg = {
  id: number;
  provider: SourceCode;
  externalId: string;
  costCents: number;
  name: string;
};

/**
 * Chuỗi nguồn ứng viên cho một gói, đã xếp theo orderProviders (giá gốc thấp nhất trước;
 * gói Login ưu tiên Eris; chế độ Chỉ-một-nguồn thì khoá cứng). Chỉ gồm nguồn đang BẬT và đã có
 * khoá API — nguồn chưa cấu hình mà lọt vào chuỗi sẽ làm đơn kẹt PENDING oan.
 * Nguồn quá SYNC_STALE_MS chưa đồng bộ xong cũng bị loại (tạm dừng bán theo giá
 * cũ) và được kích hoạt đồng bộ ngay tại đây.
 * Trả [] khi không có ứng viên khả dụng (kể cả gói gốc) — nơi gọi tự lùi về gói gốc.
 */
export async function providerCandidates(
  anchor: { id: number; gameId: number; name: string; region: string; method: string },
  priority: string,
): Promise<CandidatePkg[]> {
  const [pkgs, providers] = await Promise.all([
    prisma.package.findMany({
      where: { gameId: anchor.gameId, active: true, provider: { not: "MANUAL" }, externalId: { not: null } },
      select: { id: true, provider: true, externalId: true, costCents: true, name: true, region: true, method: true },
    }),
    prisma.provider.findMany({ select: { code: true, enabled: true, apiKeyEnc: true, lastSyncAt: true } }),
  ]);
  const usable = providers.filter((p) => p.enabled && p.apiKeyEnc);
  const staleCodes = new Set(usable.filter((p) => isSyncStale(p.lastSyncAt)).map((p) => p.code as string));
  const enabled = new Set(usable.filter((p) => !staleCodes.has(p.code as string)).map((p) => p.code as string));
  const usableCodes = new Set(usable.map((p) => p.code as string));
  const matchedUsable = pkgs.filter(
    (p) =>
      p.region === anchor.region &&
      p.method === anchor.method &&
      usableCodes.has(p.provider) &&
      (SOURCE_CODES as readonly string[]).includes(p.provider) &&
      pkgsMatch(anchor, p),
  );
  // Nguồn dữ liệu cũ có gói khớp đơn này: tạm dừng bán từ nguồn đó (loại khỏi
  // ứng viên bên dưới) và kích hoạt đồng bộ ngay để dữ liệu tươi lại.
  for (const p of matchedUsable) {
    if (staleCodes.has(p.provider)) triggerAutoSync(p.provider as SourceCode);
  }
  const matched = matchedUsable.filter((p) => enabled.has(p.provider));
  const ordered = orderProviders(matched, { priority, method: anchor.method });
  return ordered.map((p) => ({
    id: p.id,
    provider: p.provider as SourceCode,
    externalId: p.externalId as string,
    costCents: p.costCents,
    name: p.name,
  }));
}
