import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { isHtmlContent, sanitizePostHtml } from "@/lib/sanitize";
import { getPrefs } from "@/lib/prefs";
import { dict } from "@/lib/i18n";
import { pPart, type PDict } from "@/lib/i18n-parts/p";

export const dynamic = "force-dynamic";

function catLabel(cat: string, t: PDict) {
  return cat === "HUONG_DAN" ? t.p_blog_cat_guide : cat === "SU_KIEN" ? t.p_blog_cat_event : t.p_blog_cat_news;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await prisma.post.findUnique({ where: { slug }, select: { title: true, excerpt: true, published: true } });
  if (!post || !post.published) {
    const prefs = await getPrefs();
    const t = { ...dict(prefs.lang), ...pPart(prefs.lang) };
    return { title: t.p_blog_post_fallback };
  }
  return { title: `${post.title} — BNTGame`, description: post.excerpt };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const prefs = await getPrefs();
  const t = { ...dict(prefs.lang), ...pPart(prefs.lang) };
  const locale = prefs.lang === "en" ? "en-US" : "vi-VN";
  const post = await prisma.post.findUnique({ where: { slug } });
  if (!post || !post.published) notFound();
  const htmlBody = isHtmlContent(post.content) ? sanitizePostHtml(post.content) : null;
  const paragraphs = htmlBody ? [] : post.content.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
  const others = await prisma.post.findMany({
    where: { published: true, slug: { not: slug } },
    orderBy: { publishedAt: "desc" },
    take: 3,
    select: { slug: true, title: true, category: true },
  });
  return (
    <main className="bsx">
      <div className="container" style={{ maxWidth: 760, paddingTop: 28, paddingBottom: 52 }}>
        <p style={{ marginBottom: 12 }}><Link href="/blog" style={{ fontWeight: 600 }}>{t.p_blog_all_posts}</Link></p>
        <span className="crt-badge blue">{catLabel(post.category, t)}</span>
        <h1 style={{ fontSize: 28, lineHeight: 1.3, margin: "10px 0 8px" }}>{post.title}</h1>
        {post.publishedAt && <p className="muted" style={{ marginBottom: 16 }}>{post.publishedAt.toLocaleDateString(locale)}</p>}
        {post.coverUrl ? <img src={post.coverUrl} alt="" style={{ width: "100%", borderRadius: 16, marginBottom: 20 }} referrerPolicy="no-referrer" /> : null}
        {htmlBody ? (
          <div className="post-body" dangerouslySetInnerHTML={{ __html: htmlBody }} />
        ) : (
          <div style={{ fontSize: 16, lineHeight: 1.75, color: "var(--ink)" }}>
            {paragraphs.map((para, i) => (
              <p key={i} style={{ marginBottom: 16 }}>{para}</p>
            ))}
          </div>
        )}
        {others.length > 0 && (
          <div style={{ marginTop: 30, borderTop: "1px solid #E6EDF6", paddingTop: 18 }}>
            <h3 style={{ marginBottom: 10 }}>{t.p_blog_others}</h3>
            {others.map((o) => (
              <p key={o.slug} style={{ marginBottom: 6 }}>
                <Link href={`/blog/${o.slug}`} style={{ fontWeight: 600 }}>{o.title}</Link>
                <span className="muted"> · {catLabel(o.category, t)}</span>
              </p>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
