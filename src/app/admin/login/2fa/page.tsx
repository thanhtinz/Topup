import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getSettings } from "@/lib/settings";
import { getCurrentUser } from "@/lib/auth";
import { adminVerifyTotpAction } from "@/app/actions";
import { TWOFA_COOKIE } from "@/lib/session";
import { verifySignedPayload } from "@/lib/crypto";

export const dynamic = "force-dynamic";

const inp: React.CSSProperties = {
  width: "100%", borderRadius: 12, border: "1px solid #D8DFEA", padding: "12px 14px",
  fontSize: 20, letterSpacing: ".35em", textAlign: "center", boxSizing: "border-box", fontFamily: "inherit", background: "#fff",
};
const lbl: React.CSSProperties = { display: "block", fontSize: 13, fontWeight: 600, color: "#3D4756", margin: "14px 0 6px" };

export default async function AdminTwoFaPage({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const { err } = await searchParams;
  const user = await getCurrentUser();
  if (user && (user.role === "ADMIN" || user.role === "STAFF")) redirect("/admin");
  const jar = await cookies();
  const payloadRaw = verifySignedPayload(jar.get(TWOFA_COOKIE)?.value);
  let pending = false;
  try {
    const p = payloadRaw ? (JSON.parse(payloadRaw) as { purpose?: string; exp?: number }) : null;
    pending = !!p && p.purpose === "admin2fa" && typeof p.exp === "number" && Date.now() < p.exp;
  } catch { pending = false; }
  if (!pending) redirect("/admin/login");
  const s = await getSettings().catch(() => ({ site_name: "BNT Game" } as Record<string, string>));
  return (
    <main style={{ minHeight: "100dvh", background: "linear-gradient(160deg,#ECFDF5 0%,#F6F8FA 55%)", display: "flex", alignItems: "center", justifyContent: "center", padding: "32px 16px", boxSizing: "border-box" }}>
      <div style={{ width: "100%", maxWidth: 400, background: "#fff", border: "1px solid #E4E9F0", borderRadius: 20, padding: "30px 28px", boxShadow: "0 18px 50px rgba(16,24,40,.08)", boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
          <span style={{ width: 38, height: 38, borderRadius: 11, background: "#059669", color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 19 }}>{(s.site_name || "B").charAt(0).toUpperCase()}</span>
          <b style={{ fontSize: 19 }}>{s.site_name}</b>
          <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, letterSpacing: ".08em", color: "#047857", background: "#ECFDF5", border: "1px solid #A7F3D0", padding: "4px 8px", borderRadius: 999 }}>2FA</span>
        </div>
        <h1 style={{ fontSize: 22, margin: "14px 0 8px" }}>Xác thực hai lớp</h1>
        <p style={{ color: "#5B6675", fontSize: 14.5, lineHeight: 1.6, margin: 0 }}>
          Nhập mã 6 số trong ứng dụng xác thực của bạn, hoặc một mã khôi phục nếu mất máy.
        </p>
        {err && <div className="form-err" style={{ marginTop: 16 }}>{err}</div>}
        <form action={adminVerifyTotpAction}>
          <label style={lbl}>Mã xác thực</label>
          <input name="code" required style={inp} placeholder="••••••" autoComplete="one-time-code" inputMode="numeric" autoFocus />
          <button type="submit" className="btn btn-primary" style={{ width: "100%", marginTop: 22, padding: "13px 0", fontSize: 15.5 }}>
            Xác thực
          </button>
        </form>
      </div>
    </main>
  );
}
