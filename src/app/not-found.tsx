import Link from "next/link";

export default function NotFound() {
  return (
    <main style={{ minHeight: "70vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "48px 20px", fontFamily: "inherit" }}>
      <div style={{ textAlign: "center", maxWidth: 520 }}>
        <p style={{ fontSize: 64, fontWeight: 800, margin: 0, color: "#0B63E5", letterSpacing: -2 }}>404</p>
        <h1 style={{ fontSize: 24, margin: "10px 0 8px" }}>Không tìm thấy trang</h1>
        <p style={{ color: "#5B6B7C", lineHeight: 1.6, margin: "0 0 22px" }}>
          Trang bạn tìm không tồn tại hoặc đã được di chuyển. Kiểm tra lại đường link, hoặc quay về trang chủ để tiếp tục nạp game.
        </p>
        <p style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap", margin: 0 }}>
          <Link href="/" style={{ background: "#0B63E5", color: "#fff", padding: "11px 20px", borderRadius: 10, fontWeight: 600, textDecoration: "none" }}>Về trang chủ</Link>
          <Link href="/games" style={{ background: "#EEF2F7", color: "#1F2A37", padding: "11px 20px", borderRadius: 10, fontWeight: 600, textDecoration: "none" }}>Xem tất cả game</Link>
          <Link href="/support" style={{ background: "#EEF2F7", color: "#1F2A37", padding: "11px 20px", borderRadius: 10, fontWeight: 600, textDecoration: "none" }}>Liên hệ hỗ trợ</Link>
        </p>
      </div>
    </main>
  );
}
