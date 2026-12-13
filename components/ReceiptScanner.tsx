"use client";
import { useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { downscale, uploadOwnerImage } from "@/lib/image";
import { ocrInBrowser } from "@/lib/ocr-client";
import { SAMPLE_RECEIPT, SAMPLE_RECEIPT_SRC, type ReceiptData, type ReceiptSource } from "@/lib/receipt";
import { usd } from "@/lib/format";

const SOURCE_LABEL: Record<ReceiptSource, string> = { bedrock: "Amazon Bedrock vision", ocr: "On-device OCR", sample: "Sample receipt data" };

/** Scan / upload a receipt → OCR (Bedrock first, on-device fallback) → review → saved into Materials & Costs. */
export function ReceiptScanner({ jobId }: { jobId: string }) {
  const s = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [img, setImg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string>("");
  const [src, setSrc] = useState<ReceiptSource | null>(null);
  const [data, setData] = useState<ReceiptData | null>(null);
  const [vendor, setVendor] = useState("");
  const [desc, setDesc] = useState("");
  const [total, setTotal] = useState("");
  const [err, setErr] = useState("");

  const reset = () => { setImg(null); setData(null); setSrc(null); setErr(""); setBusy(""); };

  async function scan(image: string, isSample: boolean) {
    setImg(image); setData(null); setErr(""); setBusy("Reading receipt…");
    let out: ReceiptData | null = null, source: ReceiptSource = "ocr";
    try {
      const r = await fetch("/api/receipt-ocr", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ image }) });
      const j = (await r.json()) as { source?: string; receipt?: ReceiptData };
      if (r.ok && j.source === "bedrock" && j.receipt && j.receipt.total > 0) { out = j.receipt; source = "bedrock"; }
    } catch { /* fall through to on-device OCR */ }
    if (!out) {
      try {
        setBusy("Bedrock unavailable · running on-device OCR…");
        const { data: d } = await ocrInBrowser(image, (p) => setBusy(`On-device OCR ${Math.round(p * 100)}%`));
        if (d.total > 0) { out = d; if (isSample && !d.vendor) out.vendor = SAMPLE_RECEIPT.vendor; }
      } catch (e) { console.warn("ocr failed", e); }
    }
    if (!out && isSample) { out = SAMPLE_RECEIPT; source = "sample"; }
    setBusy("");
    if (!out) { out = { vendor: "", date: "", summary: "", total: 0, line_items: [] }; setErr("Couldn't read that one. Fill in the fields below."); }
    setSrc(source); setData(out);
    setVendor(out.vendor); setDesc(out.summary || out.line_items.map((l) => l.description).slice(0, 3).join(", ")); setTotal(out.total ? out.total.toFixed(2) : "");
  }

  async function onFile(f: File | undefined) {
    if (!f) return;
    if (!f.type.startsWith("image/")) { setErr("Choose a photo of the receipt."); return; }
    try { await scan(await downscale(f, 1600, "image/jpeg", 0.88), false); } catch { setErr("Couldn't read that photo."); }
  }

  async function save() {
    const t = Number(total);
    if (!(t > 0)) { setErr("Enter the receipt total."); return; }
    setBusy("Saving…");
    try {
      let receipt_url: string | null = null;
      if (img) {
        const thumb = img.startsWith("data:") ? await downscale(await (await fetch(img)).blob(), 900, "image/jpeg", 0.8) : await downscale(await (await fetch(img)).blob(), 900, "image/jpeg", 0.8);
        receipt_url = s.mode === "cloud" ? await uploadOwnerImage(thumb, "receipt") : thumb;
      }
      const description = [vendor.trim(), desc.trim()].filter(Boolean).join(" · ") || "Receipt";
      s.addMaterial(jobId, description.slice(0, 140), 1, Math.round(t * 100) / 100, { vendor: vendor.trim(), receipt_url });
      s.toast(`Receipt added · ${usd(t, true)} to job costs`);
      reset();
    } catch (e) { setErr((e as Error).message); setBusy(""); }
  }

  return (
    <div className="space-y-3 rounded-xl border border-dashed border-line bg-cream/50 p-3" data-testid="receipt-scanner">
      <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Receipt photo" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
      {!img && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary flex-1" onClick={() => fileRef.current?.click()}>📷 Scan / Upload Receipt</button>
          <button type="button" className="btn-ghost flex-1" onClick={() => scan(SAMPLE_RECEIPT_SRC, true)}>Try Sample Receipt</button>
        </div>
      )}
      {img && (
        <div className="grid gap-3 sm:grid-cols-[96px_1fr]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={img} alt="Receipt" className="h-32 w-24 rounded-lg border border-line bg-white object-cover object-top" />
          <div className="space-y-2">
            {busy && <p className="text-sm font-semibold text-navy" aria-live="assertive">{busy}</p>}
            {data && (
              <>
                {src && <span className="chip bg-navy/10 text-navy" data-testid="ocr-source">Read by {SOURCE_LABEL[src]}{data.date ? ` · ${data.date}` : ""}</span>}
                <input aria-label="Vendor" className="input" placeholder="Vendor" value={vendor} onChange={(e) => setVendor(e.target.value)} />
                <input aria-label="Receipt description" className="input" placeholder="What was bought" value={desc} onChange={(e) => setDesc(e.target.value)} />
                <div className="flex gap-2">
                  <input aria-label="Receipt total" type="number" step="0.01" min="0" className="input font-semibold" placeholder="Total $" value={total} onChange={(e) => setTotal(e.target.value)} />
                  <button type="button" className="btn-navy shrink-0" onClick={save} disabled={!!busy}>Save to job costs</button>
                </div>
                {data.line_items.length > 0 && <details className="text-xs text-muted"><summary className="cursor-pointer font-semibold">{data.line_items.length} line items</summary><ul className="mt-1 space-y-0.5">{data.line_items.map((l, i) => <li key={i} className="flex justify-between gap-2"><span>{l.description}</span><span className="tabular-nums">{usd(l.amount, true)}</span></li>)}</ul></details>}
              </>
            )}
            {err && <p className="text-xs text-brick">{err}</p>}
            <button type="button" className="text-xs font-semibold text-muted underline" onClick={reset}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
