"use client";

export default function AdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div style={{ padding: "48px 24px", textAlign: "center" }}>
      <h1 style={{ fontSize: 22, margin: "0 0 8px" }}>Trang quản trị gặp lỗi</h1>
      <p style={{ color: "#68707A", margin: "0 0 20px" }}>Thử tải lại trang. Nếu lỗi lặp lại, kiểm tra log service bntgame trên VPS.</p>
      <button onClick={() => reset()} className="btn btn-dark" type="button">Thử lại</button>
    </div>
  );
}
