# PAYMEGATE API — TRÍCH LỤC HỢP ĐỒNG (đọc 2026-12-05)

Nguồn chính thức: trang tài liệu https://www.paymegate.com/developers/api và
OpenAPI 3.1 thô https://api.paymegate.com/openapi/public-v1.json (tải về đọc
toàn bộ paths + schemas ngày 2026-12-05). Gọi thử không key: GET
/v1/payment-methods và POST /v1/orders đều trả 401
`{"success":false,"error":{"code":"unauthorized","message":"Authentication required","requestId":...}}`
đúng shape Error trong OpenAPI.

## Nền tảng

- Base: `https://api.paymegate.com`
- Auth: header `X-API-Key: <merchant key>`. Key quyết định tenant. Key có
  scope: `orders:create` (tạo đơn), `api:read`, `webhooks:write`,
  `products:read/write`, `orders:manage`.
- Key test có tiền tố `pmg_test_` → đơn sandbox (sandbox riêng, không tới
  provider thật, webhook chỉ gửi tới endpoint sandbox, `livemode=false`).
- Envelope: thành công `{success:true, data:{...}}`; lỗi
  `{success:false, error:{code, message, requestId, details?}}`.
- Phí nền tảng: 1% + phí provider/network (theo trang pricing công khai).
  Thẻ settle ra USDC về ví merchant cấu hình; crypto settle về ví theo mạng.
- Điều kiện tạo đơn được: merchant phải cấu hình ví payout EVM trước —
  chưa cấu hình thì POST /v1/orders trả 422 `payout_wallet_required`.

## Tạo đơn — POST /v1/orders (scope orders:create)

Body (CreatePaymentRequest, additionalProperties=false):
- `customer` BẮT BUỘC: `{email (bắt buộc, ≤254), fullName? (≤128)}`.
- Nhánh ad-hoc (không productUUID) bắt buộc cả ba: `amount`, `currency`,
  `paymentMethodsKeys`.
- `amount`: chuỗi thập phân chính xác, pattern `^[0-9]{1,18}(\.[0-9]{1,3})?$`,
  số lẻ theo ISO 4217 của currency (USD = 2).
- `currency`: `^[A-Z]{3}$`.
- `paymentMethodsKeys`: `["*"]` (mọi phương thức) hoặc danh sách key cụ thể
  (`crypto` = hosted crypto; key provider cụ thể pattern
  `^[a-z0-9][a-z0-9_-]{0,63}$`, cấm "all"/"hosted"), tối đa 64.
- `externalId`: nhãn tương quan của merchant, pattern `^[A-Za-z0-9._:-]+$`,
  1–128 ký tự, KHÔNG duy nhất, trả nguyên văn trong response + webhook.
- `backUrl`: URL HTTPS công khai khách quay về (ưu tiên hơn default của
  merchant); localhost/private/fragment bị từ chối.
- `description` ≤512; `metadata` object JSON (trả nguyên văn trong webhook,
  không để secret); `expiresAt` ISO date-time, tối đa +1 năm;
  `receivingWallet` chỉ khi merchant bật order wallet override.
- Trả 201 CreatedOrderEnvelope: `{success:true, data:{order: Order}}`.
- Order: `orderUUID` (uuid), `checkoutUrl` (URL duy nhất chia cho khách),
  `status` ∈ UNPAID | PAID | FAILED | EXPIRED | CANCELLED,
  `provisioningStatus` ∈ CREATED|PROVISIONING|READY|FAILED|SETTLED|EXPIRED|
  ABANDONED, `amount`, `currency`, `externalId`, `transactionRef` (null tới
  khi provider xác nhận), `feePercent`, `platformFeeAmount`, `netAmount`,
  `expiresAt`, `customerEmail`, `customerFullName`, timestamps.
- Mỗi request tạo một order UNPAID MỚI (không có idempotency key) — chống
  trùng phải dựa vào externalId phía mình + chỉ tạo khi lệnh nạp chưa có
  orderUUID.

## Đọc trạng thái

- GET /v1/orders/{orderUUID} → OrderEnvelope.
- GET /v1/orders/by-external-id/{externalId} → danh sách order theo nhãn
  (externalId không duy nhất nên có thể nhiều).
- GET /v1/payment-methods → các method đang active + số tiền tối thiểu từng
  method (cache provider-status 1 giờ phía PayMeGate).
- POST /v1/orders/{orderUUID}/cancel (scope orders:manage);
  POST /v1/orders/{orderUUID}/refunds (ghi refund full/partial).

## Webhook

- Merchant có MỘT webhook URL: GET/PUT /v1/webhook (PUT cần scope
  webhooks:write). PUT lần đầu: response trả `signingSecret` ĐÚNG MỘT LẦN,
  không khôi phục được; các lần sau giữ nguyên secret + events, chỉ thay URL
  (và kích hoạt lại endpoint nếu đang tắt).
- Sự kiện: `order.paid` (POST tới URL đã đăng ký sau khi settlement được xác
  minh). Payload OrderPaidWebhookEvent: `{id (uuid, khoá khử trùng),
  type:"order.paid", createdAt, orderUUID, transactionUUID?, transactionRef?,
  status:"PAID", amount, currency, customerEmail, externalId, metadata,
  paidAt}`.
- Header: `X-Paymegate-Event`, `X-Paymegate-Event-Id`, `X-Paymegate-Timestamp`
  (unix giây), `X-Paymegate-Signature`.
- Chữ ký: **HMAC-SHA256(signingSecret, "<timestamp>.<raw body>")** mã hoá
  **Base64url KHÔNG đệm** (unpadded base64url). Kiểm chữ ký trên RAW body
  trước khi parse, chối timestamp cũ (OpenAPI không ghi số phút cụ thể —
  driver dùng dung sai 5 phút như các cổng khác; PENDING kiểm chứng bằng sự
  kiện thật đầu tiên), khử trùng theo event id.
- Sau webhook: đọc lại order qua GET /v1/orders/{orderUUID} rồi mới chốt
  tiền (phòng thủ nhiều lớp như các cổng hiện có).

## Ánh xạ vào hệ thống nạp ví của mình

- method = `PAYMEGATE`; externalId = mã lệnh nạp (vd BNT100123 — khớp
  pattern). providerData lưu `{orderUUID, checkoutUrl}`.
- Cộng ví đúng amountCents của lệnh khi order PAID và amount/currency đọc
  lại từ API khớp từng cent; FAILED/EXPIRED/CANCELLED → REJECTED.
- Form nạp: USD (giữ min/max theo settings như cổng thẻ cũ).

## PENDING (chưa gọi thật được — cần key của Tín)

- Happy path tạo order + checkout thật, sự kiện webhook order.paid thật
  (gồm dung sai timestamp thực tế), hành vi GET by-external-id khi trùng
  nhãn, danh sách paymentMethodsKeys cụ thể của tài khoản (key provider
  nào đang active + minimums).
