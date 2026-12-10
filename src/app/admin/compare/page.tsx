import Link from "next/link";
import { prisma } from "@/lib/db";
import { fmtUSD } from "@/lib/money";
import { Top, Msg, Pager, ADMIN_PER, pageNum } from "../ui";
import CompareControls from "./CompareControls";

export const dynamic = "force-dynamic";

const SOURCES = [
  { code: "FZR", label: "FZR.CARDS", letter: "F" },
  { code: "ERIS", label: "Eris", letter: "E" },
  { code: "ARCADEZY", label: "Arcadezy", letter: "A" },
  { code: "RECHARGEGAME", label: "RechargeGame", letter: "R" },
] as const;

type Side = { count: number; minCost: number | null };
function side(pkgs: { provider: string; costCents: number }[], code: string): Side {
  const list = pkgs.filter((p) => p.provider === code);
  return { count: list.length, minCost: list.length ? Math.min(...list.map((p) => p.costCents)) : null };
}

export default async function AdminCompare({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string; page?: string }> }) {
  const { msg, err, page } = await searchParams;
  const games = await prisma.game.findMany({
    include: { packages: { where: { active: true, provider: { in: ["FZR", "ERIS", "ARCADEZY", "RECHARGEGAME"] } }, select: { provider: true, costCents: true } } },
    orderBy: { soldCount: "desc" },
  });
  const rows = games.map((g) => {
    const sides = SOURCES.map((s) => ({ ...s, side: side(g.packages, s.code) }));
    const present = sides.filter((x) => x.side.count > 0);
    const costs = present.map((x) => x.side.minCost ?? 0);
    const cheapest = costs.length ? Math.min(...costs) : null;
    return { g, sides, presentCount: present.length, cheapest, spread: costs.length ? Math.max(...costs) - Math.min(...costs) : 0 };
  });
  const multi = rows.filter((r) => r.presentCount >= 2);
  const { page: pg, pages } = pageNum(page, multi.length);
  const multiPage = multi.slice((pg - 1) * ADMIN_PER, pg * ADMIN_PER);
  const pageHref = (n: number) => (n > 1 ? `/admin/compare?page=${n}` : "/admin/compare");
  const allFour = rows.filter((r) => r.presentCount === SOURCES.length).length;
  const onlyCounts = SOURCES.map((s) => ({
    ...s,
    only: rows.filter((r) => r.presentCount === 1 && r.sides.find((x) => x.code === s.code)?.side.count).length,
  }));

  return (
    <div>
      <Top title="So sánh giá các nguồn" />
      <Msg msg={msg} err={err} />
      <div className="stat-grid">
        <div className="stat-card"><span className="stat-ico"><b style={{ fontSize: 17 }}>4</b></span><b>{allFour}</b><span>Game có ở cả 4 nguồn</span></div>
        <div className="stat-card"><span className="stat-ico"><b style={{ fontSize: 17 }}>≥2</b></span><b>{multi.length}</b><span>Game có từ 2 nguồn trở lên</span></div>
        {onlyCounts.map((s) => (
          <div className="stat-card" key={s.code}><span className="stat-ico"><b style={{ fontSize: 17 }}>{s.letter}</b></span><b>{s.only}</b><span>Game chỉ có ở {s.label}</span></div>
        ))}
      </div>
      <div className="admin-card">
        <h2>Game có từ 2 nguồn trở lên</h2>
        <p className="muted" style={{ marginBottom: 12 }}>So giá vốn rẻ nhất của từng nguồn theo từng game. Hệ thống TỰ bán theo nguồn giá gốc thấp nhất (gói nạp Login ưu tiên Eris), nguồn lỗi thì tự lùi sang nguồn rẻ tiếp theo — trừ chế độ Chỉ một nguồn. Game nhiều nguồn hiện phía khách TỰ ĐỘNG, không cần duyệt.</p>
        <div className="table-wrap">
          <table style={{ minWidth: 1460 }}>
            <colgroup>
              <col style={{ width: 220 }} /><col style={{ width: 180 }} /><col style={{ width: 180 }} /><col style={{ width: 180 }} /><col style={{ width: 180 }} />
              <col style={{ width: 95 }} /><col style={{ width: 195 }} /><col style={{ width: 150 }} /><col />
            </colgroup>
            <thead><tr><th>Game</th>{SOURCES.map((s) => <th key={s.code}>{s.label}</th>)}<th>Chênh lệch</th><th>Chế độ nguồn</th><th>Trạng thái</th><th></th></tr></thead>
            <tbody>
              {multiPage.map(({ g, sides, cheapest, spread }) => (
                <tr key={g.id}>
                  <td style={{ whiteSpace: "normal" }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <img src={g.cover} alt="" style={{ width: 38, height: 38, borderRadius: 9, objectFit: "cover", border: "1px solid var(--aline)", flex: "none" }} />
                      <Link href={`/admin/games/${g.id}`} style={{ fontWeight: 600, color: "var(--aink)", whiteSpace: "normal", lineHeight: 1.35 }}>{g.name}</Link>
                    </span>
                  </td>
                  {sides.map(({ code, side: sd }) => (
                    <td key={code}>
                      {sd.count === 0 ? <span className="muted">—</span> : (
                        <>
                          <b>{fmtUSD(sd.minCost ?? 0)}</b> <span className="muted">· {sd.count} gói</span>
                          {cheapest !== null && sd.minCost === cheapest && <span className="badge green" style={{ marginLeft: 8 }}>Giá gốc rẻ hơn</span>}
                        </>
                      )}
                    </td>
                  ))}
                  <td>{spread === 0 ? <span className="muted">Ngang nhau</span> : <b>{fmtUSD(spread)}</b>}</td>
                  <CompareControls gameId={g.id} initialPriority={g.priority} initialApproved={g.compareApproved} />
                  <td><Link className="btn btn-ghost btn-sm" href={`/admin/games/${g.id}/packages`}>Xem gói</Link></td>
                </tr>
              ))}
              {!multi.length && <tr><td colSpan={9} className="muted">Chưa có game nào có gói ở từ 2 nguồn trở lên. Đồng bộ các nguồn ở trang Nhà cung cấp rồi quay lại đây.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pager page={pg} pages={pages} href={pageHref} />
      </div>
    </div>
  );
}
