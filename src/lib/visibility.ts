import { pkgsMatch } from "./pkg-images";

export const SOURCE_CODES = ["FZR", "ERIS", "ARCADEZY", "RECHARGEGAME"] as const;
export type SourceCode = (typeof SOURCE_CODES)[number];

/** Game có gói từ 2 nguồn trở lên (không tính gói tự thêm MANUAL). */
export function dualSource(providers: Iterable<string>): boolean {
  const s = new Set(providers);
  return SOURCE_CODES.filter((c) => s.has(c)).length >= 2;
}

export function gameVisible(
  game: { active: boolean; compareApproved: boolean },
  activePackageProviders: Iterable<string>,
): boolean {
  // Tín chốt 2026-11-25: so sánh giá TỰ ĐỘNG — game nhiều nguồn hiện luôn, không cần duyệt tay nữa.
  void activePackageProviders;
  return game.active;
}

type Orderable = { provider: string; costCents: number };

/**
 * Thứ tự thử nguồn cho cùng một gói (dùng cho cả hiển thị lẫn đặt đơn):
 * 1) Chế độ "<CODE>_ONLY" → chỉ nguồn đó.
 * 2) Gói nạp qua Login → Eris trước tiên (chỉ đạo của Tín), rồi giá gốc tăng dần.
 * 3) Còn lại: giá gốc tăng dần — rẻ nhất bán trước; hoà giá thì nguồn "Ưu tiên" của game thắng,
 *    cuối cùng theo thứ tự nguồn cố định.
 */
export function orderProviders<T extends Orderable>(pkgs: T[], opts: { priority: string; method: string }): T[] {
  const only = SOURCE_CODES.find((c) => opts.priority === `${c}_ONLY`);
  const pool = only ? pkgs.filter((p) => p.provider === only) : [...pkgs];
  const prefer = SOURCE_CODES.find((c) => opts.priority === c);
  const loginFirst = (opts.method ?? "").trim().toLowerCase() === "login";
  const srcIdx = (p: string) => {
    const i = (SOURCE_CODES as readonly string[]).indexOf(p);
    return i < 0 ? SOURCE_CODES.length : i;
  };
  return pool.sort((a, b) => {
    if (loginFirst) {
      const ae = a.provider === "ERIS" ? 0 : 1;
      const be = b.provider === "ERIS" ? 0 : 1;
      if (ae !== be) return ae - be;
    }
    if (a.costCents !== b.costCents) return a.costCents - b.costCents;
    if (prefer) {
      const ap = a.provider === prefer ? 0 : 1;
      const bp = b.provider === prefer ? 0 : 1;
      if (ap !== bp) return ap - bp;
    }
    return srcIdx(a.provider) - srcIdx(b.provider);
  });
}

type PkgLike = { provider: string; costCents?: number; name?: string; region?: string; method?: string };
type PkgFull = { provider: string; costCents: number; name: string; region: string; method: string };

/**
 * Danh sách gói phía khách: game nhiều nguồn thì gộp các gói cùng sản phẩm
 * (cùng region + method + tên khớp) thành MỘT gói — gói được chọn theo orderProviders
 * (giá gốc thấp nhất; gói Login thì Eris). Gói tự thêm MANUAL luôn hiện riêng.
 * Nếu dữ liệu gói thiếu trường (nơi gọi chỉ select provider) thì lùi về cách cũ:
 * chỉ hiện gói của nguồn ưu tiên.
 */
export function visiblePackages<T extends PkgLike>(game: { priority: string }, packages: T[]): T[] {
  if (!dualSource(packages.map((p) => p.provider))) return packages;
  const full = packages.every(
    (p) => typeof p.costCents === "number" && typeof p.name === "string" && typeof p.region === "string" && typeof p.method === "string",
  );
  if (!full) {
    // AUTO (mặc định mới): không thiên vị nguồn nào — lấy nguồn đầu tiên theo
    // thứ tự cố định mà game thật sự có gói (nhánh dự phòng thiếu dữ liệu giá).
    const side = SOURCE_CODES.find((c) => game.priority.startsWith(c)) ?? SOURCE_CODES.find((c) => packages.some((p) => p.provider === c)) ?? "ERIS";
    return packages.filter((p) => p.provider === side || p.provider === "MANUAL");
  }
  const rows = packages as unknown as PkgFull[];
  const sourced = rows.filter((p) => p.provider !== "MANUAL");
  const groups: PkgFull[][] = [];
  for (const p of sourced) {
    const g = groups.find((grp) => grp[0].region === p.region && grp[0].method === p.method && pkgsMatch(grp[0], p));
    if (g) g.push(p);
    else groups.push([p]);
  }
  const picked = new Set<PkgFull>();
  for (const grp of groups) {
    const ordered = orderProviders(grp, { priority: game.priority, method: grp[0].method });
    if (ordered[0]) picked.add(ordered[0]);
  }
  return packages.filter((p) => p.provider === "MANUAL" || picked.has(p as unknown as PkgFull));
}
