"use client";
import { useState } from "react";
import { SOCIAL_TYPES, type PartnerSocial } from "@/lib/brand-partners";

export default function SocialsEditor({ initial }: { initial: PartnerSocial[] }) {
  const [rows, setRows] = useState<PartnerSocial[]>(initial.length ? initial : [{ type: "facebook", url: "" }]);
  return (
    <div style={{ display: "grid", gap: 8 }}>
      {rows.map((r, i) => (
        <div key={i} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <select
            name="socialType"
            style={{ width: 170, flexShrink: 0 }}
            value={r.type}
            onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, type: e.target.value } : x)))}
          >
            {SOCIAL_TYPES.map((s) => (
              <option key={s.key} value={s.key}>{s.label}</option>
            ))}
          </select>
          <input
            name="socialUrl"
            value={r.url}
            onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))}
            placeholder="https://…"
            style={{ flex: 1, minWidth: 220 }}
          />
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((_, j) => j !== i) : [{ type: "facebook", url: "" }]))}
          >
            Xoá kênh
          </button>
        </div>
      ))}
      <div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setRows((rs) => (rs.length >= 12 ? rs : [...rs, { type: "website", url: "" }]))}
        >
          + Thêm kênh
        </button>
      </div>
    </div>
  );
}
