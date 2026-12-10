import type { Dict, Lang } from "../i18n";

// Vùng D — trang game (tiền tố g_). VI giữ nguyên văn chuỗi gốc đang hiển thị,
// EN dịch tự nhiên. Chuỗi đã có trong dict chính (i18n.ts) thì dùng lại khoá cũ,
// không khai báo trùng ở đây.
export const gVi = {
  // Dùng chung trong vùng
  g_balance: "Số dư ví",
  g_quantity: "Số lượng",
  g_summary: "Tóm tắt",
  g_vip_discount: "Giảm VIP",
  g_user_discount: "Giảm giá riêng cho bạn",
  g_gift_for_me: "Mua cho tôi",
  g_gift_for_friend: "Tặng bạn bè",
  g_gift_recipient: "Người nhận",
  g_gift_recipient_new: "Người nhận mới (nhập tên bên dưới)",
  g_gift_recipient_name: "Tên người nhận",
  g_gift_message: "Lời nhắn (tuỳ chọn)",
  g_gift_when: "Thời gian gửi",
  g_gift_now: "Gửi ngay",
  g_gift_schedule: "Lên lịch gửi",
  g_gift_send_btn: "Mua quà tặng",
  g_gift_schedule_btn: "Lên lịch tặng",
  g_gift_note: "Bấm mua là hệ thống tạo trang quà tặng riêng kèm link. Gửi link cho bạn của bạn, người nhận mở link, đọc lời nhắn và nhập UID để nhận gói. Quà chưa nhận có thể huỷ để hoàn tiền.",
  g_gift_template: "Mẫu quà tặng",
  g_gift_recipient_name_ph: "Tên bạn của bạn (tuỳ chọn)",
  g_not_enough: "Số dư không đủ — nạp thêm ví trước nhé.",
  g_deposit: "Nạp ví",
  g_decrease: "Giảm",
  g_increase: "Tăng",
  g_page_prev: "Trang trước",
  g_page_next: "Trang sau",
  g_page_word: "Trang",
  g_no_image: "Chưa có ảnh",
  g_back: "Quay lại",
  g_guest: "Khách",
  g_no_games: "Không tìm thấy game nào.",

  // BuyPanel
  g_contact_label: "Link Messenger hoặc Telegram",



  // SteamTopup
  g_steam_head_sub: "Nạp Steam bằng tên đăng nhập. Nhập số tiền cần nạp.",
  g_steam_detail: "Chi tiết nạp tiền",
  g_steam_detail_sub: "Steam login và số tiền cần nạp.",
  g_steam_login_hint: "Nhập tên đăng nhập của tài khoản Steam cần nạp.",
  g_steam_tip: "Tên đăng nhập Steam của bạn. Nhập sai login sẽ nạp nhầm vào tài khoản của người khác.",
  g_steam_amount_label: "Số tiền nạp (USD)",
  g_steam_amount_hint: "Nhập số tiền muốn nạp — được lẻ tới cent, ví dụ 10.50. Tiền vào ví Steam đúng số tiền này.",
  g_steam_summary_sub: "Tổng tiền cập nhật theo số tiền bạn nhập.",
  g_steam_receive: "Sẽ nhận",
  g_steam_pay: "Cần thanh toán",
  g_steam_continue: "Tiếp tục",
  g_steam_range: "Mỗi lần nạp từ {min} đến {max}.",

  // Telegram
  g_tg_tab_stars: "Sao Telegram",
  g_tg_tab_premium: "Telegram Premium",
  g_tg_s1: "Chọn loại",
  g_tg_s2: "Chọn gói",
  g_tg_s3: "Thông tin nhận",
  g_tg_s4: "Số lượng & thanh toán",
  g_tg_username: "Tên người dùng Telegram",
  g_tg_username_ph: "@username của tài khoản nhận",
  g_tg_username_note: "Chỉ cần username, không cần mật khẩu. Kiểm tra kỹ — gửi nhầm username sẽ nạp vào tài khoản của người khác.",
  g_tg_qty_packs: "Số lượng gói",
  g_tg_buy: "Mua ngay",
  g_total_deduct: "Tổng trừ ví",
  g_tg_empty: "Chưa có gói đang bán — quay lại sau ít phút.",
  g_tg_note: "Giao tự động sau khi thanh toán, thường trong vòng một phút. Đơn lỗi dứt khoát sẽ được xử lý theo chính sách hoàn tiền.",

  // Reviews
  g_rv_title: "Đánh giá",
  g_rv_just_now: "Vừa xong",
  g_rv_min_ago: "{n} phút trước",
  g_rv_hour_ago: "{n} giờ trước",
  g_rv_day_ago: "{n} ngày trước",
  g_rv_note: "Chỉ khách đã mua và được giao thành công game này mới viết đánh giá được. Đánh giá của bạn sẽ hiện tại đây và ở trang Đơn hàng.",
  g_rv_helpful: "Hữu ích",
  g_rv_order_value: "Giá trị đơn",
  g_rv_empty: "Chưa có đánh giá nào cho game này.",

  // GameReviewForm
  g_rvf_title: "Đánh giá đơn",
  g_rvf_stars: "Số sao",
  g_rvf_star_aria: "{n} sao",
  g_rvf_ph: "Nhận xét của bạn (không bắt buộc)",
  g_rvf_submit: "Gửi đánh giá",

};

