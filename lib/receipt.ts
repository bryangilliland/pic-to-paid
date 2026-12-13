/** Structured receipt data, from Bedrock vision or the on-device OCR parser. */
export interface ReceiptLine { description: string; amount: number }
export interface ReceiptData {
  vendor: string;
  date: string;
  summary: string;
  total: number;
  line_items: ReceiptLine[];
}
export type ReceiptSource = "bedrock" | "ocr" | "sample";

export const SAMPLE_RECEIPT_SRC = "/samples/sample-receipt.png";

/** Exact contents of public/samples/sample-receipt.png (last-resort fallback if OCR can't run). */
export const SAMPLE_RECEIPT: ReceiptData = {
  vendor: "Cowtown Hardware & Supply",
  date: "12/12/2026",
  summary: "PVC pipe, couplings, shutoff valve, drywall patch kit & screws",
  total: 80.99,
  line_items: [
    { description: "PVC pipe 3/4in x 10ft (2 @ 6.48)", amount: 12.96 },
    { description: "Push-fit coupling 3/4in (2 @ 11.97)", amount: 23.94 },
    { description: "1/4-turn shutoff valve", amount: 14.98 },
    { description: "Drywall patch kit 8in", amount: 12.97 },
    { description: "Wood screws 1lb box", amount: 9.97 },
  ],
};

const MONEY = /(-?\$?\s?\d{1,4}(?:,\d{3})*[.,]\d{2})\s*[A-Z]?\s*$/;
const toNum = (s: string) => Number(s.replace(/[$\s]/g, "").replace(/,(?=\d{3}\b)/g, "").replace(",", "."));

/** Deterministic parser for raw OCR text: vendor = first real line, total = TOTAL line (or largest amount). */
export function parseReceiptText(raw: string): ReceiptData {
  const lines = raw.split(/\r?\n/).map((l) => l.replace(/[|_~]+/g, " ").replace(/\s+/g, " ").trim()).filter((l) => l.length > 1);
  const vendor = (lines.find((l) => /[A-Za-z]{3,}/.test(l) && !/receipt|welcome|store #|tel|phone|www\.|http/i.test(l)) ?? "").replace(/[^A-Za-z0-9&'.,\- ]/g, "").trim();
  const dateM = raw.match(/\b(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})\b/) ?? raw.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  const amounts: { line: string; n: number }[] = [];
  for (const l of lines) {
    const m = MONEY.exec(l);
    if (m) { const n = toNum(m[1]); if (Number.isFinite(n)) amounts.push({ line: l, n }); }
  }
  const isTotal = (l: string) => /\b(grand\s*)?total\b/i.test(l) && !/sub\s*-?\s*total/i.test(l);
  const totalRow = [...amounts].reverse().find((a) => isTotal(a.line)) ?? null;
  const skip = /sub\s*-?\s*total|total|tax|change|cash|visa|master|amex|debit|credit|card|balance|tender|due|paid|auth|items?\s*sold/i;
  const line_items = amounts.filter((a) => !skip.test(a.line) && a.n > 0 && !/^\d+\s*@/.test(a.line))
    .map((a) => ({ description: a.line.replace(MONEY, "").replace(/\s+\d+\s*@.*$/, "").replace(/[^A-Za-z0-9&/'".\- ]/g, "").trim() || "Item", amount: Math.round(a.n * 100) / 100 }))
    .filter((l) => (l.description.match(/[A-Za-z]/g) ?? []).length >= 3)
    .slice(0, 12);
  const total = totalRow ? totalRow.n : amounts.length ? Math.max(...amounts.map((a) => a.n)) : 0;
  const summary = line_items.slice(0, 4).map((l) => l.description.replace(/\(.*\)/, "").trim()).filter(Boolean).join(", ");
  return { vendor: vendor.slice(0, 60), date: dateM?.[1] ?? "", summary: summary.slice(0, 140), total: Math.round(total * 100) / 100, line_items };
}

export function cleanReceipt(p: Partial<ReceiptData>): ReceiptData {
  const n = (v: unknown) => { const x = typeof v === "string" ? Number(v.replace(/[$,]/g, "")) : Number(v); return Number.isFinite(x) && x >= 0 && x < 100_000 ? Math.round(x * 100) / 100 : 0; };
  const items = Array.isArray(p.line_items) ? p.line_items : [];
  return {
    vendor: String(p.vendor ?? "").slice(0, 60),
    date: String(p.date ?? "").slice(0, 20),
    summary: String(p.summary ?? "").slice(0, 160),
    total: n(p.total),
    line_items: items.slice(0, 15).map((l) => ({ description: String((l as ReceiptLine)?.description ?? "Item").slice(0, 80), amount: n((l as ReceiptLine)?.amount) })),
  };
}
