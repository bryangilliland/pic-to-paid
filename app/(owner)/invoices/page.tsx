"use client";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { agingBucket, balanceOf, paidOn } from "@/lib/metrics";
import { daysSince, shortDate, usd } from "@/lib/format";
import { DemoClock } from "@/components/DemoClock";
import { EmailPreview } from "@/components/EmailPreview";
import { Modal, Stat } from "@/components/ui";
import type { Invoice } from "@/lib/types";

export default function Invoices() {
  const { db, nowMs, recordPayment } = useStore();
  const [preview, setPreview] = useState<string | null>(null);
  const [paying, setPaying] = useState<Invoice | null>(null);
  const [amt, setAmt] = useState("");
  const [method, setMethod] = useState("Zelle");
  const [showPaid, setShowPaid] = useState(false);
  if (!db) return null;
  const now = nowMs();
  const unpaid = db.invoices.filter((i) => i.status === "unpaid").sort((a, b) => a.issued_at.localeCompare(b.issued_at));
  const paid = db.invoices.filter((i) => i.status === "paid").sort((a, b) => b.issued_at.localeCompare(a.issued_at));
  const open = unpaid.reduce((s, i) => s + balanceOf(db, i), 0);
  const sent = db.reminders.filter((r) => r.status === "sent").length;
  const sched = db.reminders.filter((r) => r.status === "scheduled").length;
  const rem = preview ? db.reminders.find((r) => r.id === preview) : null;
  const remJob = rem ? db.jobs.find((j) => j.id === db.invoices.find((i) => i.id === rem.invoice_id)?.job_id) : null;

  const card = (inv: Invoice) => {
    const job = db.jobs.find((j) => j.id === inv.job_id);
    const bal = balanceOf(db, inv);
    const age = daysSince(inv.issued_at, now);
    const rs = db.reminders.filter((r) => r.invoice_id === inv.id).sort((a, b) => a.stage - b.stage);
    return (
      <div key={inv.id} className="card space-y-3 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-muted">{inv.number} · issued {shortDate(inv.issued_at)}</p>
            <h3 className="text-lg font-semibold">{job?.title}</h3>
            <p className="text-sm text-muted">{job?.customer_name}</p>
          </div>
          <div className="text-right">
            <p className="font-display text-2xl font-semibold">{usd(inv.status === "paid" ? inv.amount : bal, true)}</p>
            {inv.status === "paid" ? <span className="chip bg-moss/10 text-moss">Paid {inv.paid_at ? shortDate(inv.paid_at) : ""}</span>
              : <span className={`chip ${age > 60 ? "bg-brick/10 text-brick" : age > 30 ? "bg-amber/10 text-amber" : "bg-navy/10 text-navy"}`}>{age} days · {agingBucket(age)} bucket</span>}
            {paidOn(db, inv) > 0 && inv.status !== "paid" && <p className="mt-1 text-xs text-muted">{usd(paidOn(db, inv))} of {usd(inv.amount)} paid</p>}
          </div>
        </div>
        <ol className="grid gap-2 sm:grid-cols-3">
          {rs.map((r) => (
            <li key={r.id} className={`rounded-xl border p-3 text-xs ${r.status === "sent" ? "border-moss/30 bg-moss/5" : r.status === "canceled" ? "border-line bg-cream/50 text-muted" : "border-line bg-white"}`}>
              <div className="flex items-center justify-between"><b className="text-sm">Day {r.stage}</b><span className="font-semibold uppercase tracking-wide">{r.status === "sent" ? "✓ Sent" : r.status === "canceled" ? "Canceled" : "Scheduled"}</span></div>
              <p className="mt-0.5 text-muted">{r.status === "sent" ? `Sent ${shortDate(r.sent_at ?? r.scheduled_for)}` : r.status === "canceled" ? "Paid before send" : `Sends ${shortDate(r.scheduled_for)}`}</p>
              <button className="mt-1.5 font-semibold text-rust underline underline-offset-2" onClick={() => setPreview(r.id)}>Preview email</button>
            </li>
          ))}
        </ol>
        {inv.status === "unpaid" && <div className="flex justify-end"><button className="btn-primary" onClick={() => { setPaying(inv); setAmt(String(bal)); }}>Record Payment</button></div>}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="kicker">Automated follow-ups</p>
        <h1 className="text-3xl font-semibold sm:text-4xl">Invoices & Follow-Ups</h1>
        <p className="text-sm text-muted">Completing a job creates the invoice and schedules polite reminders at 3, 7 and 14 days. Paying stops them.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Unpaid balance" value={usd(open)} sub={`${unpaid.length} open invoices`} tone="rust" />
        <Stat label="Reminders sent" value={String(sent)} sub="logged with email previews" tone="moss" />
        <Stat label="Scheduled" value={String(sched)} sub="waiting on the scheduler" />
      </div>
      <DemoClock />
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Unpaid</h2>
        {unpaid.length ? unpaid.map(card) : <div className="card p-6 text-center text-sm text-muted">Everything is paid. Nice work.</div>}
      </section>
      <section className="space-y-3">
        <button className="text-xl font-semibold" onClick={() => setShowPaid((v) => !v)}>Paid ({paid.length}) <span className="text-sm text-rust">{showPaid ? "hide" : "show"}</span></button>
        {showPaid && paid.map(card)}
      </section>

      <Modal open={!!rem} onClose={() => setPreview(null)} title={rem ? `Day ${rem.stage} reminder` : ""}>
        {rem && <EmailPreview r={rem} to={`${remJob?.customer_name ?? ""} <${remJob?.customer_contact ?? ""}>`} from={`${db.shop.name} <${db.shop.email}>`} />}
      </Modal>
      <Modal open={!!paying} onClose={() => setPaying(null)} title={`Record payment · ${paying?.number ?? ""}`}>
        {paying && (
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const v = Number(amt); if (v > 0) { recordPayment(paying.id, Math.min(v, balanceOf(db, paying)), method); setPaying(null); } }}>
            <div><label className="label" htmlFor="amt">Amount</label><input id="amt" type="number" step="0.01" min="0.01" className="input text-lg font-semibold" value={amt} onChange={(e) => setAmt(e.target.value)} /></div>
            <div><label className="label" htmlFor="m">Method</label>
              <select id="m" className="input" value={method} onChange={(e) => setMethod(e.target.value)}>{["Zelle", "Card", "Check", "Cash", "ACH"].map((m) => <option key={m}>{m}</option>)}</select></div>
            <button className="btn-primary w-full py-2.5">Record {usd(Number(amt) || 0, true)}</button>
          </form>
        )}
      </Modal>
    </div>
  );
}
