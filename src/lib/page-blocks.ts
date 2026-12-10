import sanitizeHtml from "sanitize-html";

// ===== Khối nội dung của trang Partner công khai (/p/<slug>) — Partner tự kéo thả sắp xếp =====
export type PageBlockType = "text" | "links" | "video" | "image" | "affiliate" | "html";
export interface PageBlock {
  id: string;
  type: PageBlockType;
  title?: string;
  body?: string;
  url?: string;
  items?: Array<{ label: string; url: string }>;
}

const BLOCK_TYPES: PageBlockType[] = ["text", "links", "video", "image", "affiliate", "html"];

export function parseBlocks(json: unknown): PageBlock[] {
  if (!Array.isArray(json)) return [];
  const out: PageBlock[] = [];
  for (const raw of json) {
    if (!raw || typeof raw !== "object") continue;
    const b = raw as Record<string, unknown>;
    const type = String(b.type ?? "") as PageBlockType;
    if (!BLOCK_TYPES.includes(type)) continue;
    const items = Array.isArray(b.items)
      ? (b.items as Array<Record<string, unknown>>)
          .map((it) => ({ label: String(it?.label ?? "").slice(0, 80), url: String(it?.url ?? "").slice(0, 500) }))
          .filter((it) => it.label || it.url)
          .slice(0, 20)
      : undefined;
    out.push({
      id: String(b.id ?? Math.random().toString(36).slice(2, 9)),
      type,
      title: typeof b.title === "string" ? b.title.slice(0, 200) : undefined,
      body: typeof b.body === "string" ? b.body.slice(0, 20000) : undefined,
      url: typeof b.url === "string" ? b.url.slice(0, 1000) : undefined,
      items,
    });
    if (out.length >= 40) break;
  }
  return out;
}

// ===== HTML tuỳ chỉnh: cho phép thẻ trình bày + style nội tuyến an toàn, chặn script/sự kiện/biểu mẫu =====
const SAFE_STYLE_PROPS: Record<string, RegExp[]> = {};
for (const p of [
  "color", "background-color", "font-size", "font-weight", "font-style", "font-family",
  "text-align", "text-decoration", "line-height", "letter-spacing",
  "padding", "padding-top", "padding-bottom", "padding-left", "padding-right",
  "margin", "margin-top", "margin-bottom", "margin-left", "margin-right",
  "border", "border-top", "border-bottom", "border-left", "border-right", "border-radius",
  "width", "max-width", "min-width", "height", "max-height",
  "display", "gap", "row-gap", "column-gap", "justify-content", "align-items", "align-content",
  "flex-wrap", "flex-direction", "box-shadow", "opacity", "overflow",
]) {
  SAFE_STYLE_PROPS[p] = [/^(?!.*(url\s*\(|expression|javascript:|;.*[a-z-]+\s*:.*[;]|<>)).{0,300}$/i];
}
SAFE_STYLE_PROPS["background"] = [/^((?!url\s*\().){0,300}$/i, /^url\(https:\/\/[^\s)]+\)(\s+(center|cover|contain|no-repeat|repeat|top|bottom|left|right|[\d.%]+)){0,4}$/i];
SAFE_STYLE_PROPS["background-image"] = [/^url\(https:\/\/[^\s)]+\)$/i, /^linear-gradient\([^()]*(?:\([^()]*\)[^()]*)*\)$/i, /^none$/i];

export function sanitizePageHtml(html: string): string {
  return sanitizeHtml(String(html ?? "").slice(0, 20000), {
    allowedTags: [
      "p", "br", "strong", "b", "em", "i", "u", "s", "strike", "small", "sub", "sup",
      "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote", "a", "img",
      "hr", "code", "pre", "span", "div", "section", "article", "header", "footer",
      "figure", "figcaption", "table", "thead", "tbody", "tr", "td", "th",
    ],
    allowedAttributes: {
      a: ["href", "title", "target", "rel"],
      img: ["src", "alt", "title", "width", "height", "loading"],
      "*": ["style", "class"],
    },
    allowedStyles: { "*": SAFE_STYLE_PROPS },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: { img: ["http", "https"] },
    transformTags: {
      a: (tagName, attribs) => ({
        tagName,
        attribs: { ...attribs, target: "_blank", rel: "noopener noreferrer nofollow" },
      }),
    },
  }).trim();
}

