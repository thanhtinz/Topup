import Link from "next/link";
import { prisma } from "@/lib/db";
import { fmtUSD } from "@/lib/money";
import { Top } from "./ui";

export const dynamic = "force-dynamic";

const STATUS_BADGE: Record<string, string> = {
  DELIVERED: "green", PARTIAL: "amber", PROCESSING: "blue", PENDING: "amber", FAILED: "red", REFUNDED: "gray", CANCELLED: "gray",
};
const REV = ["DELIVERED", "PARTIAL", "PROCESSING"] as const;
const THUMB_COLORS = ["#405189", "#0AB39C", "#D9232E", "#7C5CFC", "#F79009", "#12B76A"];

type Bucket = { label: string; value: number };

function dayBuckets(orders: { totalCents: number; createdAt: Date }[], start: Date, days: number): Bucket[] {
  const out: Bucket[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    out.push({ label: String(d.getDate()), value: 0 });
  }
  for (const o of orders) {
    const idx = Math.floor((new Date(o.createdAt.getFullYear(), o.createdAt.getMonth(), o.createdAt.getDate()).getTime() - new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime()) / 86400000);
    if (idx >= 0 && idx < days) out[idx].value += o.totalCents;
  }
  return out;
}

function monthBuckets(orders: { totalCents: number; createdAt: Date }[], monthsBack: number): Bucket[] {
  const now = new Date();
  const out: Bucket[] = [];
  const keys: string[] = [];
  for (let i = monthsBack - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push(`${d.getFullYear()}-${d.getMonth()}`);
    out.push({ label: `T${d.getMonth() + 1}`, value: 0 });
  }
  for (const o of orders) {
    const idx = keys.indexOf(`${o.createdAt.getFullYear()}-${o.createdAt.getMonth()}`);
    if (idx >= 0) out[idx].value += o.totalCents;
  }
  return out;
}

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const { r } = await searchParams;
  const range = r === "prev" || r === "6m" || r === "1y" ? r : "month";
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const sevenDaysAgo = new Date(now.getTime() - 7 * 86400000);

  // Khoảng biểu đồ doanh thu
  let chartStart: Date; let chartEnd: Date; let chartMode: "days-current" | "days-prev" | "months6" | "months12" = "days-current";
  if (range === "prev") { chartStart = new Date(now.getFullYear(), now.getMonth() - 1, 1); chartEnd = new Date(now.getFullYear(), now.getMonth(), 1); chartMode = "days-prev"; }
  else if (range === "6m") { chartStart = new Date(now.getFullYear(), now.getMonth() - 5, 1); chartEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1); chartMode = "months6"; }
  else if (range === "1y") { chartStart = new Date(now.getFullYear(), now.getMonth() - 11, 1); chartEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1); chartMode = "months12"; }
  else { chartStart = new Date(now.getFullYear(), now.getMonth(), 1); chartEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1); }

  const [games, users, depositsPending, processingOrders, revenueToday, revenueTotal, ordersToday, ordersTotal, newUsers, depositsToday, chartOrders, topGames, recentOrders, recentUsers] = await Promise.all([
    prisma.game.count({ where: { active: true } }),
    prisma.user.count({ where: { role: "CUSTOMER" } }),
    prisma.depositRequest.count({ where: { status: "PENDING" } }),
    prisma.order.count({ where: { status: { in: ["PROCESSING", "PARTIAL"] } } }),
    prisma.order.aggregate({ _sum: { totalCents: true }, where: { status: { in: [...REV] }, createdAt: { gte: startToday } } }),
    prisma.order.aggregate({ _sum: { totalCents: true }, where: { status: { in: [...REV] } } }),
    prisma.order.count({ where: { createdAt: { gte: startToday } } }),
    prisma.order.count(),
    prisma.user.count({ where: { role: "CUSTOMER", createdAt: { gte: sevenDaysAgo } } }),
    prisma.depositRequest.aggregate({ _sum: { amountCents: true }, where: { status: "APPROVED", decidedAt: { gte: startToday } } }),
    prisma.order.findMany({ where: { status: { in: [...REV] }, createdAt: { gte: chartStart, lt: chartEnd } }, select: { totalCents: true, createdAt: true } }),
    prisma.game.findMany({ orderBy: { soldCount: "desc" }, take: 5, select: { id: true, name: true, slug: true, cover: true, soldCount: true } }),
    prisma.order.findMany({ include: { game: { select: { name: true } }, user: { select: { email: true } } }, orderBy: { createdAt: "desc" }, take: 6 }),
    prisma.user.findMany({ where: { role: "CUSTOMER" }, orderBy: { createdAt: "desc" }, take: 6, select: { id: true, name: true, email: true, role: true, createdAt: true } }),
  ]);

  let buckets: Bucket[];
  if (chartMode === "days-current") buckets = dayBuckets(chartOrders, chartStart, new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate());
  else if (chartMode === "days-prev") buckets = dayBuckets(chartOrders, chartStart, new Date(chartStart.getFullYear(), chartStart.getMonth() + 1, 0).getDate());
  else buckets = monthBuckets(chartOrders, chartMode === "months6" ? 6 : 12);
  const chartMax = Math.max(0, ...buckets.map((b) => b.value));
  const chartTotal = buckets.reduce((s, b) => s + b.value, 0);

  const stats = [
    { label: "Doanh thu hôm nay", value: fmtUSD(revenueToday._sum.totalCents ?? 0), note: <>Tổng doanh thu <b>{fmtUSD(revenueTotal._sum.totalCents ?? 0)}</b></> },
    { label: "Đơn hàng hôm nay", value: String(ordersToday), note: <>Tổng <b>{ordersTotal.toLocaleString("vi-VN")}</b> đơn từ trước tới nay</> },
    { label: "Thành viên mới", value: String(newUsers), note: "Trong 7 ngày gần nhất" },
    { label: "Số tiền nạp hôm nay", value: fmtUSD(depositsToday._sum?.amountCents ?? 0), note: depositsPending > 0 ? <><b>{depositsPending}</b> lệnh đang chờ duyệt</> : "Không có lệnh chờ duyệt" },
  ];
  const pills = [
    { key: "month", label: "Tháng này" },
    { key: "prev", label: "Tháng trước" },
    { key: "6m", label: "6 tháng" },
    { key: "1y", label: "1 năm" },
  ] as const;

  return (
    <div>
      <Top title="Bảng điều khiển" />
      <div className="stat-grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))" }}>
        {stats.map((s) => (
          <div className="stat-card" key={s.label}>
            <span className="stat-label">{s.label}</span>
            <span className="stat-value">{s.value}</span>
            <p className="stat-note">{s.note}</p>
          </div>
        ))}
      </div>

      <div className="admin-card">
        <div className="card-head">
          <h2 style={{ margin: 0 }}>Thống kê doanh thu</h2>
          <div className="period-pills">
            {pills.map((p) => (
              <Link key={p.key} href={p.key === "month" ? "/admin" : `/admin?r=${p.key}`} className={range === p.key ? "on" : undefined}>{p.label}</Link>
            ))}
          </div>
        </div>
        {chartMax <= 0 ? (
          <div className="chart-empty">Chưa có dữ liệu doanh thu trong kỳ này — biểu đồ sẽ hiển thị khi có đơn hàng.</div>
        ) : (
          <>
            <div className="chart-bars">
              {buckets.map((b, i) => (
                <div className="chart-col" key={i} title={`${b.label}: ${fmtUSD(b.value)}`}>
                  <div className="chart-bar" style={{ height: `${Math.max(2, Math.round((b.value / chartMax) * 100))}%` }} />
                  <span className="chart-lab">{b.label}</span>
                </div>
              ))}
            </div>
            <p className="stat-note" style={{ marginTop: 10 }}>Tổng kỳ: <b>{fmtUSD(chartTotal)}</b> — chỉ tính đơn đã giao, giao một phần và đang xử lý.</p>
          </>
        )}
      </div>

      <div className="dash-grid2">
        <div className="admin-card">
          <h2>Top game bán chạy</h2>
          {topGames.length === 0 ? <p className="muted" style={{ margin: 0 }}>Chưa có game nào.</p> : (
            <ul className="top-list">
              {topGames.map((g, i) => (
                <li key={g.id}>
                  {g.cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="top-thumb" src={g.cover} alt={g.name} />
                  ) : (
                    <span className="top-thumb-letter" style={{ background: THUMB_COLORS[i % THUMB_COLORS.length] }}>{g.name.slice(0, 2).toUpperCase()}</span>
                  )}
                  <span className="top-name">{g.name}</span>
                  <span className="top-chip">{g.soldCount.toLocaleString("vi-VN")} đã bán</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="admin-card">
          <h2>Lối tắt</h2>
          <div className="quick-grid">
            <Link className="quick-item" href="/admin/games"><b>{games}</b><span>Game đang bán</span><em>Quản lý game</em></Link>
            <Link className="quick-item" href="/admin/users"><b>{users.toLocaleString("vi-VN")}</b><span>Khách hàng</span><em>Xem chi tiết</em></Link>
            <Link className="quick-item" href="/admin/orders"><b>{processingOrders}</b><span>Đơn đang xử lý</span><em>Xem chi tiết</em></Link>
            <Link className="quick-item" href="/admin/deposits"><b>{depositsPending}</b><span>Lệnh nạp chờ duyệt</span><em>Duyệt ngay</em></Link>
          </div>
        </div>
      </div>

      <div className="dash-grid2">
        <div className="admin-card">
          <h2>Đơn hàng gần đây</h2>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Mã</th><th>Khách hàng</th><th>Tổng tiền</th><th>Trạng thái</th><th>Thời gian</th></tr></thead>
              <tbody>
                {recentOrders.map((o) => (
                  <tr key={o.id}>
                    <td><b>{o.code}</b></td>
                    <td>{o.user.email}</td>
                    <td>{fmtUSD(o.totalCents)}</td>
                    <td><span className={`badge ${STATUS_BADGE[o.status] ?? ""}`}>{o.status}</span></td>
                    <td>{o.createdAt.toLocaleString("vi-VN")}</td>
                  </tr>
                ))}
                {!recentOrders.length && <tr><td colSpan={5} className="muted">Chưa có đơn hàng nào.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
        <div className="admin-card">
          <h2>Thành viên mới nhất</h2>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Thành viên</th><th>Email</th><th>Ngày đăng ký</th></tr></thead>
              <tbody>
                {recentUsers.map((u) => (
                  <tr key={u.id}>
                    <td><b>{u.name}</b></td>
                    <td>{u.email}</td>
                    <td>{u.createdAt.toLocaleString("vi-VN")}</td>
                  </tr>
                ))}
                {!recentUsers.length && <tr><td colSpan={3} className="muted">Chưa có thành viên nào.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
