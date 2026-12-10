# KẾ HOẠCH PARTNERSHIP V3.0 (Enterprise PRD/FSD — Tín gửi 2026-11-25)

Nguồn đặc tả: docs/PRD-PARTNERSHIP-V3-ENTERPRISE.docx (bản gốc của Tín).
Nguyên tắc giữ nguyên từ v2: Partnership là hệ hợp tác tổng thể, Affiliate là module tùy chọn;
không tự tạo Creator khi duyệt hồ sơ; thao tác tiền qua máy trạng thái + maker-checker.

## Đối chiếu đặc tả v3.0 với hiện trạng (2026-11-25)

| Mục PRD | Hiện trạng |
|---|---|
| 5.1 Partner CRM & Lifecycle | Có (Partner + Profile, trạng thái) — thiếu: activity timeline hợp nhất, phát hiện trùng, phân đoạn |
| 5.2 Application & Verification | Có (nộp công khai, duyệt nhiều trạng thái, NEEDS_INFO) — thiếu: form builder cấu hình, chấm điểm qualification |
| 5.3 Program Management | Có dạng cơ bản (9 loại hình PartnershipType) — thiếu: template + versioning chương trình |
| 5.4 Campaign Management | Có (campaign, mời partner, ngân sách) — thiếu: milestone/checklist riêng |
| 5.5 Task & Deliverable | Có Deliverable đủ vòng đời (nộp → duyệt → yêu cầu sửa → nộp lại → nghiệm thu) — Task độc lập chưa có, Deliverable đang đóng vai task |
| 5.6 Contract & Documents | Có Agreement (version, file, hạn) — thiếu: document template, e-signature |
| 5.7 Commercial & Financial | Có PartnerPayment (flow + maker-checker + txRef) — thiếu: báo cáo đối soát committed/approved/paid/outstanding |
| 5.8 Performance & KPI | Chưa có — thuộc Phase 4 |
| 5.9 Communication | Có PartnerMessage cơ bản — thiếu: email template, follow-up tự động |
| 5.10 + 9 Partner Portal | CHƯA CÓ → làm ngay trong đợt này (khép kín Phase 1 theo roadmap PRD) |
| 7 Automation Center | Chưa có — Phase 2 theo roadmap PRD |
| 4 RBAC chi tiết | Hiện ADMIN/STAFF; Tín chốt 2026-11-25: Partnership do ADMIN làm toàn bộ. Role chi tiết theo PRD (Director/Manager/Finance…) để Phase 5, không đổi ngay |
| 13 Analytics | Chưa có — Phase 4 |
| 11 API/Webhook Partnership | Chưa có — Phase 5 (API v1 cho khách mua hàng đã có riêng) |

## Thứ tự triển khai

1. Partner Portal MVP (đợt này): Home tổng quan, Hồ sơ (xem + sửa phần được phép),
   Chiến dịch (nhận/từ chối lời mời, xem brief), Đầu việc (nộp link + ghi chú, nộp lại khi bị yêu cầu sửa),
   Tài liệu (thỏa thuận + file hợp đồng), Thanh toán (trạng thái + lịch sử). Chỉ dữ liệu của chính partner.
2. Automation Center cơ bản: workflow trigger → condition → action cho các use case mẫu ở mục 7.5 PRD
   (intake hồ sơ, nhắc deadline deliverable, hợp đồng sắp hết hạn, chuẩn bị thanh toán khi nghiệm thu).
3. Commercial nâng cao: báo cáo ngân sách/đối soát theo program/campaign/partner.
4. KPI & Analytics: định nghĩa KPI theo loại hình, scorecard, báo cáo portfolio/funnel/hiệu quả.
5. Enterprise: RBAC chi tiết, webhook ra, tích hợp e-signature, API Partnership công khai.

## Quyết định mở (mục 18 PRD) — mặc định tạm dùng, Tín chốt sau nếu muốn đổi

- Deployment: modular monolith trong cùng codebase (đang đúng như vậy).
- Partner tenancy: 1 Partner ↔ tối đa 1 tài khoản user (userId unique) ở MVP portal.
- Ký hợp đồng: upload bản ký ngoài hệ thống (Agreement.contractFileUrl) trước, e-signature để Phase 5.
- Thanh toán: hệ thống quản lý request + trạng thái, không tự chuyển tiền (đang đúng).
- KPI: nhập tay/chốt bởi admin ở Phase 4 trước khi nối API ngoài.
