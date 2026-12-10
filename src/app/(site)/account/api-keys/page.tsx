import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import KeysClient from "./KeysClient";
import { getPrefs } from "@/lib/prefs";
import { dict } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function ApiKeysPage() {
  const user = await requireUser();
  const prefs = await getPrefs();
  const t = dict(prefs.lang);
  const keys = await prisma.apiKey.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 50 });
  return (
    <main className="bsx">
      <div className="container" style={{ maxWidth: 880, paddingTop: 28, paddingBottom: 52 }}>
        <h1 style={{ fontSize: 24, marginBottom: 8 }}>{t.a_menu_api}</h1>
        <p className="muted" style={{ marginBottom: 16, maxWidth: 720 }}>
          {t.a_api_intro_1}{" "}
          <Link href="/api-docs" style={{ fontWeight: 600 }}>{t.a_api_docs_link}</Link> {t.a_api_intro_2}
        </p>
        <KeysClient t={t} lang={prefs.lang} initial={keys.map((k) => ({
          id: k.id,
          name: k.name,
          prefix: k.prefix,
          createdAt: k.createdAt.toISOString(),
          lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
          revokedAt: k.revokedAt?.toISOString() ?? null,
        }))} />
      </div>
    </main>
  );
}
