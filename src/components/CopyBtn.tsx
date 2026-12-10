"use client";
import { useState } from "react";
import type { Dict } from "@/lib/i18n";

export default function CopyBtn({ text, label, t }: { text: string; label?: string; t: Dict }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-primary btn-sm"
      onClick={async () => {
        try { await navigator.clipboard.writeText(text); } catch { }
        setDone(true);
        setTimeout(() => setDone(false), 1800);
      }}
    >
      {done ? t.x_copied : (label ?? t.x_copy_code)}
    </button>
  );
}
