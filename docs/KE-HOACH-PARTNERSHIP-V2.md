# KẾ HOẠCH TRIỂN KHAI PARTNERSHIP MANAGEMENT SYSTEM v2.0

Nguồn luật: `docs/PRD-FSD-PARTNERSHIP-V2.txt` (bản .docx cùng thư mục), PRD/FSD v2.0 ngày 24/11/2026.
Nguyên tắc cốt lõi (mục 23, không được hiểu sai): **Partnership là hệ thống tổng thể; Affiliate chỉ là một loại hình/module tùy chọn.**
Hệ Creator hiện tại (build56–68: ref link, mã, commission ledger, payout, cấp bậc) = **module Affiliate** trong kiến trúc v2 — giữ nguyên, bọc lại, không đập bỏ.

## Ánh xạ dữ liệu (bảng mới, tiền tố Partner để tách khỏi Affiliate)

- `PartnershipType`: code, name, description, isActive, sort — seed 9 loại mục 4 (CREATOR, STREAMER, COMMUNITY, SPONSORSHIP, MEDIA, AMBASSADOR, BUSINESS, AFFILIATE, CUSTOM); admin bật/tắt.
- `Partner`: userId? (khách vãng lai chưa có tài khoản), creatorId? (chỉ set khi bật Affiliate), applicantType (INDIVIDUAL/ORGANIZATION), displayName, legalName, email, country, status (ACTIVE/INACTIVE/SUSPENDED), ownerId? (người phụ trách), createdAt.
- `PartnerProfile`: partnerId, bio, website, socialLinksJson, audienceJson, mediaKitUrl, paymentInfoJson.
- `PartnerApplication`: applicantUserId?, typesJson (nhiều loại hình), applicantType, fullName, email, country, socialLinksJson, audienceText, proposalText, budgetText (hoặc Negotiable), contactMethod/Info, consentAt, status: SUBMITTED/UNDER_REVIEW/NEEDS_INFO/APPROVED/REJECTED, reviewNote (nội bộ), partnerResponse (phản hồi gửi người nộp), reviewedById/At, partnerId? (set khi duyệt).
- `PartnerApplicationAttachment`: applicationId, fileUrl, fileName, mimeType.
- `Proposal`: partnerId, applicationId?, title, scopeText, priceCents, currency, status (DRAFT/SENT/COUNTERED/ACCEPTED/DECLINED/EXPIRED), expiresAt.
- `PartnerCampaign` (tránh trùng CreatorCampaign của Affiliate): code, name, typeCode, objective, brief, startAt, endAt, budgetCents, currency, status (DRAFT/PROPOSED/SCHEDULED/ACTIVE/PAUSED/COMPLETED/CANCELLED), ownerId.
- `CampaignPartner`: campaignId, partnerId, agreementId?, status (INVITED/ACCEPTED/DECLINED/REMOVED).
- `Deliverable`: campaignPartnerId, title, description, dueAt, submittedUrl, submittedNote, status (PENDING/SUBMITTED/IN_REVIEW/REVISION_REQUIRED/APPROVED/REJECTED), reviewerId, reviewNote, submittedAt, reviewedAt, kpiJson (số liệu tự khai + nguồn/bằng chứng).
- `Agreement`: partnerId, campaignId?, title, scopeText, feeCents, currency, contentRightsText, contractFileUrl, version, status (DRAFT/SENT/CONFIRMED/EXPIRED/TERMINATED), sentAt, confirmedAt, effectiveAt, expiresAt.
- `PartnerPayment`: partnerId, campaignId?, agreementId?, deliverableId?, amountCents, currency, type (FIXED_FEE/MILESTONE/RETAINER/HYBRID/PERFORMANCE_BONUS/PRODUCT_CREDIT), method (PAYPAL/BANK/USDT — chỉ method Admin bật; LƯU Ý: quyết định cũ của Tín cho payout Affiliate chỉ USDT + ngân hàng VN, không PayPal — áp cùng cho PartnerPayment trừ khi Tín đổi), status (DRAFT/PENDING_APPROVAL/APPROVED/PROCESSING/PAID/FAILED/CANCELLED), dueAt, paidAt, txRef, receiptUrl, feeCents, note. Affiliate commission KHÔNG ghi vào bảng này — ở ledger riêng như luật mục 11/12.
- `PartnerMessage`: partnerId, applicationId?, campaignId?, senderId?, visibility (INTERNAL/PARTNER), message — MVP dùng cho ghi chú + trao đổi lưu vết (mục 13).
- Audit: dùng AuditLog sẵn có (action prefix `partnership.*`).

