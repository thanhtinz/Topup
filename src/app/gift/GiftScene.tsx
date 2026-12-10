import type { GiftTemplate } from "@/lib/gift-templates";

export function Motif({ tpl }: { tpl: GiftTemplate }) {
  const a = tpl.accent;
  const b = tpl.accent2;
  const common = { width: 96, height: 96, viewBox: "0 0 100 100", fill: "none", strokeWidth: 3, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (tpl.motif) {
    case "balloons":
      return (
        <svg {...common} stroke={a}>
          <ellipse cx="32" cy="30" rx="17" ry="21" fill={a} fillOpacity="0.18" />
          <ellipse cx="67" cy="23" rx="14" ry="18" fill={b} fillOpacity="0.28" stroke={b} />
          <path d="M32 51c0 10-6 12-6 24M67 41c0 12 6 14 6 28" />
          <circle cx="32" cy="51" r="2.6" fill={a} stroke="none" />
          <circle cx="67" cy="41" r="2.6" fill={b} stroke="none" />
          <path d="M18 24c3-5 8-8 13-8M57 15c3-4 7-6 11-6" stroke="#fff" strokeOpacity="0.85" strokeWidth="4" />
        </svg>
      );
    case "tree":
      return (
        <svg {...common} stroke="#166534">
          <path d="M50 10l15 22h-7l17 24H25l17-24h-7L50 10Z" fill="#166534" fillOpacity="0.16" />
          <path d="M50 56v24M37 88h26" stroke="#92400E" />
          <path d="m50 2 1.8 3.8 4.2.6-3 3 .7 4.1L50 11.6l-3.7 1.9.7-4.1-3-3 4.2-.6L50 2Z" fill="#F59E0B" stroke="none" />
          <circle cx="50" cy="34" r="3.2" fill={a} stroke="none" />
          <circle cx="39" cy="50" r="3.2" fill={b} stroke="none" />
          <circle cx="62" cy="52" r="3.2" fill={a} stroke="none" />
          <circle cx="51" cy="63" r="2.6" fill={b} stroke="none" />
        </svg>
      );
    case "lantern":
      return (
        <svg {...common} stroke={a}>
          <path d="M50 4v12" stroke={b} />
          <rect x="40" y="14" width="20" height="6" rx="2" fill={b} stroke="none" />
          <ellipse cx="50" cy="47" rx="31" ry="27" fill={a} fillOpacity="0.16" />
          <path d="M50 20v54M31 28c-8 11-8 27 0 38M69 28c8 11 8 27 0 38" />
          <circle cx="50" cy="47" r="9" fill={b} fillOpacity="0.3" stroke={b} />
          <rect x="40" y="74" width="20" height="6" rx="2" fill={b} stroke="none" />
          <path d="M50 80v8M43 94l7-6 7 6" stroke={b} />
        </svg>
      );
    case "hearts":
      return (
        <svg {...common} stroke={a}>
          <path d="M37 80S12 61 12 40a13.5 13.5 0 0 1 25-7.4A13.5 13.5 0 0 1 62 40c0 21-25 40-25 40Z" fill={a} fillOpacity="0.18" />
          <path d="M73 86s-14-10.5-14-21a7.5 7.5 0 0 1 14-4.2A7.5 7.5 0 0 1 87 65c0 10.5-14 21-14 21Z" fill={b} fillOpacity="0.3" stroke={b} />
          <path d="M24 36c1-4 4-7 8-8" stroke="#fff" strokeOpacity="0.9" strokeWidth="4" />
        </svg>
      );
    case "stars":
      return (
        <svg {...common} stroke={a}>
          <path d="m50 8 8.5 18.5L79 29l-15 13.5 4.5 20L50 52l-18.5 10.5L36 42.5 21 29l20.5-2.5L50 8Z" fill={b} fillOpacity="0.3" stroke={b} />
          <circle cx="16" cy="76" r="3.2" fill={a} stroke="none" />
          <circle cx="86" cy="70" r="3.2" fill={a} stroke="none" />
          <path d="M10 90h18M74 90h18" />
          <path d="M84 18v10M79 23h10M14 22v8M10 26h8" stroke={b} />
        </svg>
      );
    case "confetti":
      return (
        <svg {...common} stroke={a}>
          <path d="M18 86 44 38l11 7-21 47-16-6Z" fill={a} fillOpacity="0.16" />
          <path d="M30 82l14-6" stroke={b} />
          <path d="M60 18l5 9M79 10v11M92 28l-9 5M69 38l9 2" stroke={b} />
          <circle cx="87" cy="52" r="3.4" fill={a} stroke="none" />
          <circle cx="63" cy="62" r="3.4" fill={b} stroke="none" />
          <path d="M54 80c7-2 9-9 7-16" />
        </svg>
      );
    default:
      return (
        <svg {...common} stroke={a}>
          <rect x="16" y="40" width="68" height="15" rx="4" fill={b} fillOpacity="0.22" stroke={b} />
          <path d="M23 55v33h54V55M50 40v48" />
          <path d="M50 40H35a9.5 9.5 0 1 1 9.5-9.5C44.5 35.5 50 40 50 40ZM50 40h15a9.5 9.5 0 1 0-9.5-9.5C55.5 35.5 50 40 50 40Z" stroke={b} />
        </svg>
      );
  }
}

const DECO_POS = [
  { left: "2%", size: 15, delay: "0s", dur: "11s" },
  { left: "7%", size: 9, delay: "3.1s", dur: "13s" },
  { left: "12%", size: 12, delay: "6.2s", dur: "10s" },
  { left: "17%", size: 8, delay: "1.4s", dur: "14s" },
  { left: "22%", size: 13, delay: "4.8s", dur: "12s" },
  { left: "28%", size: 9, delay: "8s", dur: "11s" },
  { left: "33%", size: 11, delay: "2.2s", dur: "13.5s" },
  { left: "39%", size: 8, delay: "5.5s", dur: "10.5s" },
  { left: "44%", size: 14, delay: "0.6s", dur: "12.5s" },
  { left: "50%", size: 9, delay: "7.1s", dur: "11.5s" },
  { left: "55%", size: 12, delay: "3.8s", dur: "10s" },
  { left: "61%", size: 8, delay: "9s", dur: "14s" },
  { left: "66%", size: 13, delay: "1.9s", dur: "12s" },
  { left: "72%", size: 9, delay: "5.9s", dur: "13s" },
  { left: "77%", size: 12, delay: "2.7s", dur: "11s" },
  { left: "83%", size: 8, delay: "7.7s", dur: "10.5s" },
  { left: "88%", size: 14, delay: "0.3s", dur: "12.5s" },
  { left: "93%", size: 10, delay: "4.4s", dur: "13.5s" },
  { left: "97%", size: 12, delay: "6.8s", dur: "11s" },
];

export function Deco({ tpl }: { tpl: GiftTemplate }) {
  return (
    <div className="gift-deco" aria-hidden>
      {DECO_POS.map((p, i) => {
        const color = tpl.deco[i % tpl.deco.length];
        const shape =
          tpl.motif === "hearts" ? (
            <svg width={p.size + 6} height={p.size + 6} viewBox="0 0 24 24" fill={color} opacity="0.75">
              <path d="M12 21S3 15 3 8.8A4.8 4.8 0 0 1 12 6a4.8 4.8 0 0 1 9 2.8C21 15 12 21 12 21Z" />
            </svg>
          ) : tpl.motif === "stars" ? (
            <svg width={p.size + 4} height={p.size + 4} viewBox="0 0 24 24" fill={color} opacity="0.8">
              <path d="m12 2 2.6 6.2L21 9l-5 4.4 1.5 6.6L12 16.7 6.5 20 8 13.4 3 9l6.4-.8L12 2Z" />
            </svg>
          ) : tpl.motif === "tree" || tpl.motif === "lantern" ? (
            <span style={{ display: "block", width: p.size * 0.55, height: p.size * 0.55, borderRadius: "50%", background: color, opacity: 0.85, boxShadow: `0 0 ${p.size}px ${color}` }} />
          ) : (
            <span
              style={{
                display: "block", width: p.size * 0.62, height: p.size, borderRadius: 3,
                background: color, opacity: 0.8, transform: `rotate(${(i * 47) % 70 - 35}deg)`,
              }}
            />
          );
        return (
          <span key={i} className="gift-deco-item" style={{ left: p.left, animationDelay: p.delay, animationDuration: p.dur }}>
            {shape}
          </span>
        );
      })}
    </div>
  );
}


export function GiftStyles() {
  return <style>{`
        .gift-scene{position:relative;overflow:hidden;min-height:100dvh;padding:64px 16px 56px;display:flex;flex-direction:column;align-items:center;justify-content:center}
        .gift-scene::before{content:"";position:absolute;inset:0;background-image:radial-gradient(rgba(255,255,255,.35) 1.2px,transparent 1.3px);background-size:26px 26px;opacity:.35;pointer-events:none}
        .gift-scene::after{content:"";position:absolute;inset:0;background:radial-gradient(120% 90% at 50% 40%,transparent 55%,rgba(15,5,25,.28) 100%);pointer-events:none}
        .gift-deco{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:1}
        .gift-deco-item{position:absolute;top:-44px;animation-name:gift-fall;animation-timing-function:linear;animation-iteration-count:infinite;will-change:transform}
        @keyframes gift-fall{0%{transform:translate3d(0,0,0) rotate(0deg);opacity:0}7%{opacity:1}50%{transform:translate3d(14px,58vh,0) rotate(170deg)}93%{opacity:1}100%{transform:translate3d(-8px,118vh,0) rotate(340deg);opacity:0}}
        .gift-glow{position:absolute;left:50%;top:44%;width:760px;height:760px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle,var(--ga-glow) 0%,transparent 62%);pointer-events:none;z-index:0}
        .gift-card{position:relative;z-index:2;width:100%;max-width:600px;border-radius:30px;box-shadow:0 40px 90px rgba(20,8,35,.34),0 6px 22px rgba(20,8,35,.18);animation:gift-rise .75s cubic-bezier(.2,.9,.3,1.15) both}
        @keyframes gift-rise{from{opacity:0;transform:translateY(38px) scale(.965)}to{opacity:1;transform:none}}
        .gift-frame{position:absolute;inset:11px;border:1.5px solid var(--ga-soft);border-radius:22px;pointer-events:none}
        .gift-frame::before,.gift-frame::after{content:"";position:absolute;width:9px;height:9px;background:var(--gb);transform:rotate(45deg)}
        .gift-frame::before{top:-5.5px;left:50%;margin-left:-4.5px}
        .gift-frame::after{bottom:-5.5px;left:50%;margin-left:-4.5px}
        .gift-art{display:block;width:100%;aspect-ratio:2.15/1;object-fit:cover;object-position:center 42%}
        .gift-artwrap{position:relative;border-radius:30px 30px 0 0;overflow:hidden}
        .gift-artwrap::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,transparent 62%,rgba(20,8,35,.14));pointer-events:none}
        .gift-bow{position:absolute;top:-27px;left:50%;transform:translateX(-50%);z-index:3;filter:drop-shadow(0 8px 14px rgba(20,8,35,.3));animation:gift-bob 3.6s ease-in-out infinite}
        .gift-medallion{position:relative;width:148px;height:148px;margin:6px auto 0;border-radius:50%;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 32% 26%,#fff 0%,var(--ga-tint) 58%,var(--ga-soft) 100%);box-shadow:0 18px 40px var(--ga-shadow),inset 0 0 0 7px #fff,inset 0 0 0 9px var(--ga-soft);animation:gift-bob 3.6s ease-in-out infinite}
        @keyframes gift-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}
        .gift-headline{font-family:Archivo,'Be Vietnam Pro',sans-serif;font-weight:800;letter-spacing:-.015em;background:linear-gradient(115deg,var(--ga) 20%,var(--gb) 90%);-webkit-background-clip:text;background-clip:text;color:transparent}
        .gift-divider{display:flex;align-items:center;gap:12px;justify-content:center;margin:16px auto 4px;max-width:280px}
        .gift-divider::before,.gift-divider::after{content:"";flex:1;height:1.5px;background:linear-gradient(90deg,transparent,var(--ga-soft))}
        .gift-divider::after{background:linear-gradient(90deg,var(--ga-soft),transparent)}
        .gift-divider i{width:8px;height:8px;background:var(--gb);transform:rotate(45deg);flex:none}
        .gift-ticket{position:relative;border:2px dashed var(--ga-soft);border-radius:22px;background:linear-gradient(180deg,#fff,var(--ga-tint));box-shadow:inset 0 1px 0 #fff}
        .gift-ticket::before,.gift-ticket::after{content:"";position:absolute;top:50%;width:24px;height:24px;border-radius:50%;background:var(--gift-card-bg);border:2px dashed var(--ga-soft);transform:translateY(-50%);z-index:1}
        .gift-ticket::before{left:-14px;border-left-color:transparent}
        .gift-ticket::after{right:-14px;border-right-color:transparent}
        .gift-perf{border-top:2px dashed var(--ga-soft);margin:18px -22px 0;padding:16px 22px 0}
        .gift-msg{font-family:Georgia,'Times New Roman',serif;font-style:italic}
        .gift-cta{position:relative;overflow:hidden;transition:transform .15s ease,box-shadow .15s ease}
        .gift-cta::after{content:"";position:absolute;top:0;left:-80%;width:55%;height:100%;background:linear-gradient(105deg,transparent,rgba(255,255,255,.45),transparent);transform:skewX(-20deg);animation:gift-shine 2.8s ease-in-out infinite}
        @keyframes gift-shine{0%,55%{left:-80%}100%{left:130%}}
        .gift-cta:hover{transform:translateY(-2px)}
        .gift-cta:active{transform:translateY(0)}
        .gift-form input,.gift-form select{height:54px;border-radius:15px;font-size:16px;background:#fff}
        .gift-form input:focus,.gift-form select:focus{outline:none;border-color:var(--ga);box-shadow:0 0 0 4px var(--ga-soft)}
        .gift-brand{position:relative;z-index:2;margin-top:26px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;font-size:12px}
        @media (prefers-reduced-motion:reduce){.gift-deco-item,.gift-medallion,.gift-card,.gift-bow,.gift-cta::after{animation:none}}
        @media (max-width:560px){.gift-scene{padding:48px 12px 44px}.gift-medallion{width:120px;height:120px}.gift-inner{padding:34px 22px 28px !important}}
      `}</style>;
}
