import Link from "next/link";
import { getPrefs } from "@/lib/prefs";
import { dVi, dEn } from "@/lib/i18n-parts/d";

export async function generateMetadata(): Promise<import("next").Metadata> {
  const prefs = await getPrefs();
  const t = prefs.lang === "en" ? dEn : dVi;
  return { title: t.d_meta_title, description: t.d_meta_desc };
}

const BASE = "https://bntgame.com/api/v1";

function Code({ children }: { children: string }) {
  return <pre className="docs-code">{children}</pre>;
}

function Endpoint({ method, path, title, children }: { method: string; path: string; title: string; children: React.ReactNode }) {
  return (
    <section className="docs-sec">
      <h3><span className={`docs-method ${method === "GET" ? "get" : "post"}`}>{method}</span> <code>{path}</code></h3>
      <p className="docs-sec-title">{title}</p>
      {children}
    </section>
  );
}

export default async function ApiDocsPage() {
  const prefs = await getPrefs();
  const t = prefs.lang === "en" ? dEn : dVi;
  return (
    <main className="bsx">
      <div className="container" style={{ maxWidth: 880, paddingTop: 28, paddingBottom: 56 }}>
        <h1 style={{ fontSize: 27, marginBottom: 8 }}>{t.d_title}</h1>
        <p className="muted" style={{ maxWidth: 760, marginBottom: 20 }}>{t.d_intro}</p>

        <section className="docs-sec">
          <h3>{t.d_quickstart}</h3>
          <ol className="docs-list">
            <li>{t.d_qs1_a} <Link href="/account/api-keys"><strong>{t.d_qs1_link}</strong></Link> {t.d_qs1_b}</li>
            <li>{t.d_qs2}</li>
            <li>{t.d_qs3_a} <code>{BASE}</code></li>
          </ol>
        </section>

        <section className="docs-sec">
          <h3>{t.d_auth}</h3>
          <p>{t.d_auth_p}</p>
          <Code>{`Authorization: Bearer bntg_live_xxxxxxxxxxxxxxxxxxxxxxxx
# hoặc
X-Api-Key: bntg_live_xxxxxxxxxxxxxxxxxxxxxxxx`}</Code>
          <p>{t.d_auth_note_a} <code>401 UNAUTHORIZED</code>. {t.d_auth_note_b} <strong>240 {t.d_rate_unit}</strong> {t.d_auth_note_c} <code>429 RATE_LIMITED</code>).</p>
        </section>

        <section className="docs-sec">
          <h3>{t.d_conventions}</h3>
          <ul className="docs-list">
            <li>{t.d_conv1_a} <code>{`{ "ok": true, "data": { ... } }`}</code> {t.d_conv1_b} <code>{`{ "ok": false, "error": { "code": "...", "message": "..." } }`}</code>.</li>
            <li>{t.d_conv2_a} <strong>{t.d_usd_cent}</strong> {t.d_conv2_b} <code>currency</code> {t.d_conv2_c} <code>USD</code>.</li>
            <li>{t.d_conv3}</li>
          </ul>
        </section>

        <Endpoint method="GET" path="/games" title={t.d_ep_games}>
          <Code>{`curl "${BASE}/games?page=1" -H "Authorization: Bearer <API_KEY>"`}</Code>
          <Code>{`{
  "ok": true,
  "data": {
    "pagination": { "page": 1, "pageSize": 30, "total": 186, "totalPages": 7 },
    "games": [
      {
        "id": 12, "slug": "free-fire", "name": "Free Fire", "genre": "Battle Royale",
        "regions": ["Việt Nam"],
        "fields": [{ "key": "uid", "label": "UID", "required": true }],
        "methodFields": {},
        "packages": [
          { "id": 301, "name": "25 Kim cương", "region": "Việt Nam", "method": "UID",
            "priceCents": 21, "listPriceCents": 25, "currency": "USD" }
        ]
      }
    ]
  }
}`}</Code>
        </Endpoint>

        <Endpoint method="GET" path="/balance" title={t.d_ep_balance}>
          <Code>{`curl ${BASE}/balance -H "Authorization: Bearer <API_KEY>"

{ "ok": true, "data": { "balanceCents": 125000, "points": 340, "currency": "USD" } }`}</Code>
        </Endpoint>

        <Endpoint method="POST" path="/orders" title={t.d_ep_create_order}>
          <div className="docs-table-wrap">
            <table className="docs-table">
              <thead><tr><th>{t.d_th_param}</th><th>{t.d_th_required}</th><th>{t.d_th_desc}</th></tr></thead>
              <tbody>
                <tr><td><code>packageId</code></td><td>{t.d_yes}</td><td>{t.d_p_packageid} <code>GET /games</code></td></tr>
                <tr><td><code>qty</code></td><td>{t.d_no}</td><td>{t.d_p_qty}</td></tr>
                <tr><td><code>fields</code></td><td>{t.d_per_package}</td><td>{t.d_p_fields_a} <code>{`{ "uid": "512345678" }`}</code>{t.d_p_fields_b} <code>fields</code>/<code>methodFields</code> {t.d_p_fields_c}</td></tr>
                <tr><td><code>promoCode</code></td><td>{t.d_no}</td><td>{t.d_p_promo}</td></tr>
                <tr><td><code>clientRef</code></td><td>{t.d_yes}</td><td>{t.d_cref_a} <code>-</code>{t.d_cref_b} <code>_</code>{t.d_cref_c} <code>CLIENT_REF_REQUIRED</code>{t.d_cref_d} <code>clientRef</code> {t.d_cref_e}</td></tr>
              </tbody>
            </table>
          </div>
          <Code>{`curl -X POST ${BASE}/orders \\
  -H "Authorization: Bearer <API_KEY>" \\
  -H "Content-Type: application/json" \\
  -d '{ "packageId": 301, "qty": 1, "fields": { "uid": "512345678" }, "clientRef": "DH-2026-0001" }'`}</Code>
          <Code>{`{
  "ok": true,
  "data": {
    "order": {
      "code": "NAP100123", "status": "PROCESSING",
      "totalCents": 21, "discountCents": 0, "currency": "USD",
      "clientRef": "DH-2026-0001", "createdAt": "2026-11-24T15:04:05.000Z",
      "items": [{ "packageId": 301, "qty": 1, "priceCents": 21, "status": "PROCESSING", "fields": { "uid": "512345678" } }]
    },
    "duplicated": false
  }
}`}</Code>
          <p>{t.d_created_note_a} <code>clientRef</code> {t.d_created_note_b} <code>"duplicated": true</code>.</p>
        </Endpoint>

        <Endpoint method="GET" path="/orders/{code}" title={t.d_ep_get_order}>
          <Code>{`curl ${BASE}/orders/NAP100123 -H "Authorization: Bearer <API_KEY>"`}</Code>
        </Endpoint>

        <Endpoint method="GET" path="/orders" title={t.d_ep_list_orders}>
          <Code>{`curl ${BASE}/orders -H "Authorization: Bearer <API_KEY>"`}</Code>
        </Endpoint>

        <section className="docs-sec">
          <h3>{t.d_status_title}</h3>
          <div className="docs-table-wrap">
            <table className="docs-table">
              <thead><tr><th>{t.d_th_status}</th><th>{t.d_th_meaning}</th></tr></thead>
              <tbody>
                <tr><td><code>PENDING</code></td><td>{t.d_st_pending}</td></tr>
                <tr><td><code>PROCESSING</code></td><td>{t.d_st_processing}</td></tr>
                <tr><td><code>PARTIAL</code></td><td>{t.d_st_partial}</td></tr>
                <tr><td><code>DELIVERED</code></td><td>{t.d_st_delivered}</td></tr>
                <tr><td><code>FAILED</code></td><td>{t.d_st_failed}</td></tr>
                <tr><td><code>REFUNDED</code></td><td>{t.d_st_refunded}</td></tr>
                <tr><td><code>CANCELLED</code></td><td>{t.d_st_cancelled}</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="docs-sec">
          <h3>{t.d_errors_title}</h3>
          <div className="docs-table-wrap">
            <table className="docs-table">
              <thead><tr><th>HTTP</th><th>code</th><th>{t.d_th_meaning}</th></tr></thead>
              <tbody>
                <tr><td>400</td><td><code>BAD_JSON</code> / <code>BAD_PACKAGE</code> / <code>BAD_QTY</code> / <code>BAD_FIELDS</code> / <code>BAD_CLIENT_REF</code></td><td>{t.d_e_bad_data}</td></tr>
                <tr><td>400</td><td><code>PACKAGE_UNAVAILABLE</code></td><td>{t.d_e_package_unavailable}</td></tr>
                <tr><td>400</td><td><code>MISSING_FIELD</code></td><td>{t.d_e_missing_field}</td></tr>
                <tr><td>400</td><td><code>PROMO_INVALID</code></td><td>{t.d_e_promo_invalid}</td></tr>
                <tr><td>401</td><td><code>UNAUTHORIZED</code></td><td>{t.d_e_unauthorized}</td></tr>
                <tr><td>402</td><td><code>INSUFFICIENT_BALANCE</code></td><td>{t.d_e_insufficient}</td></tr>
                <tr><td>404</td><td><code>ORDER_NOT_FOUND</code></td><td>{t.d_e_order_not_found}</td></tr>
                <tr><td>409</td><td><code>FLASH_SOLD_OUT</code></td><td>{t.d_e_flash_sold_out}</td></tr>
                <tr><td>429</td><td><code>RATE_LIMITED</code></td><td>{t.d_e_rate_limited}</td></tr>
                <tr><td>500</td><td><code>ORDER_FAILED</code></td><td>{t.d_e_order_failed_a} <code>clientRef</code> {t.d_e_order_failed_b}</td></tr>
              </tbody>
            </table>
          </div>
          <p style={{ marginTop: 14 }}>{t.d_support_a} <Link href="/support"><strong>{t.d_support_link}</strong></Link> {t.d_support_b}</p>
        </section>
      </div>
    </main>
  );
}
