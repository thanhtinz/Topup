# TheNexus Reseller API — trích lục hợp đồng (đọc 2026-11-28)

Nguồn: https://reseller.thenexus.store/docs (938 dòng, đọc toàn bộ) +
OpenAPI chính thức https://thenexus.store/api/reseller/v1/openapi.json
(tải về đối chiếu schema). Mọi thứ dưới đây trích từ hai nguồn này; chỗ nào
chưa gọi thật được thì ghi PENDING.

## Nền tảng

- Base URL: `https://thenexus.store/api/reseller/v1` (docs mục Overview).
  LƯU Ý: trang docs ở reseller.thenexus.store nhưng API ở thenexus.store.
- KHÔNG có sandbox/test mode — mọi đơn là thật, trừ tiền thật từ số dư.
- API access phải được đội Nexus duyệt tay (điều kiện mở: nạp lần đầu ≥ $50 +
  5 đơn delivered; xem mục Q&A). Key tạo ở trang API của console, hiện 1 lần.
- Auth: header `X-Nexus-API-Key: nxr_<48 hex>` hoặc `Authorization: Bearer
  nxr_...` (như nhau). Key có scopes: products.read / batches.read /
  wallet.read (mặc định BẬT), batches.create / deliveries.read (mặc định
  TẮT — phải bật khi tạo key mới đặt được đơn / đọc được mã đã giao).
- Tiền: gốc EGP; các field `*_usd` là USD (số dư làm tròn xuống cent, giá làm
  tròn lên cent). Driver dùng `reseller_price_usd` / `balance_usd`.
- Rate limit: 120 request/giờ/key (burst ~1/6 mỗi phút); 429 kèm Retry-After.
  Hai request catalogue song song bị 429 concurrency_limit → lấy trang TUẦN TỰ.
- Request body tối đa 256 KB. Mọi response có X-Request-ID.

## Catalogue — GET /products (scope products.read)

Query: page, per_page (mặc định 25, tối đa 100), game (slug), category, q.
Trả `{products: [...], page, per_page, has_more, currency}`.
Chỉ sản phẩm giao TỰ ĐỘNG mới được liệt kê; sản phẩm làm tay không bao giờ
xuất hiện (đặt sẽ bị 409 product_not_offered).

Product (schema OpenAPI Product):
- id (uuid), title, category, game_slug, game, region, server, section,
  delivery_kind ("id" | "code"), fields[], player_field, min_qty,
  servers[] (chỉ khi nhiều vùng/server), retail_price, reseller_price,
  retail_price_usd, reseller_price_usd, currency "EGP", stock (null = không
  đếm), manual_fulfilment (false với hàng API).
- fields[]: {key, label, label_ar, required, type, placeholder, ...} — chi
  tiết người chơi cần gửi khi đặt.
- servers[]: {name, region, delivery_kind, reseller_price_usd, available,
  fields[], player_field} — mỗi biến thể giá riêng; reseller_price (gốc) là
  giá thấp nhất. Khi đặt biến thể: delivery.server = tên biến thể (name).
- Giá thấy là giá bị trừ ("The price you see is the price you are charged").

## Số dư — GET /balance (wallet.read)

`{balance, balance_egp, balance_usd, currency, discount_percent}`.
GET /account (products.read) trả account {tier, discount_percent, balance,
balance_usd, currency, scopes[], rate_limit_per_hour, key_expires_at} —
balance chỉ có khi key có wallet.read. Dùng /account cho nút kiểm tra kết
nối ở admin: nhìn được scopes để biết key thiếu batches.create hay không.

## Đặt đơn — POST /batches (scope batches.create)

- Header BẮT BUỘC: `Idempotency-Key` (8–100 ký tự [A-Za-z0-9._:-]). Cùng key
  + cùng body → trả batch đã lưu, HTTP 200 + header `Idempotent-Replayed:
  true`, KHÔNG trừ tiền lần hai; bản replay chỉ có tổng batch, không có
  items (đọc items qua GET /batches/{batch_code}). Cùng key + khác body →
  422 idempotency_key_mismatch.
