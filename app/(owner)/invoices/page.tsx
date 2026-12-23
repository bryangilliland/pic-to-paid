"use client";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { agingBucket, balanceOf, paidOn } from "@/lib/metrics";
import { daysSince, shortDate, usd } from "@/lib/format";
import { DemoClock } from "@/components/DemoClock";
import { EmailPreview } from "@/components/EmailPreview";
import { Modal, Stat } from "@/components/ui";
import type { Invoice, Message } from "@/lib/types";
import { EmailCard } from "@/components/EmailCard";
import { InvoicePdfModal } from "@/components/InvoicePdfModal";
import { invoiceDocFromDb, type InvoiceDoc } from "@/lib/invoice-pdf";
import { invoiceVars, reminderTemplate, render, trackUrl } from "@/lib/templates";

export default function Invoices() {
  const { db, nowMs, recordPayment } = useStore();
  const [preview, setPreview] = useState<string | null>(null);
  const [msgView, setMsgView] = useState<Message | null>(null);
  const [pdfDoc, setPdfDoc] = useState<InvoiceDoc | null>(null);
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
  const remInv = rem ? db.invoices.find((i) => i.id === rem.invoice_id) : null;
  const remJob = remInv ? db.jobs.find((j) => j.id === remInv.job_id) : null;
  const live = rem && remInv && remJob ? render(reminderTemplate(rem.stage, db.shop), invoiceVars(remInv, remJob.customer_name, remJob.title, db.shop, trackUrl(remJob.tracking_token))) : undefined;
  const messages = [...db.messages].sort((a, b) => b.sent_at.localeCompare(a.sent_at));
  const brand = { name: db.shop.name, color: db.shop.brand_color, logo: db.shop.logo_url };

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
        {db.messages.filter((m) => m.kind === "thank_you" && m.invoice_id === inv.id).map((m) => (
          <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-moss/30 bg-moss/5 p-3 text-xs" data-testid="thank-you">
            <span><b className="text-sm text-moss">✓ Sent · Thank you</b> <span className="text-muted">· {shortDate(m.sent_at)} · {m.subject}</span></span>
            <button className="font-semibold text-rust underline underline-offset-2" onClick={() => setMsgView(m)}>Preview email</button>
          </div>
        ))}
        <div className="rounded-xl bg-cream p-3 text-xs" data-testid="payment-link">
          <p className="font-semibold text-navy">Payment link</p>
          {db.shop.payment_link ? <a href={db.shop.payment_link} className="break-all text-rust underline" target="_blank" rel="noreferrer">{db.shop.payment_link}</a>
            : <p className="text-muted">No pay link on file. Add one in Shop & QR, or collect by card, Zelle, check, or cash.</p>}
        </div>
        {db.drafts.filter((d) => d.invoice_id === inv.id && d.status === "pending").map((d) => (
          <p key={d.id} className="text-xs text-amber">Invoice send is waiting for approval. <a href="/approvals" className="font-semibold underline">Open approvals</a></p>
        ))}
        {db.drafts.filter((d) => d.kind === "review_ask" && d.invoice_id === inv.id && d.status === "pending").map((d) => (
          <p key={d.id} className="text-xs text-amber" data-testid="review-ask-pending">Review ask is waiting for approval. <a href="/approvals" className="font-semibold underline">Open approvals</a></p>
        ))}
        <div className="flex flex-wrap justify-end gap-2">
          {job && <button className="btn-navy" onClick={() => setPdfDoc(invoiceDocFromDb(db, inv, job, window.location.origin))}>View Invoice</button>}
          {inv.status === "unpaid" && <button className="btn-primary" onClick={() => { setPaying(inv); setAmt(String(bal)); }}>Record Payment</button>}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="kicker">Automated follow-ups</p>
        <h1 className="text-3xl font-semibold sm:text-4xl">Invoices & Follow-Ups</h1>
        <p className="text-sm text-muted">Completing a job creates the invoice and schedules your 3, 7 and 14-day reminders (edit the wording in Shop & QR). Recording payment stops them and sends the thank-you.</p>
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
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Customer messages <span className="text-sm font-normal text-muted">· confirmations, thank-yous, and approved drafts</span></h2>
        <ul className="card divide-y divide-line text-sm" data-testid="messages-log">
          {messages.slice(0, 12).map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
              <span className="min-w-0"><span className={`chip mr-2 ${m.kind === "thank_you" ? "bg-moss/10 text-moss" : "bg-navy/10 text-navy"}`}>{m.kind === "thank_you" ? "Sent · Thank you" : m.kind === "confirmation" ? "Sent · Confirmation + QR" : `Approved · ${m.kind.replace("_", " ")}`}</span><b>{m.to_name}</b> <span className="text-muted">· {m.subject} · {shortDate(m.sent_at)}</span></span>
              <button className="text-xs font-semibold text-rust underline underline-offset-2" onClick={() => setMsgView(m)}>Preview</button>
            </li>
          ))}
          {!messages.length && <li className="px-4 py-6 text-center text-xs text-muted">No customer messages yet.</li>}
        </ul>
      </section>
      <Modal open={!!msgView} onClose={() => setMsgView(null)} title={msgView?.kind === "thank_you" ? "Paid thank-you" : "Request confirmation"}>
        {msgView && <EmailCard from={`${db.shop.name} <${db.shop.email}>`} to={`${msgView.to_name} <${msgView.to_contact}>`} subject={msgView.subject} body={msgView.body} when={msgView.sent_at} qr={msgView.kind === "confirmation" && msgView.tracking_token ? (msgView.body.match(/https?:\/\/\S+\/track\/[a-f0-9]+/)?.[0] ?? trackUrl(msgView.tracking_token)) : undefined} brand={brand} />}
      </Modal>

      <Modal open={!!rem} onClose={() => setPreview(null)} title={rem ? `Day ${rem.stage} reminder` : ""}>
        {rem && <EmailPreview r={rem} live={live} to={`${remJob?.customer_name ?? ""} <${remJob?.customer_contact ?? ""}>`} from={`${db.shop.name} <${db.shop.email}>`} />}
      </Modal>
      <InvoicePdfModal doc={pdfDoc} onClose={() => setPdfDoc(null)} />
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
