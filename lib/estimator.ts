import type { EstimateResult, Shop } from "./types";
import { usd } from "./format";

/** Shop settings an estimate needs. Prices always come from the shop's own rates. */
export type ShopRates = Pick<Shop, "name" | "trade" | "hourly_rate" | "material_markup" | "min_job">;

/** The scope of work: what the AI (or the rate card) thinks the job takes. */
export interface Scope {
  category: string;
  summary: string;
  hours_low: number;
  hours_high: number;
  materials_low: number;
  materials_high: number;
  explanation: string;
  confidence: "low" | "medium" | "high";
  flags: string[];
}

const r5 = (n: number) => Math.max(0, Math.round(n / 5) * 5);
const r1 = (n: number) => Math.round(n * 2) / 2;

/**
 * Turn a scope of work into a price range using the SHOP'S rates.
 * The AI never invents a price: it sizes the job, and the owner's own rate card prices it.
 */
export function priceScope(rates: ShopRates, scope: Scope, source: EstimateResult["source"], model?: string): EstimateResult {
  const hLow = Math.max(0.5, r1(Math.min(scope.hours_low, scope.hours_high)));
  const hHigh = Math.max(hLow, r1(Math.max(scope.hours_low, scope.hours_high)));
  const mLowRaw = Math.max(0, Math.min(scope.materials_low, scope.materials_high));
  const mHighRaw = Math.max(mLowRaw, Math.max(scope.materials_low, scope.materials_high));
  const markup = rates.material_markup > 0 ? rates.material_markup : 1;

  const laborLow = r5(hLow * rates.hourly_rate);
  const laborHigh = r5(hHigh * rates.hourly_rate);
  const matLow = r5(mLowRaw * markup);
  const matHigh = r5(mHighRaw * markup);

  const flags = [...scope.flags];
  let low = laborLow + matLow;
  let high = laborHigh + matHigh;
  if (low < rates.min_job) {
    low = rates.min_job;
    flags.push(`Shop minimum of ${usd(rates.min_job)} applies`);
  }
  if (high < low * 1.15) high = r5(low * 1.15);

  return {
    low,
    high,
    category: scope.category,
    summary: scope.summary,
    explanation: scope.explanation,
    labor_hours_low: hLow,
    labor_hours_high: hHigh,
    materials_low: matLow,
    materials_high: matHigh,
    line_items: [
      { label: `Labor · ${hLow}–${hHigh} hrs @ ${usd(rates.hourly_rate)}/hr`, low: laborLow, high: laborHigh },
      {
        label: `Materials & consumables${markup > 1 ? ` (incl. ${Math.round((markup - 1) * 100)}% handling)` : ""}`,
        low: matLow,
        high: matHigh,
      },
    ],
    confidence: scope.confidence,
    flags,
    source,
    model,
    created_at: new Date().toISOString(),
  };
}

interface Rule {
  words: string[];
  category: string;
  hours: [number, number];
  materials: [number, number];
}

