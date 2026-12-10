/**
 * Ánh xạ tên game lệch của nhà cung cấp về tên game chuẩn (lệnh Tín
 * 2026-11-26: mấy game giống nhau thì lấy tên chuẩn, ảnh logo, banner,
 * ảnh gói cho đồng bộ). Các nguồn gọi cùng một game bằng nhiều tên khác
 * nhau ("Idv Top Up" = Identity V, bản "(Quốc Tế)" của ERIS, bản Garena,
 * bản khu vực...) — nếu không ánh xạ, mỗi tên lệch sinh một game riêng
 * trong kho. Đường đồng bộ tra bảng này TRƯỚC khi tìm/tạo game, nên gói
 * của nguồn nào cũng đổ về đúng game chuẩn.
 * Khoá: tên game sau bước làm sạch của đồng bộ, viết thường.
 */
const GAME_ALIASES: Record<string, string> = {
  "honor of kings (quốc tế)": "Honor of Kings",
  "arknight: endfield": "Arknights: Endfield",
  "idv top up": "Identity V",
  "modern warships": "Modern Warships: Naval Battles",
  "where wind meet pc": "Where Winds Meet",
  "where winds meet top up": "Where Winds Meet",
  "wuthering waves top up": "Wuthering Waves",
  "zenless zone zero top up": "Zenless Zone Zero",
  "super sus goldstars": "Super Sus",
  "wild rift wild cores": "Wild Rift",
  "ragnarok x": "Ragnarok X: Next Generation",
  "undawn global": "Undawn",
  "garena undawn": "Undawn",
  "garena delta force": "Delta Force",
  "mobile legends (united states)": "Mobile Legends",
  "legend of neverland (naeu)": "Legend of Neverland",
  "honkai impact 3 sea": "Honkai Impact 3rd",
  "legends of runeterra (united states)": "Legends of Runeterra",
  "teamfight tactics": "TFT Mobile",
};

/** Tên chuẩn của một game theo bảng ánh xạ; không có thì giữ nguyên. */
export function canonicalGameName(name: string): string {
  return GAME_ALIASES[name.trim().toLowerCase()] ?? name;
}

/**
 * Nền tảng suy từ tên game gốc của nhà cung cấp: bản PC/Mobile thường bị
 * tách thành game riêng ở phía nguồn ("Where Wind Meet PC", "TFT
 * Mobile"...). Sau khi gộp về game chuẩn, gói giữ nhãn nền tảng này để
 * phía khách có chỗ chọn PC/Mobile trong panel mua. Tên không nói rõ
 * nền tảng thì để trống (gói dùng chung cả hai nền tảng).
 */
const ALIAS_PLATFORM: Record<string, string> = {
  "teamfight tactics": "PC",
};

export function platformOfGameName(name: string): string {
  const n = name.trim().toLowerCase();
  if (ALIAS_PLATFORM[n]) return ALIAS_PLATFORM[n];
  if (/\bpc\b/.test(n)) return "PC";
  if (/\bmobile\b/.test(n)) return "Mobile";
  return "";
}
