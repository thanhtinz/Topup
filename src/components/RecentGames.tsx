"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type RecentGame = { slug: string; name: string; cover: string };

export function TrackRecentGame({ slug, name, cover }: RecentGame) {
  useEffect(() => {
    try {
      const raw = localStorage.getItem("bnt-recent-games");
      const list: RecentGame[] = raw ? JSON.parse(raw) : [];
      const next = [{ slug, name, cover }, ...list.filter((g) => g.slug !== slug)].slice(0, 12);
      localStorage.setItem("bnt-recent-games", JSON.stringify(next));
    } catch {}
  }, [slug, name, cover]);
  return null;
}

export default function RecentGames({ lang }: { lang: string }) {
  const [games, setGames] = useState<RecentGame[]>([]);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("bnt-recent-games");
      const list: RecentGame[] = raw ? JSON.parse(raw) : [];
      setGames(list.filter((g) => g.slug && g.name).slice(0, 8));
    } catch {}
  }, []);
  if (games.length === 0) return null;
  return (
    <section className="section" style={{ paddingTop: 0 }}>
      <div className="container">
        <div className="section-head">
          <div>
            <h2>{lang === "en" ? "Recently viewed" : "Xem gần đây"}</h2>
            <p>{lang === "en" ? "Pick up where you left off" : "Tiếp tục từ nơi bạn đã xem"}</p>
          </div>
        </div>
        <div style={{ display: "flex", gap: 14, overflowX: "auto", paddingBottom: 8, scrollbarWidth: "none" }} className="gift-picker">
          {games.map((g) => (
            <Link
              key={g.slug}
              href={`/game/${g.slug}`}
              style={{ flex: "none", width: 132, textDecoration: "none", color: "inherit" }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={g.cover || "/no-image.svg"}
                alt={g.name}
                style={{ width: 132, height: 132, objectFit: "cover", borderRadius: 16, display: "block", background: "#F3EFE6" }}
                loading="lazy"
              />
              <span style={{ display: "block", marginTop: 8, fontWeight: 700, fontSize: 14, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {g.name}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