const RULES: Rule[] = [
  { words: ["railing", "handrail", "stair", "banister"], category: "Railing repair / build", hours: [6, 14], materials: [180, 650] },
  { words: ["carport", "awning", "canopy", "pergola"], category: "Carport / awning repair", hours: [5, 14], materials: [200, 900] },
  { words: ["gate", "hinge", "latch", "closer"], category: "Gate repair", hours: [2, 5], materials: [40, 180] },
  { words: ["fence", "picket", "pickets", "post", "posts"], category: "Fence repair", hours: [3, 8], materials: [80, 400] },
  { words: ["trailer", "hitch", "tongue", "coupler", "axle"], category: "Trailer repair", hours: [2, 6], materials: [30, 160] },
  { words: ["deck", "porch", "boards", "joist"], category: "Deck / porch repair", hours: [4, 12], materials: [150, 700] },
  { words: ["roof", "shingle", "shingles", "gutter", "gutters"], category: "Roof / gutter repair", hours: [3, 8], materials: [90, 450] },
  { words: ["door", "frame", "lock", "deadbolt"], category: "Door repair", hours: [1.5, 4], materials: [40, 220] },
  { words: ["drywall", "sheetrock", "hole", "holes", "patch"], category: "Drywall patch", hours: [2, 5], materials: [25, 90] },
  { words: ["outlet", "outlets", "switch", "light", "fixture", "fan", "breaker", "wiring", "electrical", "gfci"], category: "Electrical fix", hours: [1, 4], materials: [20, 160] },
  { words: ["ac", "hvac", "furnace", "thermostat", "condensate", "vent", "duct"], category: "HVAC service", hours: [1.5, 4], materials: [30, 250] },
  { words: ["rip", "ripped", "tear", "torn", "tears", "screen", "upholstery", "canvas"], category: "Screen / fabric repair", hours: [1, 3], materials: [20, 120] },
  { words: ["squeak", "squeaky", "squeaks", "creak", "creaky", "sticking", "sticks"], category: "Squeak & sticking fix", hours: [0.75, 2.5], materials: [10, 60] },
  { words: ["dent", "bumper", "fender", "scratch", "panel"], category: "Auto / body repair", hours: [2, 6], materials: [40, 300] },
  { words: ["sprinkler", "irrigation", "yard", "landscaping", "tree", "shrubs"], category: "Landscape repair", hours: [2, 6], materials: [40, 260] },
  { words: ["paint", "painting", "stain", "repaint"], category: "Painting", hours: [3, 10], materials: [60, 300] },
  { words: ["leak", "faucet", "pipe", "toilet", "drain", "plumbing"], category: "Plumbing fix", hours: [1, 4], materials: [25, 180] },
  { words: ["weld", "welding", "crack", "cracked", "bracket", "broken"], category: "Crack / weld repair", hours: [1.5, 4], materials: [20, 120] },
  { words: ["mount", "install", "tv", "shelf", "shelves", "mailbox"], category: "Install / mount", hours: [1, 3], materials: [15, 120] },
];

const BIGGER = ["large", "entire", "whole", "long", "commercial", "multiple", "several", "two", "three", "both"];
const SMALLER = ["small", "minor", "quick", "single", "one", "little", "tiny"];

/** Offline estimator: keyword scope + shop rate card. Always works, never calls the network. */
export function rateCardScope(note: string, hasPhoto: boolean): Scope {
  const text = ` ${(note || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ")} `;
  const has = (w: string) => text.includes(` ${w} `);
  const scored = RULES.map((r) => ({ r, score: r.words.filter(has).length })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);

  const primary = scored[0]?.r ?? { category: "General repair", hours: [2, 6] as [number, number], materials: [50, 250] as [number, number], words: [] };
  let [hLow, hHigh] = primary.hours;
  let [mLow, mHigh] = primary.materials;
  const flags: string[] = [];
  const why: string[] = [`Matched "${primary.category}" from the job note`];

  if (scored[1]) {
    hLow += scored[1].r.hours[0] * 0.25;
    hHigh += scored[1].r.hours[1] * 0.25;
    mLow += scored[1].r.materials[0] * 0.25;
    mHigh += scored[1].r.materials[1] * 0.25;
    why.push(`added some time for related ${scored[1].r.category.toLowerCase()} work`);
  }
  if (BIGGER.some(has)) {
    hLow *= 1.35; hHigh *= 1.35; mLow *= 1.35; mHigh *= 1.35;
    why.push("sized up because the note describes a bigger job");
  } else if (SMALLER.some(has)) {
    hLow *= 0.8; hHigh *= 0.8; mLow *= 0.8; mHigh *= 0.8;
    why.push("sized down because the note describes a small job");
  }
  if (has("rust") || has("rusted") || has("rusty")) {
    mLow *= 1.15; mHigh *= 1.2;
    why.push("allowed for rust prep and primer");
  }
  if (has("urgent") || has("asap") || has("emergency") || has("today")) flags.push("Customer says it's urgent — consider a rush fee");
  if (!hasPhoto) flags.push("No photo attached — range is wider");
  if (!scored.length) flags.push("Couldn't tell the trade from the note — confirm scope on site");

  const confidence: Scope["confidence"] = scored.length && hasPhoto ? "medium" : "low";
  return {
    category: primary.category,
    summary: (note || "").trim().slice(0, 140) || primary.category,
    hours_low: hLow,
    hours_high: hHigh,
    materials_low: mLow,
    materials_high: mHigh,
    explanation: `${why.join("; ")}. Priced with the shop's own labor rate, material handling and minimum charge. Final price is set after a quick on-site look.`,
    confidence,
    flags,
  };
}

export function rateCardEstimate(rates: ShopRates, note: string, hasPhoto: boolean): EstimateResult {
  return priceScope(rates, rateCardScope(note, hasPhoto), "rate-card");
}
