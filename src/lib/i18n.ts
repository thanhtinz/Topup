import { xVi, xEn } from "./i18n-parts/x";
import { aVi, aEn } from "./i18n-parts/a";
import { wVi, wEn } from "./i18n-parts/w";
import { gVi, gEn } from "./i18n-parts/g";
import { pVi, pEn } from "./i18n-parts/p";

import { dVi, dEn } from "./i18n-parts/d";
import { mVi, mEn } from "./i18n-parts/m";

export type Lang = "vi" | "en";

const vi = {
  ...xVi, ...aVi, ...wVi, ...gVi, ...pVi, ...dVi, ...mVi,
  nav_home: "Trang chủ", nav_games: "Tất cả game", nav_orders: "Đơn hàng", nav_support: "Hỗ trợ",
  login: "Đăng nhập", register: "Đăng ký", account: "Tài khoản", logout: "Đăng xuất",
  hero_title: "Nạp game nhanh. Giá rõ ràng.", hero_sub: "Chọn game, chọn gói, nhập UID — hệ thống nạp tự động trong vài giây, 24/7.",
  search_ph: "Tìm game bạn muốn nạp…", stat_support: "Hỗ trợ 24/7", stat_speed: "Nạp tự động ~5 giây",
  games_word: "game", best_title: "Game nạp bán chạy nhất", new_title: "Mới thêm", view_all: "Xem tất cả",
  from: "Từ", sold: "Đã bán",
  trust1_t: "Nạp tự động 24/7", trust1_d: "Hệ thống xử lý ngay khi bạn thanh toán, không phải chờ người bán.",
  trust2_t: "Giá rõ ràng", trust2_d: "Giá gói hiển thị là giá cuối cùng bạn trả bằng ví, không phí ẩn.",
  trust3_t: "Hoàn ví khi lỗi", trust3_d: "Đơn nạp lỗi được hoàn tiền vào ví để bạn nạp lại hoặc dùng cho game khác.",
  how_title: "Nạp game trong 3 bước", step1: "Chọn game và gói nạp phù hợp.", step2: "Nhập UID / thông tin nạp theo hướng dẫn của game.", step3: "Trả bằng ví — hệ thống nạp tự động trong vài giây.",
  all_games: "Tất cả game", search_results_for: "Kết quả cho",
  all_services: "Tất cả dịch vụ", found_label: "Tìm thấy", all_word: "Tất cả", sort_popular: "Phổ biến nhất", sort_price_asc: "Giá: thấp đến cao", sort_price_desc: "Giá: cao đến thấp", sort_name_az: "Tên A–Z",
  regions_n: "khu vực", auto_delivery: "Giao tự động ~5 giây", delivery_login: "Giao từ 15–30 phút", auto_delivery_short: "Giao tự động", delivery_login_short: "Giao 15–30 phút", uid_guide: "Hướng dẫn lấy UID", uid_guide_close: "Đóng",
  s_platform: "Chọn nền tảng",
  s1: "Chọn khu vực", s2: "Hình thức nạp", s3: "Chọn gói nạp", s4: "Thông tin nạp", s5: "Số lượng & thanh toán",
  method_uid_note: "Nạp thẳng bằng UID — không cần đăng nhập game.", method_login_note: "Nạp qua đăng nhập — giao trong 15–30 phút, cần thêm thông tin liên hệ ở mục 4.",
  pkg_empty: "Khu vực này tạm hết gói đang bán.",
  select_placeholder: "— Chọn —", contact_placeholder: "Dán link Messenger hoặc Telegram của bạn",
    tab_currency: "Tiền tệ", tab_pass: "Thẻ tháng & Pass", tab_other: "Gói khác", no_fields: "Game này không yêu cầu thông tin thêm.",
  selected_pkg: "Gói đã chọn", region_method: "Khu vực / hình thức", unit_price: "Đơn giá", you_save: "Bạn tiết kiệm",
  qty: "Số lượng (1–10)", promo: "Mã giảm giá", promo_ph: "Để trống nếu không có", use_points: "Dùng điểm", your_points: "Điểm của bạn", points_unit: "điểm", points_cap: "Điểm trả tối đa", points_per_order: "mỗi đơn",
  total_wallet: "Tổng trả bằng ví", your_balance: "Số dư ví của bạn", buy_now: "Mua ngay bằng ví", login_to_buy: "Đăng nhập để mua",
  buy_note: "Gói giao tự động sau khi thanh toán. Đơn lỗi được hoàn vào ví.", buy_note_login: "Đơn nạp Login được xử lý thủ công, giao trong 15–30 phút. Đơn lỗi được hoàn vào ví.",
  footer_services: "Dịch vụ", footer_support: "Hỗ trợ", footer_contact: "Liên hệ", footer_legal: "Pháp lý",
  f_topup: "Nạp game", f_orders: "Đơn hàng của tôi", f_deposit: "Nạp tiền vào ví",
  f_guide: "Hướng dẫn nạp game", f_terms: "Điều khoản sử dụng", f_privacy: "Chính sách bảo mật", f_protection: "Bảo vệ giao dịch",
  contact_line: "Hỗ trợ qua trang Facebook chính thức của shop.",
  rights: "© 2026 BNT Studio.", by: "Thiết kế và vận hành bởi",
  footer_about: "Cửa hàng nạp game với đa dạng gói nạp và mức giá cạnh tranh. Đặt hàng đơn giản, xử lý nhanh chóng, hỗ trợ tận tâm.",
  f_all_games: "Tất cả game", f_best: "Game bán chạy", f_new: "Game mới thêm", f_my_orders: "Đơn nạp của tôi", f_faq: "Câu hỏi thường gặp", f_ticket: "Gửi ticket", f_partnership: "Hợp tác cùng BNTGame", f_support247: "Hỗ trợ 24/7 qua ticket",
  search_meta_regions: "khu vực", search_meta_methods: "cách nạp",
  tab_home: "Trang chủ", tab_services: "Dịch vụ", tab_topup: "Nạp tiền", tab_orders: "Đơn hàng", tab_account: "Tài khoản",
  eyebrow: "Nạp game tự động", best_sub: "An toàn và luôn có mức giá tốt", new_sub: "Những game và gói nạp mới nhất",
  how_sub: "Không cần thẻ quốc tế, không chờ duyệt tay",
  stat1: "game đang bán", stat2: "giao tự động", stat3: "nhận gói sau trả",
  ht1_t: "Giao hàng tự động", ht1_d: "Gói nạp về tài khoản trong vài giây sau khi thanh toán, kể cả nửa đêm.",
  ht2_t: "Thanh toán an toàn", ht2_d: "Trả bằng ví nội bộ, số dư luôn tra được; lỗi gói được hoàn tiền tự động.",
  ht3_t: "Hỗ trợ 24/7", ht3_d: "Đội ngũ người Việt trực hỗ trợ — gửi ticket là có người trả lời.",
  hs1_t: "Chọn game và gói nạp", hs1_d: "Mỗi game ghi rõ khu vực, cách nạp và giá từng gói — không phí ẩn.",
  hs2_t: "Thanh toán bằng ví", hs2_d: "Nạp ví một lần bằng chuyển khoản, rồi trả cho mọi đơn sau bằng số dư.",
  hs3_t: "Nhận gói ngay", hs3_d: "Hệ thống tự giao vào tài khoản game của bạn và báo trạng thái theo thời gian thực.",
  genre_all: "Tất cả",
};

