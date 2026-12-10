import { prisma } from "@/lib/db";
import { fmtUSD } from "@/lib/money";
import { Top, Msg, Pager, pageNum, ADMIN_PER } from "../ui";
import { adminCancelGiftAction, saveSettingsAction } from "../actions";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

const LINK_STATUS_VI: Record<string, string> = {
  UNCLAIMED: "Chưa nhận",
  CLAIMING: "Đang nhận",
  CLAIMED: "Đã nhận",
  EXPIRED: "Hết hạn (đã hoàn)",
  CANCELLED: "Đã huỷ (đã hoàn)",
};

const STATUS_VI: Record<string, string> = {
  PENDING: "Đang chờ gửi",
  SENDING: "Đang gửi",
  SENT: "Đã gửi",
  FAILED: "Gửi thất bại",
  CANCELLED: "Đã huỷ",
};

export default async function AdminGiftsPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string; page?: string }>;
}) {
  const { msg, err, page: pageRaw } = await searchParams;
  const s = await getSettings();
  const [total, pending, sent, failed, linkTotal, linkUnclaimed, linkClaimed, claimedSum, heldSum, refundedSum] = await Promise.all([
    prisma.scheduledGift.count(),
    prisma.scheduledGift.count({ where: { status: "PENDING" } }),
    prisma.scheduledGift.count({ where: { status: "SENT" } }),
    prisma.scheduledGift.count({ where: { status: "FAILED" } }),
    prisma.giftLink.count(),
    prisma.giftLink.count({ where: { status: "UNCLAIMED" } }),
    prisma.giftLink.count({ where: { status: "CLAIMED" } }),
    prisma.giftLink.aggregate({ where: { status: "CLAIMED" }, _sum: { priceCents: true } }),
    prisma.giftLink.aggregate({ where: { status: { in: ["UNCLAIMED", "CLAIMING"] } }, _sum: { priceCents: true } }),
    prisma.giftLink.aggregate({ where: { status: { in: ["EXPIRED", "CANCELLED"] } }, _sum: { priceCents: true } }),
  ]);
  const links = await prisma.giftLink.findMany({
    orderBy: { createdAt: "desc" },
    take: ADMIN_PER,
    include: {
      user: { select: { email: true } },
      package: { select: { name: true, game: { select: { name: true } } } },
    },
  });
  const { page, pages } = pageNum(pageRaw, total);
  const gifts = await prisma.scheduledGift.findMany({
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * ADMIN_PER,
    take: ADMIN_PER,
    include: {
      user: { select: { email: true } },
      package: { select: { name: true, priceCents: true, game: { select: { name: true } } } },
    },
  });

  return (
    <div>
      <Top title="Quà tặng" />
      <Msg msg={msg} err={err} />
      <form action={saveSettingsAction} className="admin-card" style={{ marginBottom: 16 }}>
        <input type="hidden" name="_path" value="/admin/gifts" />
        <input type="hidden" name="_checkboxes" value="module_gifts" />
        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", alignItems: "end" }}>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 700 }}>
            <input type="checkbox" name="module_gifts" value="1" defaultChecked={s.module_gifts !== "0"} />
            Bật tính năng tặng quà
          </label>
          <div className="field" style={{ margin: 0 }}>
            <label htmlFor="gift_expiry_days">Hạn nhận quà (ngày)</label>
            <input id="gift_expiry_days" name="gift_expiry_days" type="number" min={1} max={365} defaultValue={s.gift_expiry_days ?? "30"} style={{ width: 120 }} />
          </div>
          <div className="field" style={{ margin: 0 }}>
            <label htmlFor="gift_max_claim_attempts">Số lần thử nhận tối đa</label>
            <input id="gift_max_claim_attempts" name="gift_max_claim_attempts" type="number" min={1} max={20} defaultValue={s.gift_max_claim_attempts ?? "5"} style={{ width: 140 }} />
          </div>
          <button type="submit" className="btn btn-primary">Lưu cấu hình</button>
        </div>
      </form>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 14, marginBottom: 16 }}>
        {[
          ["Link quà đã tạo", String(linkTotal)],
          ["Đã nhận", `${linkClaimed} · ${fmtUSD(claimedSum._sum.priceCents ?? 0)}`],
          ["Chưa nhận (đang giữ)", `${linkUnclaimed} · ${fmtUSD(heldSum._sum.priceCents ?? 0)}`],
          ["Đã hoàn tiền", fmtUSD(refundedSum._sum.priceCents ?? 0)],
          ["Quà hẹn giờ cũ", `${total} · chờ ${pending} · gửi ${sent} · lỗi ${failed}`],
        ].map(([k, v]) => (
          <section key={k} className="admin-card" style={{ margin: 0 }}>
            <div className="muted" style={{ fontSize: 13 }}>{k}</div>
            <b style={{ fontSize: 20 }}>{v}</b>
          </section>
        ))}
      </div>
      <section className="admin-card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Khách mua</th>
                <th>Người nhận</th>
                <th>Gói quà</th>
                <th>Mẫu</th>
                <th>Đã trả</th>
                <th>Hết hạn</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {links.map((g) => (
                <tr key={g.id}>
                  <td>{g.id}</td>
                  <td>{g.user.email}</td>
                  <td>{g.recipientName || "—"}</td>
                  <td>{g.package.name} <span className="muted">({g.package.game.name})</span></td>
                  <td>{g.template}</td>
                  <td>{fmtUSD(g.priceCents)}</td>
                  <td>{g.expiresAt.toLocaleDateString("vi-VN")}</td>
                  <td><span className="badge">{LINK_STATUS_VI[g.status] ?? g.status}</span></td>
                </tr>
              ))}
              {links.length === 0 && (
                <tr><td colSpan={8} className="muted">Chưa có link quà tặng nào.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <section className="admin-card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Khách</th>
                <th>Người nhận</th>
                <th>Gói quà</th>
                <th>Giá</th>
                <th>Gửi lúc</th>
                <th>Trạng thái</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {gifts.map((g) => (
                <tr key={g.id}>
                  <td>{g.id}</td>
                  <td>{g.user.email}</td>
                  <td>{g.recipientName}</td>
                  <td>{g.package.name} <span className="muted">({g.package.game.name})</span></td>
                  <td>{fmtUSD(g.package.priceCents)}</td>
                  <td>{g.sendAt.toLocaleString("vi-VN")}</td>
                  <td>
                    <span className="badge">{STATUS_VI[g.status] ?? g.status}</span>
                    {g.errorNote && <div className="muted" style={{ fontSize: 12 }}>{g.errorNote}</div>}
                  </td>
                  <td>
                    {g.status === "PENDING" && (
                      <form action={adminCancelGiftAction}>
                        <input type="hidden" name="id" value={g.id} />
                        <button type="submit" className="btn btn-danger btn-sm">Huỷ</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
              {gifts.length === 0 && (
                <tr><td colSpan={8} className="muted">Chưa có quà nào.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <Pager page={page} pages={pages} href={(p) => `/admin/gifts?page=${p}`} />
      </section>
    </div>
  );
}