- Body: `{expected_total_usd?, items: [1..50]}`. Item: client_ref (bắt buộc,
  1–100 ký tự, duy nhất trong batch), product_id (uuid), quantity (1..1000,
  mặc định 1), delivery (chỉ cho dòng top-up trực tiếp).
- expected_total_usd: tổng USD đã báo giá; nếu giá hôm nay CAO hơn → cả batch
  bị từ chối 409 price_changed trước khi trừ tiền.
- Trả 201: `{batch_code, status, item_count, total, currency, items:
  [{client_ref, order_code, state, unit_price, total, manual_fulfilment}]}`.
  status "completed" = batch đã nhận + đã trừ tiền, KHÔNG có nghĩa đã giao —
  theo dõi từng item theo state.
- delivery: {game_id?, server?, region?, provider_fields?}. Chi tiết người
  chơi: field có key "game_id" → delivery.game_id (tối đa 120 ký tự); server
  (tối đa 50) = server/biến thể của sản phẩm; region khi sản phẩm yêu cầu;
  MỌI field còn lại (kể cả player_field như riot_id) → provider_fields[key]
  (mỗi giá trị tối đa 200 ký tự). Ví dụ chính thức trong docs: sản phẩm có
  player_field "riot_id" → delivery {server: "Vietnam", provider_fields:
  {riot_id: "Name#TAG"}}. Key lạ bị 422. Dòng gift card/key không gửi
  delivery (gửi cũng bị bỏ qua, không lưu).
- Không có endpoint kiểm tra ID người chơi trước khi đặt.

## Trạng thái đơn

GET /orders/{order_code} (batches.read) → `{order: {order_code, client_ref,
product, quantity, total, currency, state, manual_fulfilment,
refunded_to_balance, reason_en, reason_ar, batch_code, delivery_available,
created_at, updated_at}}`.
GET /orders?state=&limit= (1..100, mặc định 50, không phân trang).
GET /batches/{batch_code} → batch + items (client_ref, product_id, quantity,
unit_price, total, order_code, state, manual_fulfilment, error_code,
error_message khi hỏng).

| state | Ý nghĩa | Ánh xạ driver |
|---|---|---|
| pending | Chờ đội Nexus xử lý tay (sản phẩm manual) | PROCESSING |
| processing | Đang giao tự động | PROCESSING |
| delivered | Đã giao. Chung cuộc. | DELIVERED |
| failed | Không giao được — tiền đã hoàn về số dư Nexus đúng 1 lần | FAILED |
| refunded | Đội Nexus hoàn tiền về số dư | FAILED |

Mã lỗi nằm TRONG item (HTTP 200): out_of_stock (FAILED — tiền hoàn về số
dư), invalid_player_id (FAILED — dữ liệu khách sai), manual_review
(PROCESSING — đội Nexus đang kiểm), fulfilment_failed (đi cùng state failed).

## Đọc mã đã giao — GET /orders/{order_code}/delivery (scope deliveries.read)

Chỉ cho sản phẩm delivery_kind "code". Trả mã trong `value` và `codes`; chưa
giao → delivery_available false. Tối đa 30 lượt đọc/giờ, mọi lượt đọc đều ghi
log, không cache. (Schema OrderDelivery được OpenAPI tham chiếu nhưng KHÔNG
định nghĩa trong components — lỗi tài liệu phía Nexus; driver đọc phòng thủ
cả value/codes/delivery_available.)
Batch + webhook chỉ mang delivery_available, không bao giờ mang mã.

## Lỗi HTTP (POST /batches) — ánh xạ driver

Shape: `{error, code, request_id, error_ar, ...}` (có thể kèm fields[],
needed/available USD, stock_available).
- 400 insufficient_balance → FAILED (không trừ tiền; để chuỗi nguồn lùi sang
  nguồn khác, nhất quán với Arcadezy 402).
- 401 invalid_api_key → PENDING (key chết/thiếu duyệt — dừng đối soát tay,
  Nexus không trừ tiền).
- 403 scope_denied / suspended / partner_suspended → PENDING (như 401).
- 409 product_not_offered / price_changed / absent / insufficient_stock /
  delivery_region_unavailable / delivery_method_not_allowed /
  interactive_login_required / reseller_price_unavailable / fx_stale /
  account_region_mismatch / daily_spend_cap → FAILED (docs: nothing charged).