export type Dict = typeof vi;

const en: Dict = {
  ...xEn, ...aEn, ...wEn, ...gEn, ...pEn, ...dEn, ...mEn,
  nav_home: "Home", nav_games: "All games", nav_orders: "Orders", nav_support: "Support",
  login: "Log in", register: "Sign up", account: "Account", logout: "Log out",
  hero_title: "Fast top-ups. Clear prices.", hero_sub: "Pick a game, pick a pack, enter your UID — automatic delivery in seconds, 24/7.",
  search_ph: "Search the game you want to top up…", stat_support: "24/7 support", stat_speed: "Auto delivery in ~5 seconds",
  games_word: "games", best_title: "Best-selling top-ups", new_title: "Newly added", view_all: "View all",
  from: "From", sold: "Sold",
  trust1_t: "Automatic 24/7 top-ups", trust1_d: "Processed the moment you pay — no waiting for a seller.",
  trust2_t: "Clear pricing", trust2_d: "The price you see is the final wallet price. No hidden fees.",
  trust3_t: "Wallet refunds on errors", trust3_d: "Failed top-ups are refunded to your wallet to retry or use on another game.",
  how_title: "Top up in 3 steps", step1: "Choose your game and a top-up pack.", step2: "Enter your UID / top-up details as the game requires.", step3: "Pay with your wallet — delivered automatically in seconds.",
  all_games: "All games", search_results_for: "Results for",
  all_services: "All services", found_label: "Found", all_word: "All", sort_popular: "Most popular", sort_price_asc: "Price: low to high", sort_price_desc: "Price: high to low", sort_name_az: "Name A–Z",
  regions_n: "regions", auto_delivery: "Auto delivery ~5s", delivery_login: "Delivery in 15–30 min", auto_delivery_short: "Auto delivery", delivery_login_short: "Delivery 15–30 min", uid_guide: "How to find your UID", uid_guide_close: "Close",
  s_platform: "Choose platform",
  s1: "Choose region", s2: "Top-up method", s3: "Choose a pack", s4: "Top-up details", s5: "Quantity & payment",
  method_uid_note: "Direct UID top-up — no game login needed.", method_login_note: "Login top-up — delivered in 15–30 minutes, add your contact info in step 4.",
  pkg_empty: "No packs are on sale for this region right now.",
  select_placeholder: "— Select —", contact_placeholder: "Paste your Messenger or Telegram link",
    tab_currency: "Currency", tab_pass: "Monthly & Pass", tab_other: "Other packs", no_fields: "This game needs no extra details.",
  selected_pkg: "Selected pack", region_method: "Region / method", unit_price: "Unit price", you_save: "You save",
  qty: "Quantity (1–10)", promo: "Discount code", promo_ph: "Leave empty if none", use_points: "Use points", your_points: "Your points", points_unit: "points", points_cap: "Points cover up to", points_per_order: "per order",
  total_wallet: "Total from wallet", your_balance: "Your wallet balance", buy_now: "Buy now with wallet", login_to_buy: "Log in to buy",
  buy_note: "Packs are delivered automatically after payment. Failed orders are refunded to your wallet.", buy_note_login: "Login top-ups are processed manually and delivered within 15–30 minutes. Failed orders are refunded to your wallet.",
  footer_services: "Services", footer_support: "Support", footer_contact: "Contact", footer_legal: "Legal",
  f_topup: "Game top-ups", f_orders: "My orders", f_deposit: "Add funds",
  f_guide: "Top-up guide", f_terms: "Terms of use", f_privacy: "Privacy policy", f_protection: "Purchase protection",
  contact_line: "Support via the shop's official Facebook page.",
  rights: "© 2026 BNT Studio.", by: "Designed and operated by",
  footer_about: "A game top-up store with a wide range of packs at competitive prices. Simple ordering, fast processing, dedicated support.",
  f_all_games: "All games", f_best: "Best sellers", f_new: "Newly added", f_my_orders: "My top-up orders", f_faq: "FAQ", f_ticket: "Send a ticket", f_partnership: "Partner with BNTGame", f_support247: "24/7 support via tickets",
  search_meta_regions: "regions", search_meta_methods: "methods",
  tab_home: "Home", tab_services: "Services", tab_topup: "Top Up", tab_orders: "Orders", tab_account: "Account",
  eyebrow: "Automatic game top-ups", best_sub: "Safe, with great prices", new_sub: "The newest games and packs",
  how_sub: "No international card needed, no manual approval",
  stat1: "games on sale", stat2: "auto delivery", stat3: "to receive your pack",
  ht1_t: "Automatic delivery", ht1_d: "Packs land in your account seconds after payment — even at midnight.",
  ht2_t: "Safe payments", ht2_d: "Pay with your internal wallet, balance always traceable; failed packs are auto-refunded.",
  ht3_t: "24/7 support", ht3_d: "A real support team on duty — send a ticket and get a reply.",
  hs1_t: "Choose a game and pack", hs1_d: "Every game lists its regions, methods and pack prices — no hidden fees.",
  hs2_t: "Pay with your wallet", hs2_d: "Fund your wallet once by bank transfer, then pay for every order from balance.",
  hs3_t: "Get your pack instantly", hs3_d: "Delivered automatically to your game account with live status updates.",
  genre_all: "All",
};

export const DICT: Record<Lang, Dict> = { vi, en };
export function dict(lang: Lang): Dict { return DICT[lang] ?? vi; }
