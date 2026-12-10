import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { fmtUSD } from "@/lib/money";
import { Top, Msg } from "../ui";
import { saveAchievementAction, toggleAchievementAction, deleteAchievementAction } from "../actions";

export const dynamic = "force-dynamic";

const METRIC_LABEL: Record<string, string> = { ORDERS: "Số đơn đã thanh toán", SPENT: "Tổng tiền đã chi", GAMES: "Số game đã nạp" };

export default async function AdminAchievementsPage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string; edit?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const [list, counts] = await Promise.all([
    prisma.achievement.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] }),
    prisma.userAchievement.groupBy({ by: ["achievementId"], _count: { _all: true } }),
  ]);
  const unlockMap = new Map(counts.map((c) => [c.achievementId, c._count._all]));
  const editing = sp.edit ? list.find((a) => a.id === Number(sp.edit)) : undefined;

  return (
    <>
      <Top title="Huy hiệu thành tích" />
      <p className="muted" style={{ marginTop: -6 }}>Huy hiệu khách mở khoá theo hoạt động mua hàng. Ngưỡng SPENT nhập theo USD. Đạt ngưỡng là hệ tự trao + cộng điểm thưởng + gửi thông báo.</p>
      <Msg msg={sp.msg} err={sp.err} />

      <div className="admin-card">
        <h3 style={{ marginTop: 0 }}>{editing ? `Sửa huy hiệu: ${editing.nameVi}` : "Tạo huy hiệu mới"}</h3>
        <form action={saveAchievementAction} encType="multipart/form-data">
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 12 }}>
            {!editing && (
              <label className="field">Mã (không sửa được sau này)
                <input name="code" required placeholder="first-purchase" />
              </label>
            )}
            <label className="field">Tên (VI)
              <input name="nameVi" required defaultValue={editing?.nameVi ?? ""} />
            </label>
            <label className="field">Tên (EN)
              <input name="nameEn" defaultValue={editing?.nameEn ?? ""} />
            </label>
            <label className="field">Chỉ số
              <select name="metric" defaultValue={editing?.metric ?? "ORDERS"}>
                {Object.entries(METRIC_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className="field">Ngưỡng đạt (SPENT tính theo USD)
              <input name="threshold" type="number" min={1} required defaultValue={editing ? (editing.metric === "SPENT" ? editing.threshold / 100 : editing.threshold) : 1} />
            </label>
            <label className="field">Điểm thưởng khi mở khoá
              <input name="rewardPoints" type="number" min={0} defaultValue={editing?.rewardPoints ?? 0} />
            </label>
            <label className="field">Thứ tự
              <input name="sortOrder" type="number" defaultValue={editing?.sortOrder ?? 0} />
            </label>
            <label className="field">Ảnh huy hiệu (tải lên)
              <input name="iconFile" type="file" accept="image/*" />
            </label>
            <label className="field">hoặc URL ảnh
              <input name="iconUrl" defaultValue={editing?.iconUrl ?? ""} placeholder="/uploads/... hoặc https://" />
            </label>
          </div>
          <label className="field" style={{ marginTop: 12 }}>Mô tả (VI)
            <input name="descVi" defaultValue={editing?.descVi ?? ""} />
          </label>
          <label className="field">Mô tả (EN)
            <input name="descEn" defaultValue={editing?.descEn ?? ""} />
          </label>
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button className="btn btn-primary" type="submit">{editing ? "Lưu thay đổi" : "Tạo huy hiệu"}</button>
            {editing && <Link className="btn btn-ghost" href="/admin/achievements">Huỷ sửa</Link>}
          </div>
        </form>
      </div>

      <div className="admin-card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Huy hiệu</th><th>Chỉ số</th><th>Ngưỡng</th><th>Thưởng</th><th>Đã mở khoá</th><th>Trạng thái</th><th></th></tr>
            </thead>
            <tbody>
              {list.map((a) => (
                <tr key={a.id}>
                  <td>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}>
                      {a.iconUrl
                        ? <img src={a.iconUrl} alt="" style={{ width: 34, height: 34, borderRadius: "50%", objectFit: "cover" }} />
                        : <span style={{ width: 34, height: 34, borderRadius: "50%", background: "#B45309", color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 800 }}>{a.nameVi.slice(0, 1)}</span>}
                      <span><b>{a.nameVi}</b><br /><span className="muted">{a.code}</span></span>
                    </span>
                  </td>
                  <td>{METRIC_LABEL[a.metric] ?? a.metric}</td>
                  <td>{a.metric === "SPENT" ? fmtUSD(a.threshold) : a.threshold.toLocaleString("vi-VN")}</td>
                  <td>{a.rewardPoints} điểm</td>
                  <td>{unlockMap.get(a.id) ?? 0} khách</td>
                  <td><span className={a.active ? "badge green" : "badge gray"}>{a.active ? "Đang bật" : "Đã tắt"}</span></td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <Link className="btn btn-ghost" href={`/admin/achievements?edit=${a.id}`}>Sửa</Link>
                    <form action={toggleAchievementAction} style={{ display: "inline" }}>
                      <input type="hidden" name="id" value={a.id} />
                      <button className="btn btn-outline" type="submit">{a.active ? "Tắt" : "Bật"}</button>
                    </form>
                    <form action={deleteAchievementAction} style={{ display: "inline" }}>
                      <input type="hidden" name="id" value={a.id} />
                      <button className="btn btn-danger" type="submit">Xoá</button>
                    </form>
                  </td>
                </tr>
              ))}
              {list.length === 0 && <tr><td colSpan={7} className="muted">Chưa có huy hiệu nào.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
