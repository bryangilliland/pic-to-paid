// Post-build: split any hosting-manifest route whose regex lists literal files
// and is longer than the edge accepts, into several shorter routes with the same target.
import fs from "node:fs";
const file = ".amplify/deployment-manifest.json";
const LIMIT = 800;
const m = JSON.parse(fs.readFileSync(file, "utf8"));
const out = [];
for (const r of m.routes) {
  const s = r.source;
  const pre = "^/(?:", suf = ")/?$";
  if (s.length <= LIMIT || !s.startsWith(pre) || !s.endsWith(suf)) { out.push(r); continue; }
  const alts = s.slice(pre.length, -suf.length).split("|");
  let chunk = [], len = 0;
  const flush = () => { if (chunk.length) out.push({ ...r, source: pre + chunk.join("|") + suf }); chunk = []; len = 0; };
  for (const a of alts) {
    if (chunk.length && pre.length + len + a.length + 1 + suf.length > LIMIT) flush();
    chunk.push(a); len += a.length + 1;
  }
  flush();
}
const before = m.routes.length;
m.routes = out;
fs.writeFileSync(file, JSON.stringify(m, null, 2));
console.log(`split-long-routes: ${before} -> ${out.length} routes; longest ${Math.max(...out.map(r => r.source.length))}`);
