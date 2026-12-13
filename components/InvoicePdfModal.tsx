"use client";
import { useEffect, useState } from "react";
import { Modal } from "./ui";
import { buildInvoicePdf, type InvoiceDoc } from "@/lib/invoice-pdf";

/** Generates the invoice PDF in the browser and shows it in a modal (blob: URL). Open/Download buttons never hit popup blockers. */
export function InvoicePdfModal({ doc, onClose }: { doc: InvoiceDoc | null; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!doc) return;
    let live = true, made: string | null = null;
    setUrl(null); setErr("");
    buildInvoicePdf(doc).then((b) => { made = URL.createObjectURL(b); if (live) setUrl(made); }).catch((e: Error) => live && setErr(e.message || "Couldn't build the PDF"));
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [doc]);
  const file = `Invoice-${doc?.number ?? "invoice"}.pdf`;
  return (
    <Modal open={!!doc} onClose={onClose} title={doc ? `Invoice ${doc.number}` : ""} wide>
      <div className="space-y-3" data-testid="invoice-pdf-modal">
        <div className="flex flex-wrap gap-2">
          <a className={`btn-primary ${url ? "" : "pointer-events-none opacity-50"}`} href={url ?? "#"} target="_blank" rel="noreferrer" data-testid="pdf-open">Open PDF in new tab</a>
          <a className={`btn-navy ${url ? "" : "pointer-events-none opacity-50"}`} href={url ?? "#"} download={file} data-testid="pdf-download">Download PDF</a>
        </div>
        {err && <p className="text-sm text-brick">{err}</p>}
        {!url && !err && <p className="py-10 text-center text-sm text-muted">Building your invoice PDF…</p>}
        {url && <iframe title={`${file} preview`} src={url} data-testid="pdf-frame" className="h-[62vh] w-full rounded-xl border border-line bg-white" />}
        <p className="text-xs text-muted">Preview blank on your phone or tablet? Tap <b>Open PDF in new tab</b> or <b>Download PDF</b>. It's the same print-ready file.</p>
      </div>
    </Modal>
  );
}
