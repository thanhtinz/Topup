import Link from "next/link";
import { prisma } from "@/lib/db";
import { Top, Msg, Pager, pageNum, ADMIN_PER } from "../ui";
import { toggleGiftCodeGameAction } from "../actions";
import { readGiftcodeSyncState } from "@/lib/giftcodes";
import GcSyncButton from "./GcSyncButton";

export const dynamic = "force-dynamic";

export default async function AdminGiftcodesPage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string; page?: string; q?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const where = q ? { name: { contains: q, mode: "insensitive" as const } } : {};
  const total = await prisma.giftCodeGame.count({ where });
  const { page, pages } = pageNum(sp.page, total);
  const [games, totalGames, activeCodes, expiredCodes, syncState] = await Promise.all([
    prisma.giftCodeGame.findMany({
      where,
      orderBy: [{ lastSyncAt: "desc" }],
      skip: (page - 1) * ADMIN_PER,
      take: ADMIN_PER,
      include: { _count: { select: { codes: true } } },
    }),
    prisma.giftCodeGame.count(),
    prisma.giftCode.count({ where: { status: "ACTIVE" } }),
    prisma.giftCode.count({ where: { status: "EXPIRED" } }),
    readGiftcodeSyncState(),
  ]);
  const activeByGame = await prisma.giftCode.groupBy({ by: ["gameId"], where: { status: "ACTIVE" }, _count: { _all: true } });
  const activeMap = new Map(activeByGame.map((r) => [r.gameId, r._count._all]));
  const fmt = (d: Date | null) => (d ? d.toLocaleString("vi-VN") : "—");

  return (
    <>
      <Top title="Giftcode game (RallyCodes)" />
      <Msg msg={sp.msg} err={sp.err} />
      <div className="admin-card" style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 22, flexWrap: "wrap", alignItems: "center" }}>
          <div><div className="stat-label">Game đã nhập</div><div className="stat-value">{totalGames}</div></div>
          <div><div className="stat-label">Mã đang hoạt động</div><div className="stat-value">{activeCodes}</div></div>
          <div><div className="stat-label">Mã hết hạn</div><div className="stat-value">{expiredCodes}</div></div>
          <div style={{ marginLeft: "auto" }}><GcSyncButton initial={syncState} /></div>
        </div>
        <p className="muted" style={{ marginTop: 10, fontSize: 13 }}>
          Hệ thống tự đồng bộ theo lịch chung mỗi giờ (mỗi lượt 40 trang, ưu tiên game chưa có rồi tới game lâu chưa cập nhật). Game chỉ được đăng khi có ít nhất 1 mã đang hoạt động; mã biến mất khỏi nguồn sẽ tự chuyển hết hạn.
        </p>
        <form method="get" style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <input name="q" defaultValue={q} placeholder="Tìm game…" style={{ maxWidth: 320 }} />
          <button className="btn btn-outline" type="submit">Tìm</button>
        </form>
      </div>
      <div className="admin-card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Game</th><th>Nền tảng</th><th>Mã hoạt động / tổng</th><th>Nguồn cập nhật</th><th>Đồng bộ lần cuối</th><th>Trạng thái</th><th></th></tr>
            </thead>
            <tbody>
              {games.map((g) => (
                <tr key={g.id}>
                  <td><Link href={`/admin/giftcodes/${g.id}`}><b>{g.name}</b></Link><div className="muted" style={{ fontSize: 12 }}>{g.slug}</div></td>
                  <td>{g.platform || "—"}</td>
                  <td>{activeMap.get(g.id) ?? 0} / {g._count.codes}</td>
                  <td>{fmt(g.sourceUpdatedAt)}</td>
                  <td>{fmt(g.lastSyncAt)}</td>
                  <td>{g.active ? <span className="badge">Đang hiện</span> : <span className="badge">Đã tắt</span>}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <form action={toggleGiftCodeGameAction} style={{ display: "inline" }}>
                      <input type="hidden" name="id" value={g.id} />
                      <button className="btn btn-outline" type="submit">{g.active ? "Tắt" : "Bật"}</button>
                    </form>
                  </td>
                </tr>
              ))}
              {games.length === 0 && <tr><td colSpan={7} className="muted">Chưa có game nào — bấm Đồng bộ ngay để nhập đợt đầu.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pager page={page} pages={pages} href={(n) => `/admin/giftcodes?page=${n}${q ? `&q=${encodeURIComponent(q)}` : ""}`} />
      </div>
    </>
  );
}
