"use client";
import { useState } from "react";

export default function CopyGiftLink({ url, copyLabel, copiedLabel }: { url: string; copyLabel: string; copiedLabel: string }) {
  const [copied, setCopied] = useState(false);
  const enc = encodeURIComponent(url);
  const shares = [
    { name: "Messenger", href: `fb-messenger://share/?link=${enc}` },
    { name: "Zalo", href: `https://zalo.me/share?url=${enc}` },
    { name: "Telegram", href: `https://t.me/share/url?url=${enc}` },
    { name: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${enc}` },
  ];
  return (
    <span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      <input
        readOnly
        value={url}
        onFocus={(e) => e.currentTarget.select()}
        style={{ width: 300, maxWidth: "70vw", height: 36, border: "1px solid var(--line)", borderRadius: 10, padding: "0 10px", fontFamily: "inherit", fontSize: 13 }}
      />
      <button
        type="button"
        className="btn btn-outline btn-sm"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
          } catch { }
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? copiedLabel : copyLabel}
      </button>
      {shares.map((sh) => (
        <a key={sh.name} className="btn btn-outline btn-sm" href={sh.href} target="_blank" rel="noreferrer">
          {sh.name}
        </a>
      ))}
    </span>
  );
}
