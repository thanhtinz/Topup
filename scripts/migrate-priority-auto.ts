// Chuyển game đang ở chế độ ERIS (mặc định cũ) sang AUTO (mặc định mới, lệnh
// Tín 2026-11-27). Chỉ đụng đúng giá trị "ERIS" — các chế độ chọn tay khác
// (FZR, *_ONLY...) giữ nguyên. In phân bố trước/sau để đối soát.
import { prisma } from "../src/lib/db";
async function dist() {
  const rows = await prisma.game.groupBy({ by: ["priority"], _count: true });
  return rows.map((r) => `${r.priority}=${r._count}`).join(" ");
}
async function main() {
  console.log("Trước:", await dist());
  const r = await prisma.game.updateMany({ where: { priority: "ERIS" }, data: { priority: "AUTO" } });
  console.log("Đã chuyển:", r.count);
  console.log("Sau:", await dist());
}
main().catch((e) => { console.error(e); process.exit(1); });
