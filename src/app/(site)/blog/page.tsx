import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { getPrefs } from "@/lib/prefs";
import { dict } from "@/lib/i18n";
import { pPart, type PDict } from "@/lib/i18n-parts/p";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const prefs = await getPrefs();
  const t = { ...dict(prefs.lang), ...pPart(prefs.lang) };
  return { title: t.p_blog_meta_title, description: t.p_blog_meta_desc };
}

function catLabel(cat: string, t: PDict) {
  return cat === "HUONG_DAN" ? t.p_blog_cat_guide : cat === "SU_KIEN" ? t.p_blog_cat_event : t.p_blog_cat_news;
}

export default async function BlogPage() {
  const prefs = await getPrefs();
  const t = { ...dict(prefs.lang), ...pPart(prefs.lang) };
  const locale = prefs.lang === "en" ? "en-US" : "vi-VN";
  const posts = await prisma.post.findMany({
    where: { published: true },
    orderBy: { publishedAt: "desc" },
    take: 30,
    select: { slug: true, title: true, excerpt: true, coverUrl: true, category: true, publishedAt: true },
  });
  return (
    <main className="bsx">
      <div className="container" style={{ maxWidth: 1000, paddingTop: 28, paddingBottom: 52 }}>
        <h1 style={{ fontSize: 26, marginBottom: 6 }}>{t.p_blog_title}</h1>
        <p className="muted" style={{ marginBottom: 20 }}>{t.p_blog_sub}</p>
        {posts.length === 0 ? (
          <div className="crt-card" style={{ textAlign: "center", padding: "30px 20px" }}>
            <p className="muted">{t.p_blog_empty}</p>
          </div>
        ) : (
          <div className="blog-grid">
            {posts.map((p) => (
              <Link key={p.slug} className="blog-card" href={`/blog/${p.slug}`}>
                {p.coverUrl ? <img src={p.coverUrl} alt="" loading="lazy" referrerPolicy="no-referrer" /> : null}
                <div className="blog-body">
                  <span className="crt-badge blue" style={{ marginBottom: 8 }}>{catLabel(p.category, t)}</span>
                  <h3>{p.title}</h3>
                  <p>{p.excerpt}</p>
                  {p.publishedAt && <p style={{ marginTop: 8, fontSize: 12.5 }}>{p.publishedAt.toLocaleDateString(locale)}</p>}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
