import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "./globals.css";
import { getSettings } from "@/lib/settings";
import { cookies } from "next/headers";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings().catch(() => null);
  const title = s?.seo_title || "BNT Game — Nạp game tự động";
  const description = s?.seo_description || "Nạp game nhanh, giá rõ ràng.";
  return {
    metadataBase: new URL("https://bntgame.com"),
    title,
    description,
    keywords: s?.seo_keywords || undefined,
    openGraph: {
      type: "website",
      siteName: s?.site_name || "BNT Game",
      locale: "vi_VN",
      title,
      description,
      images: s?.og_image ? [s.og_image] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: s?.og_image ? [s.og_image] : undefined,
    },
    icons: s?.favicon_url ? { icon: s.favicon_url, apple: s.favicon_url } : undefined,
    appleWebApp: { capable: true, statusBarStyle: "default", title: s?.site_name || "BNT Game" },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FFFFFF",
  colorScheme: "light",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={(await cookies()).get("tp_lang")?.value === "en" ? "en" : "vi"}>
      <body>
        <noscript>
          <iframe src="https://www.googletagmanager.com/ns.html?id=GTM-PLWSJQ2G" height="0" width="0" style={{ display: "none", visibility: "hidden" }} />
        </noscript>
        {children}
        <Script src="https://www.googletagmanager.com/gtm.js?id=GTM-PLWSJQ2G" strategy="afterInteractive" />
        <Script id="gtm-init" strategy="afterInteractive">
          {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());`}
        </Script>
      </body>
    </html>
  );
}
