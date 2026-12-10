import { cookies } from "next/headers";
import QRCode from "qrcode";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { decryptSecret, verifySignedPayload } from "@/lib/crypto";
import { otpauthUrl } from "@/lib/totp";
import { RECOVERY_FLASH_COOKIE } from "@/lib/session";
import { Top, Msg } from "../ui";
import { startTotpAction, confirmTotpAction, disableTotpAction, clearRecoveryFlashAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function AdminSecurityPage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { msg, err } = await searchParams;
  const admin = await requireAdmin();
  const me = await prisma.user.findUnique({
    where: { id: admin.id },
    select: { email: true, totpSecretEnc: true, totpEnabledAt: true, totpRecoveryJson: true },
  });
  const enabled = !!me?.totpEnabledAt;
  const pendingSecret = !enabled && me?.totpSecretEnc ? decryptSecret(me.totpSecretEnc) : "";
  const s = await getSettings().catch(() => null);
  const issuer = s?.site_name?.trim() || "BNT Game";

  let qrSvg = "";
  if (pendingSecret) {
    qrSvg = await QRCode.toString(otpauthUrl(pendingSecret, me!.email, issuer), { type: "svg", margin: 1, width: 220 }).catch(() => "");
  }

  let recoveryCodes: string[] = [];
  const jar = await cookies();
  const flashRaw = verifySignedPayload(jar.get(RECOVERY_FLASH_COOKIE)?.value);
  try {
    const f = flashRaw ? (JSON.parse(flashRaw) as { userId?: number; codes?: string[]; exp?: number }) : null;
    if (f && f.userId === admin.id && typeof f.exp === "number" && Date.now() < f.exp && Array.isArray(f.codes)) recoveryCodes = f.codes;
  } catch { recoveryCodes = []; }

  let recoveryLeft = 0;
  try { recoveryLeft = me?.totpRecoveryJson ? (JSON.parse(me.totpRecoveryJson) as string[]).length : 0; } catch { recoveryLeft = 0; }

  return (
    <div>
      <Top title="Bảo mật 2FA" />
      <Msg msg={msg} err={err} />

      {recoveryCodes.length > 0 && (
        <div className="admin-card" style={{ borderColor: "#F59E0B", background: "#FFFBEB" }}>
          <h2>Mã khôi phục — chỉ hiện lần này</h2>
          <p className="muted" style={{ marginBottom: 12 }}>
            Lưu các mã này ở nơi an toàn. Mỗi mã dùng được một lần để đăng nhập khi mất điện thoại/ứng dụng xác thực.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 8, marginBottom: 14 }}>
            {recoveryCodes.map((c) => (
              <code key={c} style={{ fontSize: 17, fontWeight: 700, background: "#fff", border: "1px solid #FDE68A", borderRadius: 8, padding: "8px 10px", textAlign: "center" }}>{c}</code>
            ))}
          </div>
          <form action={clearRecoveryFlashAction}>
            <button className="btn btn-primary" type="submit">Đã lưu xong — ẩn mã</button>
          </form>
        </div>
      )}

      <div className="admin-card">
        <h2>Xác thực hai lớp (TOTP)</h2>
        {!enabled && !pendingSecret && (
          <>
            <p className="muted" style={{ marginBottom: 14 }}>
              Sau khi bật, mỗi lần đăng nhập quản trị sẽ cần thêm mã 6 số từ ứng dụng xác thực
              (Google Authenticator, Microsoft Authenticator, Authy...) ngoài mật khẩu.
            </p>
            <form action={startTotpAction}>
              <button className="btn btn-primary" type="submit">Bật 2FA cho tài khoản của tôi</button>
            </form>
          </>
        )}
        {pendingSecret && (
          <>
            <p className="muted" style={{ marginBottom: 12 }}>
              Quét mã QR bằng ứng dụng xác thực, hoặc nhập tay khoá bí mật, rồi điền mã 6 số đang hiện để kích hoạt.
            </p>
            <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "flex-start", marginBottom: 14 }}>
              {qrSvg && <div style={{ background: "#fff", border: "1px solid #E4E9F0", borderRadius: 12, padding: 10 }} dangerouslySetInnerHTML={{ __html: qrSvg }} />}
              <div>
                <div className="muted" style={{ fontSize: 13, marginBottom: 4 }}>Khoá bí mật (nhập tay)</div>
                <code style={{ fontSize: 15, fontWeight: 700, wordBreak: "break-all" }}>{pendingSecret}</code>
                <form action={confirmTotpAction} style={{ marginTop: 16, display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <input name="code" required placeholder="Mã 6 số" autoComplete="one-time-code" inputMode="numeric" style={{ width: 150 }} />
                  <button className="btn btn-primary" type="submit">Kích hoạt 2FA</button>
                </form>
                <form action={startTotpAction} style={{ marginTop: 10 }}>
                  <button className="btn btn-ghost btn-sm" type="submit">Tạo lại khoá khác</button>
                </form>
              </div>
            </div>
          </>
        )}
        {enabled && (
          <>
            <p style={{ marginBottom: 6 }}>
              <span className="badge green">Đang bật</span>{" "}
              <span className="muted">từ {me!.totpEnabledAt!.toLocaleString("vi-VN")} · còn {recoveryLeft} mã khôi phục chưa dùng</span>
            </p>
            <p className="muted" style={{ marginBottom: 14 }}>
              Muốn tắt 2FA phải nhập mã xác thực hiện tại hoặc một mã khôi phục. Mất cả điện thoại lẫn mã khôi phục
              thì liên hệ kỹ thuật để gỡ 2FA trực tiếp trên máy chủ.
            </p>
            <form action={disableTotpAction} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input name="code" required placeholder="Mã xác thực / khôi phục" autoComplete="one-time-code" style={{ width: 220 }} />
              <button className="btn btn-outline" type="submit">Tắt 2FA</button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
