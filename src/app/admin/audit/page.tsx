import { prisma } from "@/lib/db";
import { Top, Pager, ADMIN_PER, pageNum } from "../ui";

export const dynamic = "force-dynamic";

export default async function AdminAudit({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { page } = await searchParams;
  const total = await prisma.auditLog.count();
  const { page: pg, pages } = pageNum(page, total);
  const logs = await prisma.auditLog.findMany({
    include: { user: true },
    orderBy: { createdAt: "desc" },
    skip: (pg - 1) * ADMIN_PER,
    take: ADMIN_PER,
  });
  const pageHref = (n: number) => (n > 1 ? `/admin/audit?page=${n}` : "/admin/audit");
  return (
    <div>
      <Top title="Nhật ký hoạt động" />
      <div className="table-wrap">
        <table>
          <thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Hành động</th><th>Chi tiết</th></tr></thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}><td>{l.createdAt.toLocaleString("vi-VN")}</td><td>{l.user?.email ?? "—"}</td><td>{l.action}</td><td>{l.detail}</td></tr>
            ))}
            {!logs.length && <tr><td colSpan={4} className="muted">Chưa có nhật ký nào.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager page={pg} pages={pages} href={pageHref} />
    </div>
  );
}
