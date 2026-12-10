"use client";
import { useState, useTransition } from "react";
import { toggleGameNotifyAction } from "@/app/(site)/account/engage-actions";
import type { Dict } from "@/lib/i18n";

export default function GameNotifyBtn({ gameId, initial, loggedIn, t }: { gameId: number; initial: boolean; loggedIn: boolean; t: Dict }) {
  const [subbed, setSubbed] = useState(initial);
  const [pending, start] = useTransition();
  const bell = (filled: boolean) => (
    <svg width="17" height="17" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
  );
  if (!loggedIn) {
    return (
      <a className="wish-btn" href="/login" aria-label={t.x_notify_login}>
        {bell(false)}
        <span className="wish-label">{t.x_notify}</span>
      </a>
    );
  }
  return (
    <button
      type="button"
      className={`wish-btn ${subbed ? "on" : ""}`}
      disabled={pending}
      aria-pressed={subbed}
      aria-label={subbed ? t.x_notify_off : t.x_notify_on_aria}
      title={t.x_notify_title}
      onClick={() => start(async () => { const r = await toggleGameNotifyAction({ gameId }); if (r.ok) setSubbed(r.subbed); })}
    >
      {bell(subbed)}
      <span className="wish-label">{subbed ? t.x_notify_on : t.x_notify}</span>
    </button>
  );
}
