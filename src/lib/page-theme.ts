// Theme cho trang Partner công khai (/p/<slug>) — theo chuẩn các trình tạo bio
// (Linktree/Beacons): theme mẫu một chạm + kiểu nút + độ bo + font. File THUẦN,
// dùng được ở cả server (trang /p, action) và client (editor + xem trước).

export type BtnStyle = "fill" | "outline" | "soft" | "glass";
export type BtnShape = "square" | "rounded" | "pill";
export type PageFont = "modern" | "serif" | "mono";

export interface PageTheme {
  preset: string;
  btnStyle: BtnStyle;
  btnShape: BtnShape;
  font: PageFont;
}

export const DEFAULT_THEME: PageTheme = { preset: "", btnStyle: "fill", btnShape: "rounded", font: "modern" };

export interface ThemePreset extends PageTheme {
  id: string;
  name: string;
  bgType: "color" | "gradient";
  bgValue: string;
  accent: string;
}

export const THEME_PRESETS: ThemePreset[] = [
  { id: "bnt", name: "BNT Game", preset: "bnt", bgType: "gradient", bgValue: "linear-gradient(160deg,#0B63E5,#7C3AED)", accent: "#0B63E5", btnStyle: "fill", btnShape: "rounded", font: "modern" },
  { id: "midnight", name: "Nửa đêm", preset: "midnight", bgType: "gradient", bgValue: "linear-gradient(165deg,#0B0E1E,#232946)", accent: "#7C8CF8", btnStyle: "glass", btnShape: "pill", font: "modern" },
  { id: "ocean", name: "Đại dương", preset: "ocean", bgType: "gradient", bgValue: "linear-gradient(160deg,#0369A1,#38BDF8)", accent: "#0284C7", btnStyle: "soft", btnShape: "pill", font: "modern" },
  { id: "sunset", name: "Hoàng hôn", preset: "sunset", bgType: "gradient", bgValue: "linear-gradient(160deg,#F97316,#EC4899)", accent: "#EA580C", btnStyle: "fill", btnShape: "rounded", font: "modern" },
  { id: "forest", name: "Rừng xanh", preset: "forest", bgType: "gradient", bgValue: "linear-gradient(160deg,#14532D,#22C55E)", accent: "#16A34A", btnStyle: "outline", btnShape: "rounded", font: "serif" },
  { id: "royal", name: "Hoàng gia", preset: "royal", bgType: "gradient", bgValue: "linear-gradient(160deg,#4C1D95,#9333EA)", accent: "#7C3AED", btnStyle: "glass", btnShape: "rounded", font: "serif" },
  { id: "candy", name: "Kẹo ngọt", preset: "candy", bgType: "gradient", bgValue: "linear-gradient(160deg,#F472B6,#A78BFA)", accent: "#DB2777", btnStyle: "fill", btnShape: "pill", font: "modern" },
  { id: "mono", name: "Đơn sắc", preset: "mono", bgType: "color", bgValue: "#101014", accent: "#101014", btnStyle: "fill", btnShape: "square", font: "mono" },
  { id: "blush", name: "Hồng phấn", preset: "blush", bgType: "color", bgValue: "#FDF2F8", accent: "#DB2777", btnStyle: "soft", btnShape: "pill", font: "serif" },
  { id: "sand", name: "Cát trắng", preset: "sand", bgType: "color", bgValue: "#FAF6EF", accent: "#B45309", btnStyle: "outline", btnShape: "rounded", font: "serif" },
];

const BTN_STYLES: BtnStyle[] = ["fill", "outline", "soft", "glass"];
const BTN_SHAPES: BtnShape[] = ["square", "rounded", "pill"];
const PAGE_FONTS: PageFont[] = ["modern", "serif", "mono"];

export function parseTheme(json: unknown): PageTheme {
  const o = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
  return {
    preset: typeof o.preset === "string" ? o.preset.slice(0, 40) : "",
    btnStyle: BTN_STYLES.includes(o.btnStyle as BtnStyle) ? (o.btnStyle as BtnStyle) : DEFAULT_THEME.btnStyle,
    btnShape: BTN_SHAPES.includes(o.btnShape as BtnShape) ? (o.btnShape as BtnShape) : DEFAULT_THEME.btnShape,
    font: PAGE_FONTS.includes(o.font as PageFont) ? (o.font as PageFont) : DEFAULT_THEME.font,
  };
}

export function fontStack(font: PageFont): string {
  if (font === "serif") return "Georgia, 'Times New Roman', 'Be Vietnam Pro', serif";
  if (font === "mono") return "ui-monospace, 'SF Mono', 'Cascadia Mono', Consolas, monospace";
  return "'Archivo', 'Be Vietnam Pro', system-ui, sans-serif";
}

export const BTN_STYLE_LABEL: Record<BtnStyle, string> = {
  fill: "Đặc",
  outline: "Viền",
  soft: "Bóng mềm",
  glass: "Kính mờ",
};
export const BTN_SHAPE_LABEL: Record<BtnShape, string> = {
  square: "Vuông",
  rounded: "Bo tròn",
  pill: "Viên thuốc",
};
export const FONT_LABEL: Record<PageFont, string> = {
  modern: "Hiện đại",
  serif: "Cổ điển",
  mono: "Mono",
};

/** CSS cho nút liên kết trên trang công khai, theo theme + nền sáng/tối. */
export function linkButtonCss(theme: PageTheme, opts: { light: boolean }): React.CSSProperties {
  const radius = theme.btnShape === "pill" ? 999 : theme.btnShape === "square" ? 8 : 16;
  const base: React.CSSProperties = {
    display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
    minHeight: 56, padding: "14px 20px", borderRadius: radius,
    fontWeight: 650, fontSize: 15.5, textDecoration: "none", textAlign: "center",
    transition: "transform .18s ease, box-shadow .18s ease",
    wordBreak: "break-word",
  };
  switch (theme.btnStyle) {
    case "outline":
      return {
        ...base,
        background: "transparent",
        color: opts.light ? "#182238" : "#FFFFFF",
        border: `2px solid ${opts.light ? "rgba(24,34,56,.75)" : "rgba(255,255,255,.85)"}`,
        boxShadow: "none",
      };
    case "soft":
      return {
        ...base,
        background: opts.light ? "#FFFFFF" : "rgba(255,255,255,.96)",
        color: "#182238",
        border: "1px solid rgba(16,24,40,.05)",
        boxShadow: "0 10px 24px rgba(16,24,40,.18)",
      };
    case "glass":
      return {
        ...base,
        background: opts.light ? "rgba(255,255,255,.55)" : "rgba(255,255,255,.14)",
        color: opts.light ? "#182238" : "#FFFFFF",
        border: `1px solid ${opts.light ? "rgba(24,34,56,.14)" : "rgba(255,255,255,.35)"}`,
        boxShadow: "0 8px 20px rgba(16,24,40,.12)",
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
      };
    default: // fill
      return {
        ...base,
        background: opts.light ? "#FFFFFF" : "rgba(255,255,255,.97)",
        color: "#182238",
        border: "1px solid rgba(16,24,40,.04)",
        boxShadow: "0 4px 14px rgba(16,24,40,.16)",
      };
  }
}
