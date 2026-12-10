"use client";
import { useState, useTransition } from "react";
import { toggleWishlistAction } from "@/app/(site)/account/engage-actions";
import type { Dict } from "@/lib/i18n";

export default function WishlistBtn({ gameId, initial, loggedIn, t }: { gameId: number; initial: boolean; loggedIn: boolean; t: Dict }) {
  const [wished, setWished] = useState(initial);
  const [pending, start] = useTransition();
  const heart = (filled: boolean) => (
    <svg width="17" height="17" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" /></svg>
  );
  if (!loggedIn) {
    return (
      <a className="wish-btn" href="/login" aria-label={t.x_wish_login}>
        {heart(false)}
        <span className="wish-label">{t.x_wish}</span>
      </a>
    );
  }
  return (
    <button
      type="button"
      className={`wish-btn ${wished ? "on" : ""}`}
      disabled={pending}
      aria-pressed={wished}
      aria-label={wished ? t.x_wish_remove : t.x_wish_add}
      onClick={() => start(async () => { const r = await toggleWishlistAction({ gameId }); if (r.ok) setWished(r.wished); })}
    >
      {heart(wished)}
      <span className="wish-label">{wished ? t.x_wished : t.x_wish}</span>
    </button>
  );
}
