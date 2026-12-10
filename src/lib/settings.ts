import { prisma } from "./db";

export const SETTING_DEFAULTS: Record<string, string> = {
  site_name: "BNT Game",
  site_url: "",
  support_email: "support@bntgame.com",
  footer_about: "",
  hero_title: "",
  hero_sub: "",
  hero_title_en: "",
  hero_sub_en: "",
  vip_faq: "Chương trình VIP là gì? | VIP là chương trình hội viên dành cho khách hàng thân thiết{tiers_clause}. Hạng của bạn dựa trên tổng chi tiêu trong 30 ngày gần nhất — hạng càng cao giảm giá mỗi đơn càng nhiều, kèm mã khuyến mãi hằng tháng và bồi thường điểm khi giao chậm ở các hạng mở quyền lợi.\nHạng VIP có hiệu lực trong bao lâu? | Hạng được tính liên tục theo cửa sổ 30 ngày trượt: mỗi ngày, hệ thống cộng tổng chi tiêu của 30 ngày gần nhất. Khoản chi nào quá 30 ngày sẽ tự rơi khỏi tổng, nên hạng có thể lên hoặc xuống theo chi tiêu thực tế của bạn.\nLàm sao để lên hạng VIP? | Cứ mua gói nạp như bình thường — chi tiêu tự tích vào cửa sổ 30 ngày. {thresholds_clause}\nĐiểm tích thế nào và dùng ra sao? | Đánh giá một đơn đã giao thành công: +{per_review} điểm, tối đa {daily_cap} lần nhận mỗi ngày. 100 điểm = $1.00. Khi thanh toán, bạn tick chọn dùng điểm để trả tối đa {max_pay_percent}% giá trị đơn — dùng chung được với mã giảm giá và giảm giá VIP.",
  support_faq: "Gói nạp bao lâu thì về? | Đơn tự động giao trong khoảng 5 giây sau khi thanh toán thành công. Đơn cần đối soát tay sẽ được xử lý trong giờ hỗ trợ và luôn hiện trạng thái ở mục Đơn hàng.\nNạp ví bằng cách nào? | Đăng nhập, vào Tài khoản → Nạp ví, tạo lệnh nạp và chuyển khoản đúng nội dung mã lệnh. Tiền vào được duyệt thì cộng thẳng vào ví.\nNhập sai UID thì sao? | Gói đã giao theo UID khách nhập không thu hồi được. Nếu đơn còn đang xử lý, liên hệ hỗ trợ ngay qua widget Facebook ở góc phải hoặc email hỗ trợ để được giữ đơn.\nĐơn lỗi có được hoàn tiền không? | Đơn giao thất bại được hoàn toàn bộ vào ví. Đơn giao một phần được hoàn phần chưa giao theo giá gói.",
  terms_content: "",
  protection_content: "",
  privacy_content: "",
  deposit_code_prefix: "NT",
  sepay_content_template: "{code}",
  deposit_desc_template: "{site} {code}",
  deposit_note_sepay: "Nạp chuyển khoản qua SePay",
  deposit_note_bntpay: "Nạp USDT qua BNT Pay",
  deposit_note_paymegate: "Nạp thẻ quốc tế qua PayMeGate",
  deposit_note_manual: "Duyệt nạp {code}",
  deposit_notify_title: "Nạp tiền thành công",
  deposit_notify_body: "+{amount} đã cộng vào ví của bạn (lệnh {code}).",
  smtp_host: "",
  smtp_port: "587",
  smtp_user: "",
  smtp_pass: "",
  smtp_from: "",
  smtp_secure: "0",
  mail_ev_order: "1",
  mail_ev_deposit: "1",
  mail_ev_support: "1",
  deposit_min_vnd: "130000",
  deposit_max_vnd: "13000000",
  fx_usd_vnd: "26000",
  seo_title: "BNT Game — Nạp game tự động",
  seo_description: "Nạp game nhanh, giá rõ ràng. Giao tự động 24/7.",
  seo_keywords: "nạp game, top up game",
  og_image: "",
  ga_id: "",
  pay_sepay_enabled: "0",
  pay_bntpay_enabled: "0",
  sepay_bank_name: "",
  sepay_bank_bin: "",
  sepay_account_number: "",
  sepay_account_name: "",
  sepay_secret: "",
  bntpay_api_url: "",
  bntpay_api_key: "",
  bntpay_webhook_secret: "",
  bntpay_network: "TRON",
  bntpay_expires_minutes: "30",
  module_discount: "1",
  module_points: "1",
  module_achievements: "1",
  module_gifts: "1",
  gift_expiry_days: "30",
  gift_max_claim_attempts: "5",
  module_steam: "1",
  steam_unit_price_cents: "",
  steam_markup_percent: "2",
  steam_discount_percent: "0",
  steam_receive_rate_vnd: "26000",
  steam_min_usd: "0.10",
  steam_max_usd: "1000",
  module_telegram: "1",
  module_giftcodes: "1",
  telegram_markup_stars: "7",
  telegram_markup_premium: "7",
  telegram_synced_at: "",
  telegram_per_star_usd: "",
  admin_entry_url: "",
  points_per_review: "2",
  points_daily_cap: "4",
  points_max_pay_percent: "5",
  vip_late_hours: "24",
  vip_late_points: "50",
  google_login_enabled: "0",
  fb_login_enabled: "0",
  fb_app_id: "",
  fb_app_secret: "",
  google_client_id: "",
  google_client_secret: "",
  lang_en_enabled: "1",
  lang_default: "vi",
  module_banner: "1",
  support_widget_enabled: "1",
  logo_url: "",
  favicon_url: "",
  site_tagline: "",
};

export async function getSettings(): Promise<Record<string, string>> {
  const rows = await prisma.setting.findMany();
  const out = { ...SETTING_DEFAULTS };
  for (const r of rows) out[r.key] = r.value;
  return out;
}

// Tiền tố mã lệnh nạp do admin chỉnh (mặc định NT) — chỉ chữ/số, tối đa 10 ký tự.
export function sanitizeCodePrefix(raw: string | undefined): string {
  const p = String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
  return p || "NT";
}

export async function setSetting(key: string, value: string) {
  await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

export async function audit(userId: number | null, action: string, detail = "") {
  await prisma.auditLog.create({ data: { userId: userId ?? undefined, action, detail } }).catch(() => {});
}
