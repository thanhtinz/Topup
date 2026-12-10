"use client";
import { useMemo, useRef, useState } from "react";

type GameOpt = { id: number; name: string };

// Ô chọn phạm vi giảm giá: để trống = toàn site; gõ để tìm game (kho có
// ~200 game nên select thường không dùng nổi) rồi bấm chọn đúng 1 game.
// Giá trị gửi đi qua hidden input "scope": "all" hoặc id của game.
export default function GameScopePicker({ games }: { games: GameOpt[] }) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<GameOpt | null>(null);
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return games.slice(0, 12);
    return games.filter((g) => g.name.toLowerCase().includes(q)).slice(0, 12);
  }, [games, query]);

  const pick = (g: GameOpt) => {
    setSelected(g);
    setQuery(g.name);
    setOpen(false);
  };
  const clear = () => {
    setSelected(null);
    setQuery("");
    inputRef.current?.focus();
  };

  return (
    <div style={{ position: "relative" }}>
      <input type="hidden" name="scope" value={selected ? String(selected.id) : "all"} />
      <input
        ref={inputRef}
        value={query}
        placeholder="Gõ tên game để tìm… (để trống = toàn site)"
        autoComplete="off"
        onChange={(e) => { setQuery(e.target.value); setSelected(null); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open && !selected && (
        <div style={{
          position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, zIndex: 30,
          background: "#fff", border: "1px solid #D8DFEA", borderRadius: 10,
          boxShadow: "0 12px 30px rgba(16,24,40,.14)", maxHeight: 264, overflowY: "auto",
        }}>
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); clear(); setOpen(false); }}
            style={{ display: "block", width: "100%", textAlign: "left", padding: "9px 12px", background: "#F7F9FC", border: 0, borderBottom: "1px solid #EEF1F6", font: "inherit", fontSize: 13.5, fontWeight: 600, cursor: "pointer" }}
          >
            Toàn site (mọi game)
          </button>
          {matches.length === 0 && (
            <div style={{ padding: "9px 12px", fontSize: 13.5, opacity: 0.65 }}>Không tìm thấy game nào khớp.</div>
          )}
          {matches.map((g) => (
            <button
              key={g.id}
              type="button"
              onMouseDown={(e) => { e.preventDefault(); pick(g); }}
              style={{ display: "block", width: "100%", textAlign: "left", padding: "9px 12px", background: "#fff", border: 0, borderBottom: "1px solid #F2F4F8", font: "inherit", fontSize: 13.5, cursor: "pointer" }}
            >
              {g.name}
            </button>
          ))}
        </div>
      )}
      <div style={{ fontSize: 12.5, marginTop: 6, opacity: 0.75 }}>
        {selected ? <>Đang chọn: <b>chỉ game {selected.name}</b> — <button type="button" onClick={clear} style={{ background: "none", border: 0, padding: 0, font: "inherit", color: "inherit", textDecoration: "underline", cursor: "pointer" }}>xoá chọn</button></> : "Để trống ô này = giảm cho toàn site."}
      </div>
    </div>
  );
}
