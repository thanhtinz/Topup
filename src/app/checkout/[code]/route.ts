import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { depositCheckout } from "@/lib/gateways";

export const dynamic = "force-dynamic";

// Link checkout mang tên miền của web: bntgame.com/checkout/<mã lệnh>.
// Chỉ chủ lệnh mới qua được; lệnh còn chờ + link cổng còn hạn thì chuyển tiếp
// sang trang thanh toán của cổng, ngược lại quay về trang chi tiết lệnh.
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const h = new Headers(req.headers);
  const proto = h.get("x-forwarded-proto") ?? "https";
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "bntgame.com";
  const detail = `${proto}://${host}/account/deposit/${encodeURIComponent(code)}`;
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(detail);
  const dep = await prisma.depositRequest.findFirst({ where: { code, userId: user.id } });
  if (!dep || dep.status !== "PENDING") return NextResponse.redirect(detail);
  const co = depositCheckout(dep);
  if (!co.url || co.expired) return NextResponse.redirect(detail);
  return NextResponse.redirect(co.url);
}