Tiền: lưu cents (số nguyên) + currency code, theo chuẩn codebase hiện tại (phụ lục B yêu cầu decimal + currency — cents nguyên tương đương, không float).

## Phase 1 — MVP (mục 20)

1. Schema + seed PartnershipType + `src/lib/partnership.ts` (hằng trạng thái, helper tạo Partner từ Application, sinh mã campaign).
2. Public: `/partnership` (hero, loại hình, why, how it works, requirements, FAQ, contact, CTA), trang con `/partnership/[type]` (creator/streamer/community/sponsorship/business/affiliate — affiliate giới thiệu chương trình Creator hiện có, không cam kết mức phí), `/partnership/apply` (form nhiều bước: chọn nhiều loại hình, trường động theo loại theo mục 7.2, khách vãng lai nộp được, honeypot + rate limit chống spam, đồng ý điều khoản bắt buộc, email xác nhận khi SMTP đã cấu hình).
3. Admin `/admin/partnership/*`: overview, applications (inbox: lọc theo loại/trạng thái/quốc gia/ngày, chi tiết, yêu cầu bổ sung NEEDS_INFO, duyệt → tạo Partner, từ chối có lý do), partners (CRM + trang chi tiết gom application/proposal/campaign/agreement/payment/activity), proposals, types (bật/tắt + mô tả), campaigns (tạo, mời partner, brief, ngân sách), agreements (tạo + upload hợp đồng + phiên bản), deliverables (duyệt/yêu cầu sửa/nghiệm thu), payments (tạo khoản → duyệt → đã trả + chứng từ; người tạo ≠ người duyệt khi có thể), settings. Menu admin thêm dropdown **Partnership** (Creator giữ nguyên vị trí = module Affiliate); badge realtime đếm đơn SUBMITTED.
4. Thông báo: notifyUser cho tài khoản có sẵn; email qua mailer khi SMTP cấu hình.

## Phase 2 — Partner Portal

`/partner/*` trên cùng tài khoản web (Partner gắn user): dashboard (việc cần làm), profile, applications, proposals, campaigns + chi tiết (brief, timeline), deliverables (nộp link/file minh chứng), agreements (xem/tải, xác nhận), payments (lịch sử), resources (media kit dùng chung CreatorMediaAsset). Chỉ thấy dữ liệu của mình; ghi chú nội bộ không lộ.

## Phase 3 — Nối Affiliate

Trên hồ sơ Partner có nút **Bật Affiliate** → tạo Creator (nếu user chưa có) + set Partner.creatorId; portal hiện mục Affiliate khi đã bật; trang /partnership/affiliate mô tả chương trình. Engine tracking/commission/payout đã có từ build56–68.

## Quyết định mục 22 — áp mặc định trong tài liệu

- Tên hiển thị: "BNTGame Partnership Program".
- Nộp hồ sơ KHÔNG cần tài khoản trước (khác luồng /creators/apply hiện tại vốn bắt đăng nhập — form mới /partnership/apply cho khách vãng lai; /creators/apply giữ nguyên cho Affiliate).
- Không công khai mức phí/hoa hồng.
- Chọn được nhiều loại hình trong một hồ sơ.
- Affiliate không bắt buộc — nguyên tắc cốt lõi.
- Thanh toán MVP: ghi nhận + đối soát thủ công.
- MVP không chat nội bộ: email + activity log + PartnerMessage lưu vết.
- Duyệt thanh toán: người đề xuất ≠ người phê duyệt khi tách được (Admin duyệt cuối).

## Kiểm chứng từng đợt

Test lib trạng thái/deliverable/payment; E2E: khách vãng lai nộp đơn → admin thấy ở inbox (badge tăng) → yêu cầu bổ sung → duyệt → Partner được tạo, KHÔNG có ref link nào sinh ra (đúng luật 6.4) → tạo campaign phí cố định + deliverable → (Phase 2) partner nộp → admin nghiệm thu → tạo payment → duyệt → paid. Chụp ảnh kiểm chứng mỗi bề mặt trước khi báo xong.
