"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { TRACK_STAGES, trackerView, type TrackerView } from "@/lib/tracker";
import { longDate, usd } from "@/lib/format";
import { ShopLogo } from "@/components/ShopLogo";
import { Footer } from "@/components/Footer";
import { InvoicePdfModal } from "@/components/InvoicePdfModal";
import { invoiceDocFromTracker, type InvoiceDoc } from "@/lib/invoice-pdf";

export default function TrackPage() {
  const { token } = useParams<{ token: string }>();
  const { ready, demoDb } = useStore();
  const [view, setView] = useState<TrackerView | null>(null);
  const [missing, setMissing] = useState(false);
  const [pdfDoc, setPdfDoc] = useState<InvoiceDoc | null>(null);

  useEffect(() => {
    if (!ready) return;
    const d = demoDb;
    const job = d?.jobs.find((j) => j.tracking_token === token) ?? null;
    const lead = d?.leads.find((l) => l.tracking_token === token) ?? null;
    if (d && (job || lead)) {
      const inv = job ? d.invoices.find((i) => i.job_id === job.id) ?? null : null;
      setView(trackerView(d.shop, job, lead, inv, inv ? d.payments.filter((p) => p.invoice_id === inv.id) : []));
      return;
    }
    let live = true;
    const load = () => fetch(`/api/track/${encodeURIComponent(token)}`).then((r) => (r.ok ? r.json() : Promise.reject())).then((j: { view: TrackerView }) => { if (live) setView(j.view); }).catch(() => { if (live) setMissing(true); });
    load();
    const i = setInterval(load, 30_000);
    return () => { live = false; clearInterval(i); };
  }, [ready, demoDb, token]);

  if (!view && !missing) return <div className="flex min-h-screen items-center justify-center text-sm text-muted">Loading your job…</div>;
  if (!view) return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="text-2xl font-semibold">We couldn't find that job</h1>
      <p className="max-w-sm text-sm text-muted">Double-check the link from your confirmation email. Demo-shop trackers live in the browser that sent the request.</p>
      <Link href="/" className="btn-navy">Go home</Link>
    </div>
  );
  const color = view.shop.brand_color;
  const balance = view.invoice ? Math.max(0, view.invoice.amount - view.invoice.paid) : 0;
  return (
    <div className="flex min-h-screen flex-col">
      <header className="text-white" style={{ background: `linear-gradient(135deg, ${color}, #132238 140%)` }}>
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-5">
          <ShopLogo src={view.shop.logo_url} name={view.shop.name} color="#132238" className="h-12 w-12 rounded-xl bg-white" />
          <div className="min-w-0"><p className="truncate text-xl font-semibold font-display">{view.shop.name}</p><p className="truncate text-xs text-white/80">{view.shop.tagline || view.shop.trade} · {view.shop.city}</p></div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 space-y-4 px-4 py-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em]" style={{ color }}>Live job tracker</p>
          <h1 className="mt-1 text-3xl font-semibold" data-testid="track-title">{view.title}</h1>
          <p className="text-sm text-muted">Hi {view.customer_first}, here's where your job stands.</p>
        </div>
        <div className="card p-5">
          {view.declined ? (
            <p className="text-sm"><b>{view.shop.name}</b> isn't able to take this one. Call {view.shop.phone || "the shop"} with any questions.</p>
          ) : (
            <ol className="grid grid-cols-5 gap-1.5" aria-label="Job progress">
              {TRACK_STAGES.map((st, i) => {
                const on = i <= view.stage;
                return (
                  <li key={st} className="text-center" aria-current={i === view.stage ? "step" : undefined}>
                    <div className="h-2 rounded-full" style={{ background: on ? color : "#e3ddd0" }} />
                    <p className={`mt-2 text-[11px] font-semibold leading-tight sm:text-xs ${i === view.stage ? "" : on ? "text-navy" : "text-muted"}`} style={i === view.stage ? { color } : undefined}>{on ? "✓ " : ""}{st}</p>
                  </li>
                );
              })}
            </ol>
          )}
          <p className="mt-4 text-sm" data-testid="track-stage">Current stage: <b>{view.declined ? "Not taken" : TRACK_STAGES[view.stage]}</b></p>
          <p className="text-xs text-muted">Last updated {longDate(view.updated_at)} · {new Date(view.updated_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</p>
        </div>
        {view.photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={view.photo} alt="Your job photo" className="h-60 w-full rounded-2xl border border-line object-cover" />
        )}
        <div className="card divide-y divide-line text-sm">
          {view.estimate_high > 0 && <div className="flex justify-between gap-3 px-5 py-3"><span>Ballpark estimate</span><b className="tabular-nums">{usd(view.estimate_low)} – {usd(view.estimate_high)}</b></div>}
          {view.quote !== null && <div className="flex justify-between gap-3 px-5 py-3"><span>Quoted price</span><b className="tabular-nums">{usd(view.quote, true)}</b></div>}
          {view.invoice && <div className="flex justify-between gap-3 px-5 py-3"><span>Invoice {view.invoice.number}</span><b className="tabular-nums">{usd(view.invoice.amount, true)}</b></div>}
          {view.invoice && <div className="flex justify-between gap-3 px-5 py-3"><span>{view.invoice.status === "paid" ? "Paid in full" : "Balance due"}</span><b className="tabular-nums" style={{ color: view.invoice.status === "paid" ? "#2f6b4f" : color }}>{view.invoice.status === "paid" ? `✓ ${view.invoice.paid_at ? longDate(view.invoice.paid_at) : ""}` : usd(balance, true)}</b></div>}
          {view.invoice && view.invoice.status !== "paid" && (
            <div className="px-5 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Payment link</p>
              {view.payment_link ? <a href={view.payment_link} className="break-all font-semibold underline" style={{ color }}>{view.payment_link}</a> : <p>The shop will add a pay link, or you can pay by card, Zelle, check, or cash.</p>}
            </div>
          )}
          {view.note && <p className="px-5 py-3 text-xs text-muted">Your note: “{view.note}”</p>}
        </div>
        {view.invoice && <button className="btn w-full border-2 py-3" style={{ borderColor: color, color }} onClick={() => setPdfDoc(invoiceDocFromTracker(view, token, window.location.origin))}>View Invoice</button>}
        {view.shop.phone && <a href={`tel:${view.shop.phone}`} className="btn w-full py-3 text-white" style={{ background: color }}>Call {view.shop.name}</a>}
      </main>
      <Footer />
      <InvoicePdfModal doc={pdfDoc} onClose={() => setPdfDoc(null)} />
    </div>
  );
}
