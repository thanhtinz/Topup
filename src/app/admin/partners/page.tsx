import { prisma } from "@/lib/db";
import { Top, Msg } from "../ui";
import { saveBrandPartnerAction, toggleBrandPartnerAction, deleteBrandPartnerAction } from "../actions";
import { parseSocials } from "@/lib/brand-partners";
import SocialsEditor from "./SocialsEditor";

export const dynamic = "force-dynamic";

function PartnerForm({ partner }: { partner?: { id: number; name: string; logoUrl: string; description: string; sortOrder: number; active: boolean; socialsJson: string } }) {
  const socials = parseSocials(partner?.socialsJson);
  return (
    <form action={saveBrandPartnerAction} style={{ display: "grid", gap: 12 }}>
      <input type="hidden" name="id" value={partner?.id ?? 0} />
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <div className="field" style={{ flex: 2, minWidth: 220 }}>
          <label>Tên đối tác</label>
          <input name="name" required defaultValue={partner?.name ?? ""} placeholder="VD: VNG, Garena, một kênh streamer…" />
        </div>
        <div className="field" style={{ width: 130 }}>
          <label>Thứ tự</label>
          <input name="sortOrder" type="number" defaultValue={partner?.sortOrder ?? 0} />
        </div>
        <div className="field" style={{ width: 180 }}>
          <label>Hiển thị</label>
          <select name="active" defaultValue={partner?.active === false ? "0" : "1"}>
            <option value="1">Hiện trên trang chủ</option>
            <option value="0">Ẩn</option>
          </select>
        </div>
      </div>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
        <div className="field">
          <label>Logo (tải ảnh lên)</label>
          <input name="logoFile" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif" />
        </div>
        <div className="field" style={{ flex: 1, minWidth: 220 }}>
          <label>hoặc đường dẫn logo</label>
          <input name="logoUrl" defaultValue={partner?.logoUrl ?? ""} placeholder="/uploads/… hoặc https://…" />
        </div>
        {partner?.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={partner.logoUrl} alt={partner.name} style={{ width: 52, height: 52, objectFit: "contain", borderRadius: 10, background: "#f6f6f6" }} />
        ) : null}
      </div>
      <div className="field">
        <label>Thông tin đối tác (hiện trong bảng khi khách bấm vào)</label>
        <textarea name="description" rows={3} defaultValue={partner?.description ?? ""} placeholder="Giới thiệu ngắn về đối tác…" />
      </div>
      <div className="field">
        <label>Các kênh mạng xã hội</label>
        <SocialsEditor initial={socials} />
      </div>
      <div>
        <button className="btn btn-primary" type="submit">{partner ? "Lưu đối tác" : "Thêm đối tác"}</button>
      </div>
    </form>
  );
}

export default async function AdminPartners({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { msg, err } = await searchParams;
  const partners = await prisma.brandPartner.findMany({ orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
  return (
    <div>
      <Top title="Đối tác" />
      <Msg msg={msg} err={err} />
      <p style={{ color: "var(--muted, #777)", marginTop: -6 }}>
        Đối tác ở đây chỉ để trình diễn trên trang chủ: logo và tên chạy ngang trong mục “Đối tác của BNT Game”, khách bấm vào sẽ thấy thông tin và các kênh mạng xã hội. Không có hoa hồng hay thanh toán nào gắn với mục này.
      </p>
      <div className="admin-card">
        <h2>Thêm đối tác mới</h2>
        <PartnerForm />
      </div>
      {partners.map((p) => (
        <div className="admin-card" key={p.id}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h2 style={{ margin: 0 }}>{p.name}</h2>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span className={`badge ${p.active ? "green" : "gray"}`}>{p.active ? "Đang hiện" : "Đang ẩn"}</span>
              <form action={toggleBrandPartnerAction} className="inline-form">
                <input type="hidden" name="id" value={p.id} />
                <button className="btn btn-ghost btn-sm" type="submit">{p.active ? "Ẩn" : "Hiện"}</button>
              </form>
              <form action={deleteBrandPartnerAction} className="inline-form">
                <input type="hidden" name="id" value={p.id} />
                <button className="btn btn-ghost btn-sm" type="submit">Xoá</button>
              </form>
            </div>
          </div>
          <div style={{ height: 10 }} />
          <PartnerForm partner={p} />
        </div>
      ))}
      {partners.length === 0 && (
        <div className="admin-card">
          <p style={{ margin: 0 }}>Chưa có đối tác nào — mục đối tác trên trang chủ sẽ tự hiện khi có ít nhất một đối tác đang bật hiển thị.</p>
        </div>
      )}
    </div>
  );
}
