import type { DB, Job, Lead, PartsLine, Shop } from "./types";
import { uid } from "./format";

const PART_HINTS: { words: string[]; description: string; quantity: number }[] = [
  { words: ["hinge", "hinges"], description: "Gate hinge", quantity: 1 },
  { words: ["latch", "closer"], description: "Gate latch", quantity: 1 },
  { words: ["picket", "pickets"], description: "Cedar fence pickets", quantity: 3 },
  { words: ["rail", "rails"], description: "Fence rail", quantity: 1 },
  { words: ["post", "posts"], description: "Fence post", quantity: 1 },
  { words: ["faucet"], description: "Pull-down faucet", quantity: 1 },
  { words: ["shutoff", "valve", "valves"], description: "1/4-turn shutoff valves", quantity: 2 },
  { words: ["gfci", "outlet", "outlets"], description: "GFCI outlets & wire nuts", quantity: 1 },
  { words: ["fan"], description: "Ceiling fan", quantity: 1 },
  { words: ["drywall", "sheetrock"], description: "Drywall, mud & tape", quantity: 1 },
  { words: ["paint", "primer"], description: "Paint & primer", quantity: 1 },
  { words: ["stain"], description: "Exterior stain", quantity: 1 },
  { words: ["screen"], description: "Screen roll, spline & hinges", quantity: 1 },
  { words: ["hitch", "coupler"], description: "Trailer coupler hardware", quantity: 1 },
  { words: ["baluster", "handrail", "railing"], description: "Pressure-treated 2x4 & balusters", quantity: 1 },
  { words: ["screw", "screws", "bracket"], description: "Structural screws & brackets", quantity: 12 },
  { words: ["rust", "rusty", "rusted"], description: "Rust primer", quantity: 1 },
  { words: ["condensate", "drain"], description: "PVC, pan & float switch", quantity: 1 },
  { words: ["fence"], description: "Cedar fence pickets", quantity: 3 },
  { words: ["fence"], description: "Fence rail", quantity: 1 },
  { words: ["fence"], description: "Cedar pickets & rails", quantity: 1 },
  { words: ["fence"], description: "Posts, concrete & stain", quantity: 1 },
];

function tokens(s: string): string[] {
  return s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 2);
}

function overlap(a: string, b: string): number {
  const A = new Set(tokens(a));
  return tokens(b).filter((w) => A.has(w)).length;
}

function strongMatch(a: string, b: string): boolean {
  const na = a.toLowerCase().trim(), nb = b.toLowerCase().trim();
  if (!na || !nb) return false;
  if (na.includes(nb) || nb.includes(na)) return true;
  return overlap(a, b) >= 2;
}

interface PriceHit {
  unit_price: number;
  source: PartsLine["source"];
  source_note: string;
}

/** Look up a part price from the shop's own catalog, past materials, and receipts. Never invents a store price. */
export function lookupPartPrice(db: Pick<DB, "shop" | "materials">, description: string): PriceHit | null {
  const catalog = db.shop.parts_catalog ?? [];
  let bestCat: { item: (typeof catalog)[number]; score: number } | null = null;
  for (const item of catalog) {
    if (!strongMatch(description, item.name)) continue;
    const score = overlap(description, item.name) + (description.toLowerCase().includes(item.name.toLowerCase()) || item.name.toLowerCase().includes(description.toLowerCase()) ? 2 : 0);
    if (!bestCat || score > bestCat.score) bestCat = { item, score };
  }
  if (bestCat) {
    return { unit_price: Number(bestCat.item.unit_price), source: "rate_card", source_note: `Shop rate card · ${bestCat.item.name}` };
  }

  const mats = [...db.materials].sort((a, b) => b.created_at.localeCompare(a.created_at));
  let bestMat: { m: (typeof mats)[number]; score: number } | null = null;
  for (const m of mats) {
    if (!strongMatch(description, m.description)) continue;
    const score = overlap(description, m.description);
    if (!bestMat || score > bestMat.score) bestMat = { m, score };
  }
  if (bestMat && Number(bestMat.m.unit_cost) > 0) {
    const receipt = Boolean(bestMat.m.receipt_url);
    return {
      unit_price: Number(bestMat.m.unit_cost),
      source: receipt ? "receipt" : "past_materials",
      source_note: receipt
        ? `Past receipt${bestMat.m.vendor ? ` · ${bestMat.m.vendor}` : ""} · ${bestMat.m.description}`
        : `Past job materials · ${bestMat.m.description}`,
    };
  }
  return null;
}

function hintsFromText(text: string): { description: string; quantity: number }[] {
  const hay = ` ${(text || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ")} `;
  const out: { description: string; quantity: number }[] = [];
  for (const h of PART_HINTS) {
    if (h.words.some((w) => hay.includes(` ${w} `))) out.push({ description: h.description, quantity: h.quantity });
  }
  return out;
}

/** Draft a materials list. Unpriced lines stay unpriced for the owner to fill in. */
export function draftPartsList(db: Pick<DB, "shop" | "materials">, job: Pick<Job, "title" | "notes">, lead?: Lead | null): PartsLine[] {
  const text = [job.title, job.notes, lead?.note, lead?.estimate?.category].filter(Boolean).join(" ");
  const hints = hintsFromText(text);
  const lines: PartsLine[] = [];
  const seen = new Set<string>();
  for (const h of hints) {
    const key = h.description.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const hit = lookupPartPrice(db, h.description);
    lines.push({
      id: uid(),
      description: h.description,
      quantity: h.quantity,
      unit_price: hit ? hit.unit_price : null,
      source: hit ? hit.source : "unpriced",
      source_note: hit ? hit.source_note : "No price in the shop's rate card, past materials, or receipts",
    });
  }
  if (!lines.length) {
    for (const item of db.shop.parts_catalog ?? []) {
      if (!strongMatch(text, item.name) || seen.has(item.name.toLowerCase())) continue;
      seen.add(item.name.toLowerCase());
      lines.push({
        id: uid(),
        description: item.name,
        quantity: 1,
        unit_price: Number(item.unit_price),
        source: "rate_card",
        source_note: `Shop rate card · ${item.name}`,
      });
    }
  }
  if (!lines.length) {
    lines.push({
      id: uid(),
      description: lead?.estimate?.category ? `${lead.estimate.category} materials` : "Job materials",
      quantity: 1,
      unit_price: null,
      source: "unpriced",
      source_note: "No matching part in the shop's data. Add a price from a receipt or the rate card.",
    });
  }
  return lines;
}

export function partsTotal(lines: PartsLine[] | null | undefined): { priced: number; unpriced: number } {
  let priced = 0, unpriced = 0;
  for (const l of lines ?? []) {
    if (l.unit_price == null) unpriced += 1;
    else priced += Number(l.quantity) * Number(l.unit_price);
  }
  return { priced, unpriced };
}

export function catalogFromMaterials(shop: Shop, materials: DB["materials"]): Shop["parts_catalog"] {
  if (shop.parts_catalog?.length) return shop.parts_catalog;
  const map = new Map<string, { name: string; unit_price: number; unit: string }>();
  for (const m of materials) {
    if (Number(m.unit_cost) <= 0) continue;
    map.set(m.description.toLowerCase(), { name: m.description, unit_price: Number(m.unit_cost), unit: "ea" });
  }
  return [...map.values()];
}
