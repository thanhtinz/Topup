"use client";
import { useEffect, useState } from "react";
import { socialLabel, type PartnerSocial } from "@/lib/brand-partners";

export type ShowcasePartner = {
  id: number;
  name: string;
  logoUrl: string;
  description: string;
  socials: PartnerSocial[];
};

export default function PartnersMarquee({ partners, channelsLabel, closeLabel }: { partners: ShowcasePartner[]; channelsLabel: string; closeLabel: string }) {
  const [selected, setSelected] = useState<ShowcasePartner | null>(null);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSelected(null); };
    document.addEventListener("keydown", onKey);
    document.body.classList.add("modal-open");
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("modal-open");
    };
  }, [selected]);

  if (partners.length === 0) return null;
  const reps = partners.length >= 6 ? 2 : partners.length >= 3 ? 3 : 4;
  const loop = Array.from({ length: reps }, () => partners).flat();
  const duration = Math.max(16, partners.length * reps * 2.6);

  return (
    <>
      <div className="partners-marquee">
        <div className="partners-track" style={{ animationDuration: `${duration}s` }}>
          {loop.map((p, i) => (
            <button key={`${p.id}-${i}`} type="button" className="partner-chip" onClick={() => setSelected(p)} aria-label={p.name}>
              {p.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.logoUrl} alt={p.name} loading="lazy" />
              ) : (
                <span className="partner-chip-letter">{p.name.charAt(0).toUpperCase()}</span>
              )}
              <span className="partner-chip-name">{p.name}</span>
            </button>
          ))}
        </div>
      </div>
      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <div className="modal-card" role="dialog" aria-modal="true" aria-label={selected.name} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <b>{selected.name}</b>
              <button type="button" className="modal-x" aria-label={closeLabel} onClick={() => setSelected(null)}>×</button>
            </div>
            <div className="partner-modal-top">
              {selected.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={selected.logoUrl} alt={selected.name} />
              ) : (
                <span className="partner-chip-letter big">{selected.name.charAt(0).toUpperCase()}</span>
              )}
            </div>
            {selected.description && <p className="partner-modal-desc">{selected.description}</p>}
            {selected.socials.length > 0 && (
              <div className="partner-modal-socials">
                <p className="partner-modal-socials-title">{channelsLabel}</p>
                {selected.socials.map((s, i) => (
                  <a key={i} href={s.url} target="_blank" rel="noopener noreferrer" className="partner-social-row">
                    <span>{socialLabel(s.type)}</span>
                    <span className="partner-social-url">{s.url.replace(/^https?:\/\//, "")}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
