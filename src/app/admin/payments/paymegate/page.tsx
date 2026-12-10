import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { openSecret } from "@/lib/gateways";
import { Top, Msg } from "../../ui";
import { saveGatewayAction, registerPaymegateWebhookAction } from "../../actions";
import { ToggleRow, GatewayActions, secretHint } from "../shared";

export const dynamic = "force-dynamic";

export default async function AdminPaymegate({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { msg, err } = await searchParams;
  const s = await getSettings();
  const base = (s.site_url || "").replace(/\/+$/, "");
  const webhookUrl = base ? `${base}/api/webhooks/paymegate` : "/api/webhooks/paymegate";
  const hasSecret = Boolean(openSecret(s.paymegate_webhook_secret));
  return (
    <div>
      <p style={{ margin: "0 0 10px" }}><Link href="/admin/payments">← Cấu hình nạp tiền</Link></p>
      <Top title="PayMeGate — thẻ quốc tế & crypto" />
      <Msg msg={msg} err={err} />
      <form action={saveGatewayAction}>
        <input type="hidden" name="gateway" value="paymegate" />
        <div className="admin-card">
          <p className="muted" style={{ marginBottom: 14 }}>
            Khách trả bằng thẻ Visa / Mastercard / Amex, ví điện tử hoặc crypto trên trang thanh toán của PayMeGate;
            tiền settle về ví payout của shop tại PayMeGate (phí nền tảng 1% + phí nhà cung cấp trừ phía shop).
            Cần làm trong dashboard PayMeGate trước: cấu hình <b>ví payout EVM</b> (chưa có ví thì tạo đơn bị từ chối),
            tạo <b>API Key</b> có quyền <b>orders:create</b> (thêm <b>webhooks:write</b> nếu muốn đăng ký webhook tự động ở dưới, và <b>api:read</b>),
            rồi dán key vào ô dưới. Webhook nhận sự kiện <b>order.paid</b> tại <b>{webhookUrl}</b>.
          </p>
          <ToggleRow name="pay_paymegate_enabled" label="Bật cổng thẻ quốc tế (PayMeGate)" desc="Tắt thì khách không thấy cổng này ở trang nạp ví." checked={s.pay_paymegate_enabled === "1"} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))", gap: 12 }}>
            <div className="field"><label>API Key (key live)</label><input name="paymegate_api_key" type="password" autoComplete="new-password" placeholder={secretHint(s.paymegate_api_key)} /></div>
            <div className="field"><label>Webhook Signing Secret</label><input name="paymegate_webhook_secret" type="password" autoComplete="new-password" placeholder={secretHint(s.paymegate_webhook_secret)} /></div>
          </div>
          <GatewayActions />
        </div>
      </form>
      <form action={registerPaymegateWebhookAction} style={{ marginTop: 14 }}>
        <div className="admin-card">
          <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 6 }}>Đăng ký webhook tự động</div>
          <p className="muted" style={{ marginBottom: 12 }}>
            Bấm nút này để hệ thống tự khai báo URL webhook <b>{webhookUrl}</b> với PayMeGate qua API
            (key cần quyền webhooks:write). {hasSecret
              ? "Khoá ký đã có sẵn — đăng ký lại chỉ đổi URL, khoá ký được giữ nguyên."
              : "Lần đăng ký đầu tiên PayMeGate cấp khoá ký đúng một lần — hệ thống sẽ tự lưu vào ô Webhook Signing Secret ở trên."}
            Nếu key không có quyền webhooks:write, hãy đặt URL này trong dashboard PayMeGate rồi dán khoá ký vào ô ở trên thủ công.
          </p>
          <button className="btn btn-outline" type="submit">Đăng ký webhook với PayMeGate</button>
        </div>
      </form>
    </div>
  );
}
