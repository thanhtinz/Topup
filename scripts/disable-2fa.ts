import { prisma } from "@/lib/db";

/** Gỡ 2FA KHẨN CẤP cho một tài khoản admin (mất điện thoại / mất mã khôi
 *  phục). Chạy TRỰC TIẾP trên máy chủ bởi kỹ thuật:
 *    npx tsx scripts/disable-2fa.ts <email>
 *  Xoá secret + mã khôi phục + mốc bật, và tăng sessionVersion để đăng
 *  xuất mọi phiên hiện tại của tài khoản đó. */
async function main() {
  const email = (process.argv[2] ?? "").trim().toLowerCase();
  if (!email) {
    console.error("Cách dùng: npx tsx scripts/disable-2fa.ts <email>");
    process.exit(2);
  }
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, role: true, totpEnabledAt: true } });
  if (!user) {
    console.error(`Không tìm thấy tài khoản ${email}`);
    process.exit(1);
  }
  if (!user.totpEnabledAt) {
    console.log(`Tài khoản ${email} chưa bật 2FA — không có gì để gỡ.`);
    return;
  }
  await prisma.user.update({
    where: { id: user.id },
    data: { totpSecretEnc: null, totpEnabledAt: null, totpRecoveryJson: null, sessionVersion: { increment: 1 } },
  });
  console.log(`Đã gỡ 2FA cho ${email} (id ${user.id}, role ${user.role}) và đăng xuất mọi phiên.`);
}

main().then(() => process.exit(0)).catch((e) => { console.error(String(e)); process.exit(1); });
