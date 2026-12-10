import type { NextConfig } from "next";

const STATIC_CACHE = "public, max-age=604800, stale-while-revalidate=86400";

const nextConfig: NextConfig = {
  // Nén do Caddy đảm nhiệm (zstd/gzip) — tắt nén gzip mặc định của Next để Caddy chọn được chuẩn tốt hơn.
  compress: false,
  poweredByHeader: false,
  images: { unoptimized: true },
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  async redirects() {
    // Slug "creator" đã bỏ — toàn bộ chuyển sang Affiliate (trong Partner Portal / trang chương trình).
    return [
      { source: "/creator/dashboard", destination: "/partner/affiliate", permanent: true },
      { source: "/creator/:path*", destination: "/partner/affiliate/:path*", permanent: true },
      { source: "/partner/affiliate/media-kit", destination: "/partner/media-kit", permanent: true },
      { source: "/creators", destination: "/affiliate", permanent: true },
      { source: "/creators/:path*", destination: "/affiliate/:path*", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://www.google-analytics.com",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob: https:",
              "font-src 'self' data:",
              "connect-src 'self' https://www.googletagmanager.com https://www.google-analytics.com",
              "frame-src https://www.youtube.com https://www.youtube-nocookie.com https://www.tiktok.com https://www.facebook.com",
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
              "frame-ancestors 'self'",
              "report-uri https://bntgame.com/api/csp-report",
            ].join("; "),
          },
          {
            key: "Report-To",
            value: JSON.stringify({ group: "csp", max_age: 10886400, endpoints: [{ url: "https://bntgame.com/api/csp-report" }] }),
          },
        ],
      },
      { source: "/covers/:path*", headers: [{ key: "Cache-Control", value: STATIC_CACHE }] },
      { source: "/flags/:path*", headers: [{ key: "Cache-Control", value: STATIC_CACHE }] },
      { source: "/fonts/:path*", headers: [{ key: "Cache-Control", value: STATIC_CACHE }] },
      { source: "/uploads/:path*", headers: [{ key: "Cache-Control", value: STATIC_CACHE }] },
    ];
  },
};
export default nextConfig;
