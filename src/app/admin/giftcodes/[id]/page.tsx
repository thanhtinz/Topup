import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { Top, Msg } from "../../ui";
import { toggleGiftCodeHiddenAction, deleteGiftCodeAction } from "../../actions";

export const dynamic = "force-dynamic";

export default async function AdminGiftcodeGamePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const game = await prisma.giftCodeGame.findUnique({
    where: { id: parseInt(id, 10) || 0 },
    include: { codes: { orderBy: [{ status: "asc" }, { firstSeenAt: "desc" }] } },
  });
  if (!game) notFound();
  const fmt = (d: Date | null) => (d ? d.toLocaleString("vi-VN") : "—");

  return (
    <>
      <Top title={`Giftcode — ${game.name}`} />
      <Msg msg={sp.msg} err={sp.err} />
      <p style={{ marginBottom: 12 }}><Link href="/admin/giftcodes">← Tất cả game giftcode</Link></p>
      <div className="admin-card" style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 22, flexWrap: "wrap" }}>
          <div><div className="stat-label">Slug</div><div>{game.slug}</div></div>
          <div><div className="stat-label">Nền tảng</div><div>{game.platform || "—"}</div></div>
          <div><div className="stat-label">Nhà phát hành</div><div>{game.publisher || "—"}</div></div>
          <div><div className="stat-label">Đồng bộ lần cuối</div><div>{fmt(game.lastSyncAt)}</div></div>
          <div><div className="stat-label">Nguồn</div><div><a href={game.sourceUrl} target="_blank" rel="noreferrer">RallyCodes</a></div></div>
        </div>
        {game.redeemGuide ? <p className="muted" style={{ marginTop: 10 }}><b>Cách nhập code:</b> {game.redeemGuide}</p> : null}
      </div>
      <div className="admin-card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Mã</th><th>Trạng thái</th><th>Thấy lần đầu</th><th>Thấy lần cuối</th><th>Hiển thị</th><th></th></tr>
            </thead>
            <tbody>
              {game.codes.map((c) => (
                <tr key={c.id}>
                  <td><code style={{ fontWeight: 700 }}>{c.code}</code></td>
                  <td>{c.status === "ACTIVE" ? <span className="badge">Hoạt động</span> : <span className="badge">Hết hạn</span>}</td>
                  <td>{fmt(c.firstSeenAt)}</td>
                  <td>{fmt(c.lastSeenAt)}</td>
                  <td>{c.hidden ? "Đang ẩn" : "Đang hiện"}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <form action={toggleGiftCodeHiddenAction} style={{ display: "inline" }}>
                      <input type="hidden" name="id" value={c.id} />
                      <button className="btn btn-outline" type="submit">{c.hidden ? "Hiện mã" : "Ẩn mã"}</button>
                    </form>
                    <form action={deleteGiftCodeAction} style={{ display: "inline" }}>
                      <input type="hidden" name="id" value={c.id} />
                      <button className="btn btn-danger" type="submit">Xoá</button>
                    </form>
                  </td>
                </tr>
              ))}
              {game.codes.length === 0 && <tr><td colSpan={6} className="muted">Chưa có mã nào.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