- 422 invalid_delivery / validation_error / below_min_qty /
  quantity_not_allowed → FAILED (dữ liệu khách/không thể bán dạng này).
- 422 idempotency_key_mismatch / idempotency_key_invalid /
  idempotency_key_required → PENDING (lỗi phía mình, đối soát tay).
- 429 rate_limited / concurrency_limit / catalog_busy → PENDING (thử lại sau).
- 500/503 internal_error / service_paused / try_again / wallet_maintenance
  → PENDING.
- Lỗi mạng/timeout → PENDING (phát lại cùng Idempotency-Key là an toàn).

## Webhook

Đăng ký URL trong dashboard Nexus (không qua API); secret hiện 1 lần.
Sự kiện: order.pending / order.processing / order.delivered / order.failed /
order.refunded / batch.created / batch.completed.
Header: X-Nexus-Event; X-Nexus-Signature: `t=<unix>,v1=<hex>[,v1=<hex>]` —
HMAC-SHA256(secret, "<t>.<raw body>"), so khớp hằng-time, chối |now−t| > 300
giây, chấp nhận BẤT KỲ v1 nào khớp (luân chuyển secret). Payload: {id, event,
created_at, data: {order_code, client_ref, state, total, currency,
manual_fulfilment, credited_to_balance}}. Khử trùng theo id sự kiện. Sự kiện
test: data.test = true, order_code bắt đầu TEST-, id bắt đầu evt_test_,
header X-Nexus-Test: 1. Trả 2xx trong 4 giây; Nexus thử lại tối đa 10 lần
trong ~17 giờ. Webhook chỉ là tiện ích — GET /orders mới là nguồn sự thật.

## Kết quả gọi thử trực tiếp (2026-11-28, CHƯA có key)

- GET /openapi.json → 200, 24.137 byte, đủ 9 path. ✓ khớp docs.
- GET /account, /balance, /products?per_page=1, /orders, /batches,
  /orders/NX-PROBE và POST /batches khi không gửi key → tất cả 401
  `{"error":"Invalid API key","code":"invalid_api_key","request_id":...}` ✓
  đúng shape Error trong OpenAPI.
- PENDING (cần key đã được duyệt mới gọi được): GET /products có dữ liệu,
  GET /balance, POST /batches thật, GET /orders/{code}, GET
  /orders/{code}/delivery, webhook thật. Driver viết theo hợp đồng trên +
  test mock; soát lại bằng key thật ngay khi Tín dán key (đồng bộ thử 1
  lượt + 1 đơn nhỏ nhất).

## Quyết định driver (v1)

- Mã nguồn: NEXUS. externalId: product uuid; biến thể server:
  `<uuid>::<tên server>`.
- costCents = round(reseller_price_usd × 100) (biến thể lấy giá của biến thể).
- Bỏ qua khi: stock === 0, min_qty > 1 (đơn vị bán của mình là 1), biến thể
  available === false, manual_fulfilment === true (docs nói không liệt kê —
  phòng thủ).
- method: delivery_kind "code" → "Code"; còn lại → "UID".
- region: product.region, rỗng thì lấy server; biến thể lấy region của biến
  thể, rỗng thì lấy name.
- Mỗi đơn vị = 1 batch 1 item: Idempotency-Key và client_ref đều là
  `<mã đơn>-<số thứ tự>`; expected_total_usd = costCents/100 của đơn vị.
- fulfillWithProvider tự chữa: POST batch → nếu replay không có items thì
  GET /batches/{batch_code}; state processing/pending → PROCESSING (recovery
  hỏi lại bằng cách gọi lại fulfill — idempotent); delivered + kind "code" →
  GET delivery lấy mã (cần scope deliveries.read; thiếu scope → vẫn
  DELIVERED nhưng không mã, ghi chú đối soát).
- Webhook: route /api/webhooks/nexus, secret ở setting nexus_webhook_secret
  (mã hoá), khử trùng webhookReceipt `nexus:<event id>`, sự kiện order.* →
  kích hoạt recoverStuckOrders (không tự chốt đơn), test event → 200 bỏ qua.
