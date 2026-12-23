"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useStore, useTick } from "@/lib/store";
import { jobNumbers } from "@/lib/metrics";
import { clockDuration, hours, pct, shortDate, usd } from "@/lib/format";
import { MarginBar, StatusChip, Empty } from "@/components/ui";
import { Photo } from "@/components/Photo";
import { ReceiptScanner } from "@/components/ReceiptScanner";
import { TrackerCard } from "@/components/TrackerCard";
import { InvoicePdfModal } from "@/components/InvoicePdfModal";
import { invoiceDocFromDb, type InvoiceDoc } from "@/lib/invoice-pdf";
import { PartsListCard } from "@/components/PartsListCard";
import { ScheduleCard } from "@/components/ScheduleCard";

export default function JobPage() {
  const { id } = useParams<{ id: string }>();
  const s = useStore();
  const router = useRouter();
  const now = useTick(1000);
  const [h, setH] = useState("");
  const [hn, setHn] = useState("");
  const [md, setMd] = useState("");
  const [mq, setMq] = useState("1");
  const [mc, setMc] = useState("");
  const [editQuote, setEditQuote] = useState<string | null>(null);
  const [pdfDoc, setPdfDoc] = useState<InvoiceDoc | null>(null);
  const db = s.db;
  if (!db) return null;
  const job = db.jobs.find((j) => j.id === id);
  if (!job) return <div className="card p-6 text-sm">Job not found. <Link href="/jobs" className="font-semibold text-rust">Back to the board</Link></div>;
  const n = jobNumbers(db, job, now);
  const entries = db.time_entries.filter((t) => t.job_id === job.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const mats = db.materials.filter((m) => m.job_id === job.id);
  const invoice = db.invoices.find((i) => i.job_id === job.id);
  const editable = job.status === "quoted" || job.status === "in_progress";
  const costsOpen = job.status !== "paid";

  return (
    <div className="space-y-5">
      <Link href="/jobs" className="text-sm font-semibold text-muted hover:text-navy">← Job Board</Link>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <StatusChip status={job.status} />
          <h1 className="mt-2 text-3xl font-semibold">{job.title}</h1>
          <p className="text-sm text-muted">{job.customer_name} · {job.customer_contact}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {job.status === "quoted" && <button className="btn-primary" onClick={() => s.startJob(job.id)}>Start Work</button>}
          {job.status === "in_progress" && <button className="btn-primary" onClick={async () => { s.completeJob(job.id); await s.flush(); router.push("/invoices"); }}>Mark Complete & Invoice</button>}
          {invoice && <button className="btn-navy" onClick={() => setPdfDoc(invoiceDocFromDb(db, invoice, job, window.location.origin))}>View Invoice</button>}
          {invoice && <Link className="btn-ghost" href="/invoices">{invoice.number} · follow-ups →</Link>}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="card space-y-4 p-5 lg:col-span-1">
          <h2 className="text-xl font-semibold">Job profit</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex items-center justify-between gap-2"><dt>Quote</dt><dd className="font-semibold tabular-nums">
              {editQuote !== null ? (
                <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); s.updateJob(job.id, { quote_amount: Number(editQuote) || 0 }); setEditQuote(null); }}>
                  <input aria-label="Quote amount" type="number" className="input w-24 py-1" value={editQuote} onChange={(e) => setEditQuote(e.target.value)} autoFocus />
                  <button className="btn-navy px-2 py-1 text-xs">Save</button>
                </form>
              ) : (<>{usd(n.quote)} {editable && <button className="ml-1 text-xs text-rust underline" onClick={() => setEditQuote(String(job.quote_amount))}>adjust</button>}</>)}
            </dd></div>
            <div className="flex justify-between"><dt>Labor · {hours(n.hours)} × {usd(db.shop.labor_cost_rate)}/h</dt><dd className="tabular-nums text-brick">−{usd(n.laborCost)}</dd></div>
            <div className="flex justify-between"><dt>Materials & costs</dt><dd className="tabular-nums text-brick">−{usd(n.materialsCost)}</dd></div>
            <div className="flex justify-between border-t border-line pt-2 text-base"><dt className="font-semibold">Profit</dt><dd className={`font-display text-2xl font-semibold tabular-nums ${n.profit >= 0 ? "text-moss" : "text-brick"}`}>{usd(n.profit)}</dd></div>
          </dl>
          <div><div className="mb-1 flex justify-between text-xs font-semibold"><span>Margin</span><span>{pct(n.margin)}</span></div><MarginBar margin={n.margin} /></div>
          <Photo src={job.photo_url} alt="Job photo" className="h-40 w-full rounded-xl" />
          {job.notes && <p className="rounded-xl bg-cream p-3 text-xs">“{job.notes}”</p>}
        </div>

        <div className="card space-y-4 p-5">
          <h2 className="text-xl font-semibold">Time applied</h2>
          <div className="rounded-2xl bg-navy p-4 text-center text-cream">
            <p className="text-xs uppercase tracking-widest text-cream/60">{job.timer_started_at ? "Timer running" : "Timer stopped"}</p>
            <p className="font-display text-4xl font-semibold tabular-nums">{job.timer_started_at ? clockDuration(now - Date.parse(job.timer_started_at)) : "00:00:00"}</p>
            {editable && (job.timer_started_at
              ? <button className="btn mt-3 bg-cream text-navy" onClick={() => s.stopTimer(job.id)}>■ Stop & log</button>
              : <button className="btn-primary mt-3" onClick={() => s.startTimer(job.id)}>▶ Start timer</button>)}
          </div>
          {editable && (
            <form className="grid grid-cols-[80px_1fr_auto] gap-2" onSubmit={(e) => { e.preventDefault(); const v = Number(h); if (v > 0) { s.addTime(job.id, v, hn); setH(""); setHn(""); } }}>
              <input aria-label="Hours" type="number" step="0.25" min="0" placeholder="Hrs" className="input" value={h} onChange={(e) => setH(e.target.value)} />
              <input aria-label="Note" placeholder="What was done" className="input" value={hn} onChange={(e) => setHn(e.target.value)} />
              <button className="btn-navy px-3">Log</button>
            </form>
          )}
          <ul className="divide-y divide-line text-sm">
            {entries.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0"><b className="tabular-nums">{t.hours.toFixed(2)} h</b> <span className="text-muted">· {t.note} · {shortDate(t.created_at)}</span></span>
                {editable && <button className="text-xs text-muted hover:text-brick" onClick={() => s.deleteTime(t.id)} aria-label="Remove time entry">✕</button>}
              </li>
            ))}
            {!entries.length && <Empty>No time logged yet.</Empty>}
          </ul>
        </div>

        <div className="card space-y-4 p-5">
          <h2 className="text-xl font-semibold">Materials & costs</h2>
          {costsOpen && <ReceiptScanner jobId={job.id} />}
          {costsOpen && (
            <form className="grid grid-cols-2 gap-2" onSubmit={(e) => { e.preventDefault(); const q = Number(mq), c = Number(mc); if (md && q > 0 && c >= 0) { s.addMaterial(job.id, md, q, c); setMd(""); setMq("1"); setMc(""); } }}>
              <input aria-label="Item" placeholder="Item (e.g. PVC fittings)" className="input col-span-2" value={md} onChange={(e) => setMd(e.target.value)} />
              <input aria-label="Quantity" type="number" min="0" step="0.5" placeholder="Qty" className="input" value={mq} onChange={(e) => setMq(e.target.value)} />
              <input aria-label="Unit cost" type="number" min="0" step="0.01" placeholder="Unit $" className="input" value={mc} onChange={(e) => setMc(e.target.value)} />
              <button className="btn-navy col-span-2">Add cost</button>
            </form>
          )}
          <ul className="divide-y divide-line text-sm">
            {mats.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2 py-2">
                <span className="flex min-w-0 items-center gap-2">{m.receipt_url && <Photo src={m.receipt_url} alt="Receipt" className="h-10 w-8 shrink-0 rounded border border-line object-top" />}<span className="min-w-0">{m.description} <span className="text-muted">· {m.quantity} × {usd(m.unit_cost, true)}</span>{m.receipt_url && <span className="chip ml-1 bg-moss/10 text-moss">receipt</span>}</span></span>
                <span className="flex items-center gap-2"><b className="tabular-nums">{usd(m.quantity * m.unit_cost, true)}</b>{costsOpen && <button className="text-xs text-muted hover:text-brick" onClick={() => s.deleteMaterial(m.id)} aria-label="Remove material">✕</button>}</span>
              </li>
            ))}
            {!mats.length && <Empty>No materials yet.</Empty>}
          </ul>
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <ScheduleCard job={job} />
        <PartsListCard job={job} />
      </div>
      <div className="grid gap-5 lg:grid-cols-3"><TrackerCard db={db} job={job} /></div>
      <InvoicePdfModal doc={pdfDoc} onClose={() => setPdfDoc(null)} />
    </div>
  );
}
