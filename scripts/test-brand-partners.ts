import { assertTestDb } from "./guard";
import { prisma } from "@/lib/db";
import { parseSocials, sanitizeSocials, socialLabel } from "@/lib/brand-partners";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => { if (cond) { pass++; console.log("PASS", name); } else { fail++; console.log("FAIL", name, extra); } };

async function main() {
  assertTestDb();

  // --- parseSocials phòng thủ ---
  ok("parse: json hỏng -> []", parseSocials("{hỏng").length === 0);
  ok("parse: không phải mảng -> []", parseSocials('{"a":1}').length === 0);
  ok("parse: giữ mục hợp lệ", parseSocials('[{"type":"youtube","url":"https://youtube.com/@x"}]').length === 1);
  ok("parse: loại type lạ", parseSocials('[{"type":"myspace","url":"https://myspace.com/x"}]').length === 0);
  ok("parse: loại url không http(s)", parseSocials('[{"type":"website","url":"javascript:alert(1)"}]').length === 0);
  ok("parse: loại url thiếu", parseSocials('[{"type":"website"}]').length === 0);
  const many = JSON.stringify(Array.from({ length: 20 }, (_, i) => ({ type: "website", url: `https://x${i}.example.com` })));
  ok("parse: trần 12 kênh", parseSocials(many).length === 12);

  // --- sanitizeSocials từ form admin ---
  const s = sanitizeSocials(["facebook", "tiktok", "website"], ["https://fb.com/a", "", "https://web.example.com"]);
  ok("sanitize: bỏ dòng trống", s.length === 2 && s[0].type === "facebook" && s[1].type === "website", JSON.stringify(s));
  ok("sanitize: loại url độc", sanitizeSocials(["website"], ["data:text/html;base64,x"]).length === 0);
  ok("label: youtube", socialLabel("youtube") === "YouTube");
  ok("label: lạ -> Kênh khác", socialLabel("???") === "Kênh khác");

  // --- CRUD + thứ tự hiển thị trang chủ ---
  await prisma.brandPartner.deleteMany({ where: { name: { startsWith: "TESTPARTNER" } } });
  const a = await prisma.brandPartner.create({ data: { name: "TESTPARTNER B", sortOrder: 2, active: true, socialsJson: JSON.stringify([{ type: "discord", url: "https://discord.gg/x" }]) } });
  const b = await prisma.brandPartner.create({ data: { name: "TESTPARTNER A", sortOrder: 1, active: true } });
  await prisma.brandPartner.create({ data: { name: "TESTPARTNER HIDDEN", sortOrder: 0, active: false } });
  const visible = await prisma.brandPartner.findMany({ where: { active: true, name: { startsWith: "TESTPARTNER" } }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
  ok("query trang chủ: chỉ lấy đang hiện, xếp theo sortOrder", visible.length === 2 && visible[0].id === b.id && visible[1].id === a.id, JSON.stringify(visible.map((v) => v.name)));
  ok("socials của đối tác đọc lại đúng", parseSocials(visible[1].socialsJson)[0]?.url === "https://discord.gg/x");
  await prisma.brandPartner.update({ where: { id: a.id }, data: { active: false } });
  const afterToggle = await prisma.brandPartner.count({ where: { active: true, name: { startsWith: "TESTPARTNER" } } });
  ok("tắt hiển thị -> mất khỏi danh sách", afterToggle === 1);
  await prisma.brandPartner.deleteMany({ where: { name: { startsWith: "TESTPARTNER" } } });
  ok("dọn sạch dữ liệu test", (await prisma.brandPartner.count({ where: { name: { startsWith: "TESTPARTNER" } } })) === 0);

  console.log(`== test-brand-partners: ${pass} PASS, ${fail} FAIL`);
  await prisma.$disconnect();
  process.exit(fail ? 1 : 0);
}
main();
