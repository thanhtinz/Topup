// Chống dò mật khẩu: đếm lần đăng nhập sai theo email trong bộ nhớ tiến
// trình (mẫu cùng kiểu với giới hạn tốc độ API key). 10 lần sai trong 15
// phút -> khoá tạm email đó 15 phút, kể cả khi nhập đúng mật khẩu (audit
// P2-11). Đăng nhập đúng trước khi bị khoá thì xoá bộ đếm.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 10;
const fails = new Map<string, number[]>();

function recent(key: string): number[] {
  const now = Date.now();
  const arr = (fails.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (arr.length) fails.set(key, arr);
  else fails.delete(key);
  return arr;
}

export function loginLocked(key: string): boolean {
  return recent(key).length >= MAX_FAILS;
}

export function recordLoginFailure(key: string): void {
  const arr = recent(key);
  arr.push(Date.now());
  fails.set(key, arr);
}

export function clearLoginFailures(key: string): void {
  fails.delete(key);
}
