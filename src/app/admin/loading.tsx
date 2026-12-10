export default function AdminLoading() {
  return (
    <div aria-busy="true" aria-label="Đang tải" style={{ padding: 8 }}>
      <div className="skl" style={{ height: 30, width: 280, marginBottom: 16 }} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginBottom: 16 }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="skl" style={{ height: 84 }} />
        ))}
      </div>
      <div className="skl" style={{ height: 320 }} />
    </div>
  );
}
