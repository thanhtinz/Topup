import { prisma } from "./db";
import { getSettings, setSetting } from "./settings";

const BASE = "https://rallycodes.com";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

export interface ParsedGiftcodePage {
  name: string;
  platform: string;
  publisher: string;
  cover: string;
  redeemGuide: string;
  sourceUpdatedAt: Date | null;
  working: string[];
  expired: string[];
}

function cleanCode(raw: string): string | null {
  const c = raw.trim();
  if (c.length < 2 || c.length > 40) return null;
  if (!/^[A-Za-z0-9][A-Za-z0-9_\-!]*$/.test(c)) return null;
  return c;
}

function dedupeCodes(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const c = cleanCode(raw);
    if (c && !seen.has(c)) { seen.add(c); out.push(c); }
  }
  return out;
}

function jsonLdNodes(html: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      const d = JSON.parse(m[1]) as Record<string, unknown>;
      const graph = d["@graph"];
      if (Array.isArray(graph)) out.push(...(graph as Record<string, unknown>[]));
      else out.push(d);
    } catch { }
  }
  return out;
}

function faqAnswers(nodes: Record<string, unknown>[]): { q: string; a: string }[] {
  const faq = nodes.find((n) => n["@type"] === "FAQPage");
  const list = (faq?.mainEntity as { name?: string; acceptedAnswer?: { text?: string } }[] | undefined) ?? [];
  return list.map((x) => ({ q: String(x.name ?? ""), a: String(x.acceptedAnswer?.text ?? "") }));
}

export function parseGiftcodePage(html: string): ParsedGiftcodePage | null {
  const nodes = jsonLdNodes(html);
  const faqs = faqAnswers(nodes);

  let working: string[] = [];
  let redeemGuide = "";
  for (const { q, a } of faqs) {
    if (/^What are the latest .+ codes/i.test(q)) {
      const seg = a.split("):")[1] ?? "";
      working = dedupeCodes(seg.split(".")[0].split(","));
    }
    if (/^How do I redeem/i.test(q)) redeemGuide = a.trim();
  }

  const expired: string[] = [];
  const details = html.match(/<details[^>]*>[\s\S]*?<\/details>/g) ?? [];
  for (const block of details) {
    if (!/possibly expired/i.test(block)) continue;
    for (const m of block.matchAll(/<code class="[^"]*font-mono[^"]*">([^<]+)<\/code>/g)) expired.push(m[1]);
  }
  const expiredClean = dedupeCodes(expired);

  if (!working.length) {
    const dom: string[] = [];
    for (const m of html.matchAll(/<code class="[^"]*font-mono[^"]*">([^<]+)<\/code>/g)) dom.push(m[1]);
    const exSet = new Set(expiredClean);
    working = dedupeCodes(dom).filter((c) => !exSet.has(c));
  }

  const article = nodes.find((n) => n["@type"] === "Article");
  const about = (article?.about ?? {}) as { name?: string; gamePlatform?: string; image?: string; publisher?: { name?: string } };
  const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1]?.replace(/<[^>]+>/g, "").trim() ?? "";
  const name = String(about.name ?? "").trim() || h1.replace(/\s+Codes?\s*\(.*\)\s*$/i, "").trim();
  if (!name) return null;

  const ogImage = /property="og:image" content="([^"]+)"/.exec(html)?.[1] ?? "";
  let cover = ogImage || String(about.image ?? "");
  cover = cover.replace(/^https:\/\/rallycodes\.com(?=https?:\/\/)/, "");
  if (cover && !/^https?:\/\//.test(cover)) cover = "";

  const dm = article?.dateModified ? new Date(String(article.dateModified)) : null;

  return {
    name,
    platform: String(about.gamePlatform ?? "").trim(),
    publisher: String(about.publisher?.name ?? "").trim(),
    cover,
    redeemGuide,
    sourceUpdatedAt: dm && !Number.isNaN(dm.getTime()) ? dm : null,
    working,
    expired: expiredClean.filter((c) => !working.includes(c)),
  };
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html,application/xml" }, signal: AbortSignal.timeout(25000), redirect: "follow" });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.text();
}

export async function discoverGiftcodeSlugs(): Promise<string[]> {
  const xml = await fetchText(`${BASE}/sitemap.xml`);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const m of xml.matchAll(/rallycodes\.com\/games\/([a-z0-9\-]+)\//g)) {
    if (!seen.has(m[1])) { seen.add(m[1]); out.push(m[1]); }
  }
  return out;
}

export interface GiftcodeSyncState {
  status: "idle" | "running" | "done" | "error";
  startedAt: number;
  finishedAt: number;
  processed: number;
  imported: number;
  message: string;
}

