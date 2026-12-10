import { getSettings } from "@/lib/settings";
import TextBlocks from "@/components/TextBlocks";
import { getPrefs } from "@/lib/prefs";
import { dict } from "@/lib/i18n";
import { pPart } from "@/lib/i18n-parts/p";

export const dynamic = "force-dynamic";

export default async function TermsPage() {
  const s = await getSettings();
  const prefs = await getPrefs();
  const t = { ...dict(prefs.lang), ...pPart(prefs.lang) };
  return (
    <main className="section">
      <div className="container" style={{ maxWidth: 820 }}>
        <h1 className="page-title">{t.p_terms_title}</h1>
        <div className="prose-page">
          {s.terms_content?.trim() ? (
            <TextBlocks content={s.terms_content} siteName={s.site_name} supportEmail={s.support_email} />
          ) : (
          <>
          <p>{t.p_terms_intro.replace("{site}", s.site_name)}</p>
          <h2>{t.p_terms_h_service}</h2>
          <p>{t.p_terms_service}</p>
          <h2>{t.p_terms_h_account}</h2>
          <p>{t.p_terms_account}</p>
          <h2>{t.p_terms_h_orders}</h2>
          <p>{t.p_terms_orders}</p>
          <h2>{t.p_terms_h_points}</h2>
          <p>{t.p_terms_points}</p>
          <h2>{t.p_terms_h_contact}</h2>
          <p>{t.p_terms_contact.replace("{email}", s.support_email)}</p>
          </>
          )}
        </div>
      </div>
    </main>
  );
}
