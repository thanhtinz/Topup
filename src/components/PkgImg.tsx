"use client";

export default function PkgImg({ src, alt = "" }: { src: string | null | undefined; alt?: string }) {
  return (
    <img
      src={src || "/no-image.svg"}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={(e) => {
        const t = e.currentTarget;
        if (!t.src.endsWith("/no-image.svg")) t.src = "/no-image.svg";
      }}
    />
  );
}
