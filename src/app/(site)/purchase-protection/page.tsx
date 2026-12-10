import { getSettings } from "@/lib/settings";
import TextBlocks from "@/components/TextBlocks";
import { getPrefs } from "@/lib/prefs";
import { dict } from "@/lib/i18n";
import { pPart } from "@/lib/i18n-parts/p";

export const dynamic = "force-dynamic";

export default async function PurchaseProtectionPage() {
  const s = await getSettings();
  const prefs = await getPrefs();
  const t = { ...dict(prefs.lang), ...pPart(prefs.lang) };
  return (
    <main className="section">
      <div className="container" style={{ maxWidth: 820 }}>
        <h1 className="page-title">{t.p_prot_title}</h1>
        <div className="prose-page">
          {s.protection_content?.trim() ? (
            <TextBlocks content={s.protection_content} siteName={s.site_name} supportEmail={s.support_email} />
          ) : (
            <>
              <p>{t.p_prot_intro.replace("{site}", s.site_name)}</p>
              <h2>{t.p_prot_h_proof}</h2>
              <p>{t.p_prot_proof}</p>
              <h2>{t.p_prot_h_uid}</h2>
              <p>{t.p_prot_uid}</p>
              <h2>{t.p_prot_h_refund}</h2>
              <p>{t.p_prot_refund}</p>
              <h2>{t.p_prot_h_dispute}</h2>
              <p>{t.p_prot_dispute}</p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
