import { getSettings } from "@/lib/settings";
import TextBlocks from "@/components/TextBlocks";
import { getPrefs } from "@/lib/prefs";
import { dict } from "@/lib/i18n";
import { pPart } from "@/lib/i18n-parts/p";

export const dynamic = "force-dynamic";

export default async function PrivacyPage() {
  const s = await getSettings();
  const prefs = await getPrefs();
  const t = { ...dict(prefs.lang), ...pPart(prefs.lang) };
  return (
    <main className="section">
      <div className="container" style={{ maxWidth: 820 }}>
        <h1 className="page-title">{t.p_priv_title}</h1>
        <div className="prose-page">
          {s.privacy_content?.trim() ? (
            <TextBlocks content={s.privacy_content} siteName={s.site_name} supportEmail={s.support_email} />
          ) : (
          <>
          <p>{t.p_priv_intro.replace("{site}", s.site_name)}</p>
          <h2>{t.p_priv_h_collect}</h2>
          <p>{t.p_priv_collect}</p>
          <h2>{t.p_priv_h_use}</h2>
          <p>{t.p_priv_use}</p>
          <h2>{t.p_priv_h_share}</h2>
          <p>{t.p_priv_share}</p>
          <h2>{t.p_priv_h_security}</h2>
          <p>{t.p_priv_security.replace("{email}", s.support_email)}</p>
          </>
          )}
        </div>
      </div>
    </main>
  );
}
