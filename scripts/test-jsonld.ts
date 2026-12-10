import { assertTestDb } from "./guard";
import { jsonLdSafe, gameJsonLd, type GameSeo } from "@/lib/seo";
assertTestDb();
let pass = 0, fail = 0;
const ok = (n: string, c: boolean) => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n); } };
const out = jsonLdSafe({ name: 'Game </script><script>alert(1)</script>', desc: "A & B" });
ok("không còn </script> trong output", !out.includes("</script>"));
ok("dữ liệu vẫn parse lại được", JSON.parse(out).name.includes("alert(1)"));
// --- gameJsonLd: Product chỉ xuất hiện khi có offers hoặc aggregateRating ---
const base: GameSeo = { name: "Hub Game", slug: "hub-game", genre: "", description: "", image: undefined, minCents: null, maxCents: null, pkgCount: 0, ratingAvg: 0, ratingCount: 0, soldCount: 0 };
const bare = gameJsonLd(base, false) as { "@graph": Array<Record<string, unknown>> };
ok("game trần (không giá, không đánh giá): KHÔNG phát Product", !bare["@graph"].some((n) => n["@type"] === "Product"));
ok("game trần: vẫn còn BreadcrumbList", bare["@graph"].some((n) => n["@type"] === "BreadcrumbList"));
const priced = gameJsonLd({ ...base, minCents: 199, maxCents: 999, pkgCount: 3 }, false) as { "@graph": Array<Record<string, unknown>> };
const prodPriced = priced["@graph"].find((n) => n["@type"] === "Product") as { offers?: { lowPrice?: string; priceCurrency?: string } } | undefined;
ok("game có giá: Product kèm offers lowPrice/priceCurrency", prodPriced?.offers?.lowPrice === "1.99" && prodPriced?.offers?.priceCurrency === "USD");
const rated = gameJsonLd({ ...base, ratingAvg: 4.5, ratingCount: 7 }, false) as { "@graph": Array<Record<string, unknown>> };
const prodRated = rated["@graph"].find((n) => n["@type"] === "Product") as { aggregateRating?: { ratingCount?: number } } | undefined;
ok("game có đánh giá (chưa có giá): Product kèm aggregateRating", prodRated?.aggregateRating?.ratingCount === 7);

console.log(`\nKẾT QUẢ: ${pass} PASS, ${fail} FAIL`);
if (fail) process.exit(1);
