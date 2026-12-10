import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { openSecret } from "@/lib/gateways";
import { Top, Msg } from "../ui";
import { saveSettingsAction } from "../actions";

export const dynamic = "force-dynamic";

function Actions() {
  return (
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 4 }}>
      <button className="btn btn-primary" type="submit">Lưu cấu hình</button>
    </div>
  );
}

export default async function AdminPayments({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { msg, err } = await searchParams;
  const s = await getSettings();
  const gateways = [
    {
      href: "/admin/payments/sepay",
      name: "SePay — chuyển khoản ngân hàng",
      desc: "Khách chuyển khoản VNĐ kèm mã lệnh, webhook tự cộng ví.",
      enabled: s.pay_sepay_enabled === "1",
      configured: Boolean(s.sepay_account_number?.trim()) && Boolean(openSecret(s.sepay_secret)),
    },
    {
      href: "/admin/payments/bntpay",
      name: "BNT Pay — stablecoin",
      desc: "Khách trả USDT qua BNT Pay, webhook tự cộng ví theo tỉ giá.",
      enabled: s.pay_bntpay_enabled === "1",
      configured: Boolean(openSecret(s.bntpay_api_key)),
    },
    {
      href: "/admin/payments/paymegate",
      name: "PayMeGate — thẻ quốc tế & crypto",
      desc: "Khách trả Visa / Mastercard / ví điện tử / crypto qua PayMeGate, webhook tự cộng ví.",
      enabled: s.pay_paymegate_enabled === "1",
      configured: Boolean(openSecret(s.paymegate_api_key)) && Boolean(openSecret(s.paymegate_webhook_secret)),
    },
  ];
  return (
    <div>
      <Top title="Cấu hình nạp tiền" />
      <Msg msg={msg} err={err} />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 14, marginBottom: 16 }}>
        {gateways.map((g) => (
          <div key={g.href} className="admin-card" style={{ margin: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
              <b style={{ fontSize: 16 }}>{g.name}</b>
              <span className={`badge ${g.enabled ? "green" : "gray"}`}>{g.enabled ? "Đang bật" : "Đang tắt"}</span>
              <span className={`badge ${g.configured ? "blue" : "amber"}`}>{g.configured ? "Đã cấu hình" : "Chưa cấu hình"}</span>
            </div>
            <p className="muted" style={{ marginBottom: 12 }}>{g.desc}</p>
            <Link className="btn btn-outline btn-sm" href={g.href}>Mở trang cấu hình</Link>
          </div>
        ))}
      </div>

      <form action={saveSettingsAction}>
        <input type="hidden" name="_path" value="/admin/payments" />
        <div className="admin-card">
          <h2>Văn bản tự động khi nạp tiền</h2>
          <p className="muted" style={{ marginBottom: 12 }}>Các câu chữ hệ thống tự sinh trong luồng nạp — sửa tại đây, không nằm cứng trong code. Biến dùng được: {"{site}"} = tên website, {"{code}"} = mã lệnh nạp, {"{amount}"} = số tiền cộng vào ví. Đổi tiền tố mã chỉ áp cho lệnh tạo sau đó; lệnh cũ đang chờ vẫn được khớp tiền bình thường.</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 12 }}>
            <div className="field"><label>Tiền tố mã lệnh nạp (phần chữ của {"{code}"})</label><input name="deposit_code_prefix" defaultValue={s.deposit_code_prefix} /></div>
            <div className="field"><label>Mô tả gửi sang cổng (402pay hiện ở trang thanh toán + sao kê)</label><input name="deposit_desc_template" defaultValue={s.deposit_desc_template} /></div>
            <div className="field"><label>Ghi chú ví — nạp SePay</label><input name="deposit_note_sepay" defaultValue={s.deposit_note_sepay} /></div>
            <div className="field"><label>Ghi chú ví — nạp BNT Pay</label><input name="deposit_note_bntpay" defaultValue={s.deposit_note_bntpay} /></div>
            <div className="field"><label>Ghi chú ví — nạp thẻ PayMeGate</label><input name="deposit_note_paymegate" defaultValue={s.deposit_note_paymegate} /></div>
            <div className="field"><label>Ghi chú ví — duyệt nạp tay</label><input name="deposit_note_manual" defaultValue={s.deposit_note_manual} /></div>
            <div className="field"><label>Thông báo cộng tiền — tiêu đề</label><input name="deposit_notify_title" defaultValue={s.deposit_notify_title} /></div>
            <div className="field" style={{ gridColumn: "1 / -1" }}><label>Thông báo cộng tiền — nội dung</label><input name="deposit_notify_body" defaultValue={s.deposit_notify_body} /></div>
          </div>
          <Actions />
        </div>
      </form>

      <form action={saveSettingsAction}>
        <input type="hidden" name="_path" value="/admin/payments" />
        <div className="admin-card">
          <h2>Giới hạn nạp VNĐ</h2>
          <p className="muted" style={{ marginBottom: 12 }}>Áp cho mọi lệnh nạp tính bằng VNĐ. Chip chọn nhanh ở trang ví tự suy ra từ mức tối thiểu (×1, ×2, ×5, ×10, ×20).</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))", gap: 12 }}>
            <div className="field"><label>Nạp tối thiểu (VNĐ)</label><input name="deposit_min_vnd" type="number" min={1000} step={1000} defaultValue={s.deposit_min_vnd} /></div>
            <div className="field"><label>Nạp tối đa (VNĐ)</label><input name="deposit_max_vnd" type="number" min={1000} step={1000} defaultValue={s.deposit_max_vnd} /></div>
          </div>
          <Actions />
        </div>
      </form>
    </div>
  );
}
