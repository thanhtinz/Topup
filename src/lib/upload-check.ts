// Kiểm chứng nội dung file tải lên bằng chữ ký byte đầu (magic bytes),
// không tin file.type/tên file do trình duyệt khai (audit P3-18). SVG là
// văn bản: phải chứa thẻ <svg> và không chứa script/handler.

export type SniffedKind = "png" | "jpg" | "webp" | "gif" | "svg" | "ico" | "pdf" | "docx" | "doc";

export function svgIsSafe(text: string): boolean {
  if (/<script[\s>]/i.test(text)) return false;
  if (/<foreignObject[\s>]/i.test(text)) return false;
  if (/\son\w+\s*=/i.test(text)) return false; // onload=, onclick=...
  if (/javascript\s*:/i.test(text)) return false;
  if (/<use[^>]+href\s*=\s*["']https?:/i.test(text)) return false; // tài nguyên ngoài
  return true;
}

export function sniffFileKind(buf: Buffer): SniffedKind | null {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "png";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.length >= 6 && buf.toString("ascii", 0, 4) === "GIF8") return "gif";
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "webp";
  if (buf.length >= 4 && buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && buf[3] === 0x00) return "ico";
  if (buf.length >= 5 && buf.toString("ascii", 0, 5) === "%PDF-") return "pdf";
  if (buf.length >= 8 && buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0) return "doc";
  if (buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) return "docx"; // zip (docx)
  const head = buf.toString("utf8", 0, Math.min(buf.length, 1024)).replace(/^\uFEFF/, "").trimStart();
  if ((head.startsWith("<svg") || head.startsWith("<?xml") || head.startsWith("<!DOCTYPE svg")) && head.includes("<svg")) {
    return svgIsSafe(buf.toString("utf8", 0, Math.min(buf.length, 512 * 1024))) ? "svg" : null;
  }
  return null;
}

/** Đọc file tải lên và xác thực nội dung thuộc danh sách loại cho phép.
 *  Trả { buf, ext } với ext suy từ NỘI DUNG thật, hoặc null nếu không khớp. */
export async function readCheckedUpload(file: File, allowed: SniffedKind[]): Promise<{ buf: Buffer; ext: SniffedKind } | null> {
  const buf = Buffer.from(await file.arrayBuffer());
  const kind = sniffFileKind(buf);
  if (!kind || !allowed.includes(kind)) return null;
  return { buf, ext: kind };
}
