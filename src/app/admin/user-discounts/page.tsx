import { prisma } from "@/lib/db";
import { Top, Msg, Pager, ADMIN_PER, pageNum } from "../ui";
import { saveUserDiscountAction, toggleUserDiscountAction, deleteUserDiscountAction } from "../actions";
import GameScopePicker from "./GameScopePicker";

export const dynamic = "force-dynamic";

function fmtDate(d: Date | null): string {
  if (!d) return "Không hạn";
  return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export default async function AdminUserDiscounts({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string; page?: string }> }) {
  const { msg, err, page } = await searchParams;
  const total = await prisma.userDiscount.count();
  const { page: pg, pages } = pageNum(page, total);
  const [rows, games] = await Promise.all([
    prisma.userDiscount.findMany({
      orderBy: [{ userId: "asc" }, { gameId: "asc" }],
      include: { user: { select: { email: true, name: true } }, game: { select: { name: true } } },
      skip: (pg - 1) * ADMIN_PER,
      take: ADMIN_PER,
    }),
    prisma.game.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const pageHref = (n: number) => (n > 1 ? `/admin/user-discounts?page=${n}` : "/admin/user-discounts");
  const now = new Date();
  return (
    <div>
      <Top title="Giảm giá theo khách" />
      <Msg msg={msg} err={err} />
      <p style={{ color: "var(--muted, #777)", marginTop: -6 }}>
        Cấp % giảm riêng cho từng khách: áp dụng cho một game cụ thể hoặc toàn site. Khi khách có nhiều dòng khớp nhau, hệ thống lấy % cao nhất (không cộng dồn với nhau); giảm riêng vẫn cộng dồn theo lớp với VIP và mã giảm giá như bình thường. Cấp lại cho cùng khách + cùng phạm vi sẽ ghi đè dòng cũ.
      </p>
      <div className="admin-card">
        <h2>Cấp giảm giá</h2>
        <form action={saveUserDiscountAction} style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <div className="field" style={{ flex: 2, minWidth: 240 }}>
              <label>Email hoặc ID khách</label>
              <input name="userRef" required placeholder="vd: khach@example.com hoặc 123" />
            </div>
            <div className="field" style={{ flex: 2, minWidth: 220 }}>
              <label>Phạm vi áp dụng</label>
              <GameScopePicker games={games} />
            </div>
            <div className="field" style={{ width: 130 }}>
              <label>% giảm (1–90)</label>
              <input name="percent" type="number" min={1} max={90} required placeholder="10" />
            </div>
            <div className="field" style={{ width: 170 }}>
              <label>Hết hạn (tuỳ chọn)</label>
              <input name="expiresAt" type="date" />
            </div>
          </div>
          <div className="field">
            <label>Ghi chú (chỉ admin thấy)</label>
            <input name="note" placeholder="vd: khách VIP thân thiết, ưu đãi sự kiện…" />
          </div>
          <div>
            <button className="btn btn-primary" type="submit">Cấp giảm giá</button>
          </div>
        </form>
      </div>
      <div className="admin-card">
        <h2>Đang cấp ({rows.length})</h2>
        {rows.length === 0 ? (
          <p style={{ margin: 0 }}>Chưa có khách nào được cấp giảm giá riêng.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Khách</th>
                  <th>Phạm vi</th>
                  <th>Giảm</th>
                  <th>Ghi chú</th>
                  <th>Hết hạn</th>
                  <th>Trạng thái</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const expired = r.expiresAt !== null && r.expiresAt <= now;
                  return (
                    <tr key={r.id}>
                      <td>
                        <b>{r.user.name}</b>
                        <br />
                        <span style={{ opacity: 0.7 }}>{r.user.email}</span>
                      </td>
                      <td>{r.game ? r.game.name : "Toàn site"}</td>
                      <td><b>{r.percent}%</b></td>
                      <td>{r.note || "—"}</td>
                      <td>{fmtDate(r.expiresAt)}</td>
                      <td>
                        {!r.active ? <span className="badge gray">Đang tắt</span> : expired ? <span className="badge red">Hết hạn</span> : <span className="badge green">Đang áp dụng</span>}
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 6 }}>
                          <form action={toggleUserDiscountAction} className="inline-form">
                            <input type="hidden" name="id" value={r.id} />
                            <button className="btn btn-ghost btn-sm" type="submit">{r.active ? "Tắt" : "Bật"}</button>
                          </form>
                          <form action={deleteUserDiscountAction} className="inline-form">
                            <input type="hidden" name="id" value={r.id} />
                            <button className="btn btn-ghost btn-sm" type="submit">Xoá</button>
                          </form>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={pg} pages={pages} href={pageHref} />
      </div>
    </div>
  );
}
