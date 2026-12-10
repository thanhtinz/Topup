import { assertTestDb } from "./guard";
import { scopeCss } from "@/lib/page-blocks";
assertTestDb();
let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = "") => { if (c) { pass++; console.log("PASS", n); } else { fail++; console.log("FAIL", n, x); } };

const evil = `.overlay{position:fixed;inset:0;z-index:99999;background:red}`;
const out1 = scopeCss(evil);
ok("position:fixed bị gỡ", !/position\s*:\s*fixed/i.test(out1), out1);
ok("z-index bị chặn ở 999", !out1.includes("99999") && out1.includes("z-index: 999"), out1);
ok("selector vẫn được scope .ppage", out1.includes(".ppage .overlay"), out1);

const anim = `@keyframes spin{from{transform:rotate(0)}to{transform:rotate(360deg)}} .x{animation: spin 1s linear infinite}`;
const out2 = scopeCss(anim);
ok("keyframes được tiền tố pp-spin", out2.includes("@keyframes pp-spin"), out2);
ok("animation tham chiếu pp-spin", out2.includes("animation:pp-spin") || out2.includes("animation: pp-spin"), out2);
ok("không còn keyframes spin trần", !/@keyframes spin\b/.test(out2), out2);

const font = `@font-face{font-family:Evil;src:url(https://tracker.example/f.woff2)} .y{color:blue}`;
const out3 = scopeCss(font);
ok("@font-face bị bỏ hẳn", !out3.includes("@font-face") && !out3.includes("tracker.example"), out3);
ok("rule thường vẫn còn", out3.includes(".ppage .y"), out3);

const media = `@keyframes pulse{to{opacity:.5}} @media (max-width:600px){.z{animation-name: pulse; position: sticky}}`;
const out4 = scopeCss(media);
ok("trong @media: animation-name cũng được tiền tố", out4.includes("pp-pulse"), out4);
ok("trong @media: position:sticky bị gỡ", !/position\s*:\s*sticky/i.test(out4), out4);

console.log(`\nKẾT QUẢ: ${pass} PASS, ${fail} FAIL`);
if (fail) process.exit(1);
