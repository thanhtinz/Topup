#!/usr/bin/env python3
"""Chuyển APNG hiệu ứng hồ sơ Discord (chạy 1 lần rồi dừng ở khung trong
suốt) sang WebP động LẶP VÔ HẠN (loop=0). Nội dung giữ nguyên bản render
của Discord, chỉ đổi vòng lặp. Dùng: apng-to-loop-webp.py <in.png> <out.webp>
Thoát 0 khi thành công; khác 0 khi file không phải APNG hợp lệ."""
import sys

from PIL import Image, ImageSequence


def main() -> int:
    if len(sys.argv) != 3:
        print("usage: apng-to-loop-webp.py <in.png> <out.webp>", file=sys.stderr)
        return 2
    src, dst = sys.argv[1], sys.argv[2]
    im = Image.open(src)
    if not getattr(im, "is_animated", False) or im.n_frames < 2:
        print("not an animated APNG", file=sys.stderr)
        return 1
    frames = []
    durations = []
    for frame in ImageSequence.Iterator(im):
        frames.append(frame.convert("RGBA"))
        durations.append(int(frame.info.get("duration", 100)) or 100)
    frames[0].save(
        dst,
        format="WEBP",
        save_all=True,
        append_images=frames[1:],
        duration=durations,
        loop=0,
        method=4,
        quality=82,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
