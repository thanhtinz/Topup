export function fmtUSD(cents: number): string {
  return "$" + (cents / 100).toFixed(2);
}

export function fmtVND(cents: number, rate: number): string {
  const vnd = Math.round((cents / 100) * rate);
  return vnd.toLocaleString("vi-VN").replace(/,/g, ".") + " ₫";
}

// Làm tròn LÊN nhưng trừ epsilon 1e-6 trước: lỗi float khiến tích vốn đúng
// bằng số nguyên về mặt toán học lại nhỉnh hơn một chút (0.55 * 100 =
// 55.00000000000001, 1000 * 1.07 = 1070.0000000000002) — ceil thường sẽ cộng
// oan 1¢. Phần lẻ thật (nửa cent, lẻ quy đổi tỉ giá...) luôn lớn hơn 1e-6
// rất nhiều nên vẫn tròn lên đúng ý đồ "không bao giờ ghi thiếu chi phí".
export function ceilMoney(x: number): number {
  return Math.ceil(x - 1e-6);
}

export function priceWithMarkup(costCents: number, markupPercent: number): number {
  return ceilMoney(costCents * (1 + markupPercent / 100));
}

export function parseMoneyToCents(input: string): number | null {
  const n = Number(String(input).replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100);
}
