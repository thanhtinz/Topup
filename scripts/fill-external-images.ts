import { prisma } from "../src/lib/db";
import { matchImage } from "../src/lib/pkg-images";

// Điền ảnh gói từ nguồn ngoài đã trích xuất (SEAGM/Codashop) — khớp mệnh giá nghiêm ngặt qua matchImage.
// Chỉ điền gói đang trống ảnh; chạy được trên production (việc điền dữ liệu chủ đích).

const SEAGM_SKU = (f: string) => `https://seagm-media.seagmcdn.com/icon_sku/${f}?x-oss-process=image/resize,w_400`;

// gameName (khớp chính xác tên game trong DB) -> danh sách donor {name, imageUrl}
const DONORS: Record<string, { name: string; imageUrl: string }[]> = {
  "Free Fire": [
    { name: "100 Diamonds", imageUrl: SEAGM_SKU("869-6337.png") },
    { name: "210 Diamonds", imageUrl: SEAGM_SKU("869-6338.png") },
    { name: "310 Diamonds", imageUrl: SEAGM_SKU("869-24530.png") },
    { name: "520 Diamonds", imageUrl: SEAGM_SKU("869-24531.png") },
    { name: "530 Diamonds", imageUrl: SEAGM_SKU("869-6339.png") },
    { name: "1060 Diamonds", imageUrl: SEAGM_SKU("869-24532.png") },
    { name: "1080 Diamonds", imageUrl: SEAGM_SKU("869-6340.png") },
    { name: "2180 Diamonds", imageUrl: SEAGM_SKU("869-24533.png") },
    { name: "2200 Diamonds", imageUrl: SEAGM_SKU("869-6341.png") },
    { name: "5600 Diamonds", imageUrl: SEAGM_SKU("869-24534.png") },
    { name: "11500 Diamonds", imageUrl: SEAGM_SKU("869-24535.png") },
    { name: "Weekly Membership", imageUrl: SEAGM_SKU("1410-9998.png") },
    { name: "Monthly Membership", imageUrl: SEAGM_SKU("1410-9999.png") },
    // Codashop PH: cả 8 mệnh giá dùng chung một ảnh ô nạp này trên chính trang Codashop
    { name: "20 Diamonds", imageUrl: "https://cdn1.codashop.com/images/5181_570430bb-70ae-4c4a-98f8-a91601a0fdde_68cd685e1c23e0f25f2a639a9e2c3afd_image/8f06e61d8b2782abb29445776aaa8ae7.png" },
    { name: "40 Diamonds", imageUrl: "https://cdn1.codashop.com/images/5181_570430bb-70ae-4c4a-98f8-a91601a0fdde_68cd685e1c23e0f25f2a639a9e2c3afd_image/8f06e61d8b2782abb29445776aaa8ae7.png" },
    { name: "205 Diamonds", imageUrl: "https://cdn1.codashop.com/images/5181_570430bb-70ae-4c4a-98f8-a91601a0fdde_68cd685e1c23e0f25f2a639a9e2c3afd_image/8f06e61d8b2782abb29445776aaa8ae7.png" },
    { name: "420 Diamonds", imageUrl: "https://cdn1.codashop.com/images/5181_570430bb-70ae-4c4a-98f8-a91601a0fdde_68cd685e1c23e0f25f2a639a9e2c3afd_image/8f06e61d8b2782abb29445776aaa8ae7.png" },
    { name: "650 Diamonds", imageUrl: "https://cdn1.codashop.com/images/5181_570430bb-70ae-4c4a-98f8-a91601a0fdde_68cd685e1c23e0f25f2a639a9e2c3afd_image/8f06e61d8b2782abb29445776aaa8ae7.png" },
    { name: "1100 Diamonds", imageUrl: "https://cdn1.codashop.com/images/5181_570430bb-70ae-4c4a-98f8-a91601a0fdde_68cd685e1c23e0f25f2a639a9e2c3afd_image/8f06e61d8b2782abb29445776aaa8ae7.png" },
    { name: "2250 Diamonds", imageUrl: "https://cdn1.codashop.com/images/5181_570430bb-70ae-4c4a-98f8-a91601a0fdde_68cd685e1c23e0f25f2a639a9e2c3afd_image/8f06e61d8b2782abb29445776aaa8ae7.png" },
  ],
};

async function main() {
  let total = 0;
  for (const [gameName, donors] of Object.entries(DONORS)) {
    const game = await prisma.game.findFirst({ where: { name: gameName } });
    if (!game) { console.log(`skip (no game): ${gameName}`); continue; }
    const needy = await prisma.package.findMany({
      where: { gameId: game.id, active: true, OR: [{ imageUrl: null }, { imageUrl: "" }] },
      select: { id: true, gameId: true, provider: true, name: true, region: true, method: true, imageUrl: true },
    });
    const donorRows = donors.map((d, i) => ({ id: -1 - i, gameId: game.id, provider: "EXTERNAL", name: d.name, region: "", method: "", imageUrl: d.imageUrl }));
    let filled = 0;
    for (const t of needy) {
      const url = matchImage(t as never, donorRows as never);
      if (url) {
        await prisma.package.update({ where: { id: t.id }, data: { imageUrl: url } });
        filled++;
      }
    }
    console.log(`${gameName}: filled ${filled}/${needy.length}`);
    total += filled;
  }
  console.log(`TOTAL filled: ${total}`);
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
