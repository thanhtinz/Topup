"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { GiftcodeSyncState } from "@/lib/giftcodes";

export default function GcSyncButton({ initial }: { initial: GiftcodeSyncState }) {
  const router = useRouter();
  const [st, setSt] = useState<GiftcodeSyncState>(initial);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const refreshed = useRef(false);

  const stop = useCallback(() => { if (timer.current) { clearInterval(timer.current); timer.current = null; } }, []);

  const poll = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/giftcodes/sync", { cache: "no-store" });
      if (!r.ok) return;
      const j = (await r.json()) as GiftcodeSyncState;
      setSt(j);
      if (j.status !== "running") {
        stop();
        if (!refreshed.current) { refreshed.current = true; setTimeout(() => router.refresh(), 1000); }
      }
    } catch { }
  }, [router, stop]);

  useEffect(() => {
    if (st.status === "running" && !timer.current) timer.current = setInterval(poll, 2500);
    return stop;
  }, [st.status, poll, stop]);

  const start = async () => {
    refreshed.current = false;
    const r = await fetch("/api/admin/giftcodes/sync", { method: "POST" });
    if (r.ok) setSt((await r.json()) as GiftcodeSyncState);
  };

  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
      <button type="button" className="btn btn-primary" onClick={start} disabled={st.status === "running"}>
        {st.status === "running" ? "Đang đồng bộ…" : "Đồng bộ ngay (40 trang)"}
      </button>
      <span className="muted" style={{ fontSize: 13 }}>
        {st.status === "done" && st.finishedAt ? `Lần cuối: xử lý ${st.processed} trang, nhập ${st.imported} game` : ""}
        {st.status === "error" ? `Lỗi: ${st.message}` : ""}
        {st.status === "running" ? "Đang lấy dữ liệu từ RallyCodes…" : ""}
      </span>
    </span>
  );
}
