import { writeFileSync, mkdirSync } from "node:fs";
import { setSetting } from "@/lib/settings";
import { composeCodeEmail, composeEventEmail, mailLayout } from "@/lib/mailer";

async function main() {
  await setSetting("site_url", "https://bntgame.com");
  mkdirSync("shots", { recursive: true });
  const code = await composeCodeEmail("482913", "REGISTER");
  writeFileSync("shots/mail-sample-code.html", code.html);
  const order = await composeEventEmail("Đơn hàng đã giao", "Đơn free-fire-0000001 đã nạp thành công vào tài khoản game của bạn.", "/account/orders");
  writeFileSync("shots/mail-sample-order.html", order.html);
  const price = await mailLayout({
    title: "Giá Gói Kim Cương x100 (Free Fire) vừa giảm",
    bodyHtml: `<p style="margin:0 0 10px">Xin chào Tín,</p><p style="margin:0">Gói bạn theo dõi đã giảm từ $4.99 xuống $3.49. Vào trang game để nạp ngay.</p>`,
    ctaText: "Xem ngay",
    ctaUrl: "https://bntgame.com/game/free-fire",
  });
  writeFileSync("shots/mail-sample-price.html", price);
  console.log("WROTE 3 samples");
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
