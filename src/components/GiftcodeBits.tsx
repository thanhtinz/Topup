"use client";

import { useState } from "react";

export function CopyCode({ code, copyLabel, copiedLabel }: { code: string; copyLabel: string; copiedLabel: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={done ? "gc-copy on" : "gc-copy"}
      onClick={async () => {
        try { await navigator.clipboard.writeText(code); } catch { }
        setDone(true);
        setTimeout(() => setDone(false), 1600);
      }}
    >
      {done ? copiedLabel : copyLabel}
    </button>
  );
}