export type GDict = typeof gVi;

export const gEn: Record<keyof GDict, string> = {
  g_balance: "Wallet balance",
  g_quantity: "Quantity",
  g_summary: "Summary",
  g_vip_discount: "VIP discount",
  g_user_discount: "Your personal discount",
  g_gift_for_me: "Buy for me",
  g_gift_for_friend: "Gift a friend",
  g_gift_recipient: "Recipient",
  g_gift_recipient_new: "New recipient (enter a name below)",
  g_gift_recipient_name: "Recipient name",
  g_gift_message: "Message (optional)",
  g_gift_when: "Send time",
  g_gift_now: "Send now",
  g_gift_schedule: "Schedule",
  g_gift_send_btn: "Buy this gift",
  g_gift_schedule_btn: "Schedule gift",
  g_gift_note: "Buying creates a dedicated gift page with its own link. Send the link to your friend; they open it, read your message and enter their UID to receive the pack. Unclaimed gifts can be cancelled for a refund.",
  g_gift_template: "Gift template",
  g_gift_recipient_name_ph: "Your friend's name (optional)",
  g_not_enough: "Not enough balance — top up your wallet first.",
  g_deposit: "Top up wallet",
  g_decrease: "Decrease",
  g_increase: "Increase",
  g_page_prev: "Previous",
  g_page_next: "Next",
  g_page_word: "Page",
  g_no_image: "No image",
  g_back: "Back",
  g_guest: "Guest",
  g_no_games: "No games found.",

  g_contact_label: "Messenger or Telegram link",



  g_steam_head_sub: "Top up Steam by login name. Enter the amount you need.",
  g_steam_detail: "Top-up details",
  g_steam_detail_sub: "Steam login and the amount to top up.",
  g_steam_login_hint: "Enter the login name of the Steam account to top up.",
  g_steam_tip: "Your Steam login name. Entering the wrong login will top up someone else's account.",
  g_steam_amount_label: "Top-up amount (USD)",
  g_steam_amount_hint: "Enter the amount you want — cents allowed, e.g. 10.50. Your Steam wallet receives exactly this amount.",
  g_steam_summary_sub: "Totals update with the amount you enter.",
  g_steam_receive: "You receive",
  g_steam_pay: "To pay",
  g_steam_continue: "Continue",
  g_steam_range: "Amount per top-up: {min} – {max}.",

  g_tg_tab_stars: "Telegram Stars",
  g_tg_tab_premium: "Telegram Premium",
  g_tg_s1: "Choose type",
  g_tg_s2: "Choose package",
  g_tg_s3: "Recipient info",
  g_tg_s4: "Quantity & payment",
  g_tg_username: "Telegram username",
  g_tg_username_ph: "@username of the receiving account",
  g_tg_username_note: "Username only, no password needed. Double-check it — a wrong username sends it to someone else's account.",
  g_tg_qty_packs: "Number of packs",
  g_tg_buy: "Buy now",
  g_total_deduct: "Total from wallet",
  g_tg_empty: "No packages on sale right now — check back in a few minutes.",
  g_tg_note: "Delivered automatically after payment, usually within a minute. Definitively failed orders are handled under the refund policy.",


  g_rv_title: "Reviews",
  g_rv_just_now: "Just now",
  g_rv_min_ago: "{n}m ago",
  g_rv_hour_ago: "{n}h ago",
  g_rv_day_ago: "{n}d ago",
  g_rv_note: "Only customers with a delivered order for this game can write a review.",
  g_rv_helpful: "Helpful",
  g_rv_order_value: "Order value",
  g_rv_empty: "No reviews yet.",

  g_rvf_title: "Rate your order",
  g_rvf_stars: "Stars",
  g_rvf_star_aria: "{n} stars",
  g_rvf_ph: "Your review (optional)",
  g_rvf_submit: "Submit review",

};

/** Dict đầy đủ cho vùng trang game: dict chính + phần g_. */
export type GameDict = Dict & GDict;

export function gDict(lang: Lang): GDict {
  return (lang === "en" ? gEn : gVi) as GDict;
}

/** Thay {name} trong chuỗi mẫu bằng giá trị. */
export function gfmt(s: string, vars: Record<string, string | number>): string {
  let out = s;
  for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}
