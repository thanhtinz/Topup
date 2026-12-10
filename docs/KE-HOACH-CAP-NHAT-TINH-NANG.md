# KẾ HOẠCH CẬP NHẬT & CẢI TIẾN — theo danh sách Tín gửi 2026-11-24 19:50 EST

## Đối chiếu hiện trạng (đã rà code 2026-11-24)

ĐÃ CÓ nền: Game Hub (/game/[slug] + /games), User Dashboard (/account, orders, deposit, points, vip), Review & Rating (model Review + ReviewVote, hiện cuối trang sản phẩm), Notification (model + chuông ở header), Order Automation + Supplier Router + Smart Pricing (lib/providers.ts, orders.ts, trang So sánh giá), SEO admin (/admin/seo), Mã giảm giá, Điểm + VIP, Webhook NHẬN từ nhà cung cấp (WebhookReceipt), hoàn tiền cơ bản trong xử lý đơn.

CHƯA CÓ: Wishlist, Price Alert, Game Profile (lưu UID/Server), Quick Top-up, Notification Center (trang đầy đủ), Order Tracking dạng timeline công khai, Blog & News / Community Hub, Achievement (nhiệm vụ + huy hiệu), Flash Sale, Kho tồn key/gift card tự quản, Fraud Detection / Risk, Status Page, Email Marketing / Push / Abandoned Cart, A/B Testing, Customer Segmentation, Retention Campaign, Referral & Invite cho khách thường, BI Analytics nâng cao (lợi nhuận theo nguồn, khách mới/quay lại, tỷ lệ chuyển đổi).

## Phase 1 — Khách hàng: Yêu thích, Báo giá, Hồ sơ nạp, Nạp nhanh, Trung tâm thông báo (LÀM NGAY)

1. **Wishlist**: model WishlistItem (game hoặc gói), nút tim ở trang game, trang /account/wishlist.
2. **Price Alert**: model PriceAlert theo gói; nút "Báo khi giảm giá" trong panel mua; engine chạy trong lúc đồng bộ giá (providers.ts) — giá giảm so với lúc đặt alert thì gửi thông báo trong web + email (khi SMTP có), alert một lần rồi tắt (tránh spam), khách bật lại nếu muốn.
3. **Game Profile**: model GameProfile (user + game + nhãn + fieldsJson theo đúng trường của game), CRUD ở /account/profiles; panel mua có dropdown chọn hồ sơ để tự điền UID/Server/Player ID.
4. **Quick Top-up**: mục "Nạp lại nhanh" ở trang tài khoản (từ đơn đã giao gần nhất: game + gói + thông tin đã nhập) → bấm vào tới trang game đã chọn sẵn gói + điền sẵn thông tin; banner tương tự ngay trên trang game khi khách có lịch sử.
5. **Notification Center**: /account/notifications — danh sách đầy đủ, lọc theo loại, đánh dấu đã đọc tất cả; chuông header trỏ về trang này.

## Phase 2 — Bán hàng & nội dung

6. **Flash Sale**: model FlashSale + FlashSaleItem (giá sốc theo gói, khung giờ, giới hạn số lượng), trang /flash-sale + khối ở trang chủ, giá flash áp trong buyAction (kiểm chứng phía server, trừ tồn kho flash khi đơn DELIVERED).
7. **Order Tracking**: trang chi tiết đơn dạng timeline (Đã đặt → Đang xử lý → Đã giao / một phần / hoàn tiền) trong /account/orders + tra cứu nhanh bằng mã đơn khi đã đăng nhập.
8. **Blog & News**: model Post (bài viết/hướng dẫn/tin tức), /blog + /blog/[slug] (SEO metadata + structured data), admin viết bài ở /admin/blog.
9. **Achievement System**: model Mission/Achievement + UserAchievement — nhiệm vụ (nạp đơn đầu, 5 đơn, mời bạn...) + huy hiệu hiện ở trang tài khoản; thưởng điểm qua lib/points sẵn có.
10. **Status Page**: /status — trạng thái API nguồn, cổng thanh toán, dịch vụ (đọc từ health check + setting admin ghi chú sự cố).

## Phase 3 — Tăng trưởng & vận hành (cần Tín chốt vài điểm)

11. **Referral & Invite cho khách thường** — TÁCH BIỆT với Creator/Affiliate: khách mời khách, thưởng điểm hoặc số dư cho cả hai phía, chống tự mời (cùng thiết bị/IP/email phụ), chỉ tính khi người được mời có đơn DELIVERED đầu tiên. CẦN TÍN CHỐT: thưởng bằng điểm hay tiền ví, mức thưởng.
12. **Business Intelligence**: trang /admin/analytics — doanh thu/lợi nhuận/chi phí theo ngày, top game/gói, lợi nhuận theo nguồn hàng, khách mới vs quay lại, tỷ lệ chuyển đổi (view → đơn).
13. **Fraud Detection & Risk**: chấm điểm rủi ro đơn (tài khoản mới + giá trị lớn + nhiều đơn/đơn vị thời gian + trường nạp trùng lặp), cờ đỏ ở admin orders.
14. **Webhook System (gửi ra)**: model WebhookEndpoint + sự kiện order.created/delivered/refunded ký HMAC, trang admin quản lý.
15. **Inventory Management**: kho key/mã tự quản cho sản phẩm giao tay (model StockItem), đơn giao từ kho khi có hàng.
16. **Email Marketing + Push + Abandoned Cart**: cần hạ tầng gửi (SMTP đã có khung), giỏ hàng bỏ dở lưu ở local + nhắc qua thông báo; push cần VAPID.
17. **A/B Testing, Segmentation, Retention**: nền tảng thử nghiệm (phân bổ theo userId hash), phân nhóm khách theo hành vi, chiến dịch giữ chân tự động — làm sau khi BI có số liệu.

## Nguyên tắc áp dụng cho mọi phase

- Giá/khuyến mãi luôn kiểm chứng lại phía server; thao tác tiền dùng kind hidden input; phía khách không hiện tên nguồn hàng.
- Tính năng tắt được bằng module/setting khi chưa sẵn sàng (vd SMTP chưa cấu hình thì Price Alert chỉ báo trong web).