const IDLE_STATE: GiftcodeSyncState = { status: "idle", startedAt: 0, finishedAt: 0, processed: 0, imported: 0, message: "" };

export async function readGiftcodeSyncState(): Promise<GiftcodeSyncState> {
  const s = await getSettings();
  try {
    return { ...IDLE_STATE, ...(JSON.parse(s.giftcode_sync_state || "{}") as Partial<GiftcodeSyncState>) };
  } catch {
    return IDLE_STATE;
  }
}

async function applyParsedToDb(slug: string, p: ParsedGiftcodePage): Promise<boolean> {
  const now = new Date();
  const existing = await prisma.giftCodeGame.findUnique({ where: { slug }, select: { id: true } });
  if (!existing && p.working.length === 0) return false;
  const game = await prisma.giftCodeGame.upsert({
    where: { slug },
    create: {
      slug, name: p.name, platform: p.platform, publisher: p.publisher, cover: p.cover,
      redeemGuide: p.redeemGuide, sourceUrl: `${BASE}/games/${slug}/`,
      sourceUpdatedAt: p.sourceUpdatedAt, lastSyncAt: now,
    },
    update: {
      name: p.name, platform: p.platform, publisher: p.publisher,
      cover: p.cover || undefined, redeemGuide: p.redeemGuide,
      sourceUpdatedAt: p.sourceUpdatedAt, lastSyncAt: now,
    },
    select: { id: true },
  });
  for (const code of p.working) {
    await prisma.giftCode.upsert({
      where: { gameId_code: { gameId: game.id, code } },
      create: { gameId: game.id, code, status: "ACTIVE", lastSeenAt: now },
      update: { status: "ACTIVE", lastSeenAt: now },
    });
  }
  for (const code of p.expired) {
    await prisma.giftCode.upsert({
      where: { gameId_code: { gameId: game.id, code } },
      create: { gameId: game.id, code, status: "EXPIRED", lastSeenAt: now },
      update: { status: "EXPIRED", lastSeenAt: now },
    });
  }
  const seen = new Set([...p.working, ...p.expired]);
  const stale = await prisma.giftCode.findMany({ where: { gameId: game.id, status: "ACTIVE" }, select: { id: true, code: true } });
  for (const row of stale) {
    if (!seen.has(row.code)) await prisma.giftCode.update({ where: { id: row.id }, data: { status: "EXPIRED" } });
  }
  return true;
}

let syncRunning = false;

export async function runGiftcodeSync(limit = 40): Promise<GiftcodeSyncState> {
  if (syncRunning) return readGiftcodeSyncState();
  syncRunning = true;
  const startedAt = Date.now();
  await setSetting("giftcode_sync_state", JSON.stringify({ status: "running", startedAt, finishedAt: 0, processed: 0, imported: 0, message: "" } satisfies GiftcodeSyncState));
  let processed = 0;
  let imported = 0;
  try {
    const slugs = await discoverGiftcodeSlugs();
    const known = await prisma.giftCodeGame.findMany({ select: { slug: true, lastSyncAt: true } });
    const knownMap = new Map(known.map((g) => [g.slug, g.lastSyncAt]));
    const fresh = slugs.filter((s) => !knownMap.has(s));
    const stale = known
      .filter((g) => slugs.includes(g.slug))
      .sort((a, b) => (a.lastSyncAt?.getTime() ?? 0) - (b.lastSyncAt?.getTime() ?? 0))
      .map((g) => g.slug);
    const queue = [...fresh, ...stale].slice(0, Math.max(1, limit));
    for (const slug of queue) {
      try {
        const html = await fetchText(`${BASE}/games/${slug}/`);
        const parsed = parseGiftcodePage(html);
        if (parsed && (await applyParsedToDb(slug, parsed))) imported++;
      } catch (e) {
        console.warn(`[giftcodes] ${slug}:`, e instanceof Error ? e.message : e);
      }
      processed++;
      await new Promise((r) => setTimeout(r, 300));
    }
    const done: GiftcodeSyncState = { status: "done", startedAt, finishedAt: Date.now(), processed, imported, message: "" };
    await setSetting("giftcode_sync_state", JSON.stringify(done));
    console.log(`[giftcodes] sync done processed=${processed} imported=${imported} in ${Math.round((Date.now() - startedAt) / 1000)}s`);
    return done;
  } catch (e) {
    const err: GiftcodeSyncState = { status: "error", startedAt, finishedAt: Date.now(), processed, imported, message: e instanceof Error ? e.message : String(e) };
    await setSetting("giftcode_sync_state", JSON.stringify(err)).catch(() => undefined);
    console.error("[giftcodes] sync error:", err.message);
    return err;
  } finally {
    syncRunning = false;
  }
}