// ===== CSS tuỳ chỉnh: gắn tiền tố .ppage cho mọi selector để không rò ra ngoài trang Partner =====
function sanitizeDecls(body: string, kf: Map<string, string>): string {
  // Chặn declaration nguy hiểm trong CSS tuỳ chỉnh của Partner (audit P3-24):
  // position fixed/sticky phủ toàn màn hình, z-index khổng lồ, và đổi tên
  // animation theo keyframes đã được tiền tố hoá để không rò ra toàn cục.
  return body
    .split(";")
    .map((decl) => {
      const m = /^(\s*[\w-]+)\s*:\s*([\s\S]*)$/.exec(decl);
      if (!m) return decl;
      const prop = m[1].trim().toLowerCase();
      const val = m[2];
      if (prop === "position" && /(fixed|sticky)/i.test(val)) return "";
      if (prop === "z-index") {
        const num = parseInt(val, 10);
        if (Number.isFinite(num) && num > 999) return `${m[1]}: 999`;
      }
      if (prop === "animation" || prop === "animation-name") {
        let v = val;
        for (const [name, prefixed] of kf) v = v.replace(new RegExp(`\\b${name}\\b`, "g"), prefixed);
        return `${m[1]}:${v}`;
      }
      return decl;
    })
    .filter((d) => d.trim())
    .join(";");
}

export function scopeCss(css: string, kfIn?: Map<string, string>): string {
  const src = String(css ?? "")
    .slice(0, 12000)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/@import[^;]+;/gi, "")
    .replace(/<\/?style[^>]*>/gi, "")
    .replace(/expression\s*\(/gi, "")
    .replace(/javascript\s*:/gi, "");
  // Tên @keyframes là không gian tên TOÀN CỤC: tiền tố hoá mọi keyframes của
  // Partner và viết lại các animation tham chiếu tới chúng (audit P3-24).
  const kf = kfIn ?? new Map<string, string>();
  if (!kfIn) for (const m of src.matchAll(/@keyframes\s+([\w-]+)/gi)) kf.set(m[1], `pp-${m[1]}`);
  let out = "";
  let i = 0;
  const n = src.length;
  while (i < n) {
    const open = src.indexOf("{", i);
    if (open === -1) break;
    const prelude = src.slice(i, open).trim();
    let depth = 1;
    let j = open + 1;
    while (j < n && depth > 0) {
      if (src[j] === "{") depth++;
      else if (src[j] === "}") depth--;
      j++;
    }
    const bodyTxt = src.slice(open + 1, j - 1);
    if (/^@(media|supports)/i.test(prelude)) {
      out += `${prelude}{${scopeCss(bodyTxt, kf)}}`;
    } else if (/^@keyframes/i.test(prelude)) {
      const renamed = prelude.replace(/@keyframes\s+([\w-]+)/i, (_all, name: string) => `@keyframes ${kf.get(name) ?? `pp-${name}`}`);
      out += `${renamed}{${bodyTxt.replace(/position\s*:\s*(fixed|sticky)/gi, "position: absolute")}}`;
    } else if (/^@font-face/i.test(prelude)) {
      // Bỏ hẳn: nạp font ngoài là kênh theo dõi rò rỉ, trang dùng font hệ thống.
    } else if (prelude.startsWith("@")) {
      out += `${prelude}{${bodyTxt}}`;
    } else if (prelude) {
      const scoped = prelude
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => (/^(html|body|:root)\b/i.test(s) ? s.replace(/^(html|body|:root)/i, ".ppage") : `.ppage ${s}`))
        .join(",");
      out += `${scoped}{${sanitizeDecls(bodyTxt, kf)}}`;
    }
    i = j;
  }
  return out;
}

// ===== Video: chỉ nhúng từ các nền tảng lớn, phân tích URL chặt =====
export function videoEmbedUrl(url: string): string | null {
  try {
    const u = new URL(String(url ?? "").trim());
    const host = u.hostname.replace(/^www\.|^m\./, "");
    if (host === "youtube.com" || host === "youtu.be") {
      const id = host === "youtu.be" ? u.pathname.slice(1).split("/")[0] : (u.searchParams.get("v") ?? u.pathname.split("/").filter(Boolean)[1] ?? "");
      return /^[\w-]{6,20}$/.test(id) ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (host === "tiktok.com") {
      const m = u.pathname.match(/\/video\/(\d{6,25})/);
      return m ? `https://www.tiktok.com/embed/v2/${m[1]}` : null;
    }
    if (host === "facebook.com" || host === "fb.watch") {
      return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(u.toString())}&show_text=false`;
    }
    return null;
  } catch {
    return null;
  }
}

export function isHttpUrl(s: string): boolean {
  return /^https?:\/\/\S+$/i.test(String(s ?? "").trim());
}

export function isHexColor(s: string): boolean {
  return /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(String(s ?? "").trim());
}
