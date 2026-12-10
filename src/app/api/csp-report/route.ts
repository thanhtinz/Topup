import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const MAX_BODY = 65_536;

/** Đầu nhận báo cáo vi phạm CSP (Report-Only). Trình duyệt gửi không kèm
 *  cookie/phiên — chỉ ghi log rút gọn vào journal của server để rà soát
 *  trước khi khoá CSP cứng. Không lưu DB, không trả dữ liệu gì. */
export async function POST(req: NextRequest) {
  const raw = await req.text().catch(() => "");
  if (Buffer.byteLength(raw, "utf8") > MAX_BODY) return new NextResponse(null, { status: 413 });
  try {
    const parsed = JSON.parse(raw) as unknown;
    const reports = Array.isArray(parsed) ? parsed : [parsed];
    for (const r of reports.slice(0, 5)) {
      // Định dạng Reporting API mới: { body: {...} }. Định dạng report-uri
      // cũ bọc trong khoá "csp-report" — phải bóc lớp bọc này ra, nếu không
      // mọi trường đều rỗng (đã gặp trên production: 296 báo cáo toàn "?").
      const rec = (r ?? {}) as Record<string, unknown>;
      const body = (rec.body as Record<string, unknown>) ?? (rec["csp-report"] as Record<string, unknown>) ?? rec;
      const directive = String(body["violatedDirective"] ?? body["effectiveDirective"] ?? body["violated-directive"] ?? body["effective-directive"] ?? "?").slice(0, 80);
      const blocked = String(body["blockedURL"] ?? body["blocked-uri"] ?? "?").slice(0, 160);
      const page = String(body["documentURL"] ?? body["document-uri"] ?? "?").slice(0, 160);
      console.warn(`[csp-report] ${directive} blocked=${blocked} page=${page}`);
    }
  } catch { /* báo cáo lỗi định dạng — bỏ qua */ }
  return new NextResponse(null, { status: 204 });
}
