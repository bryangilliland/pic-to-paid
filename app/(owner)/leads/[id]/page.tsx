"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { longDate, usd } from "@/lib/format";
import { Photo } from "@/components/Photo";

export default function LeadPage() {
  const { id } = useParams<{ id: string }>();
  const { db, acceptLead, declineLead , flush } = useStore();
  const router = useRouter();
  const lead = db?.leads.find((l) => l.id === id);
  const mid = lead ? Math.round((lead.estimate_low + lead.estimate_high) / 2 / 5) * 5 : 0;
  const [quote, setQuote] = useState<string>(String(mid));
  const [title, setTitle] = useState<string>(lead?.estimate?.category ?? "");
  if (!db) return null;
  if (!lead) return <div className="card p-6 text-sm">Lead not found. <Link href="/jobs" className="font-semibold text-rust">Back to the board</Link></div>;
  const e = lead.estimate;
  const q = Number(quote);

  return (
    <div className="space-y-5">
      <Link href="/jobs" className="text-sm font-semibold text-muted hover:text-navy">← Job Board</Link>
      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="card overflow-hidden">
          <Photo src={lead.photo_url} alt="Customer job photo" className="h-72 w-full sm:h-96" />
          <div className="space-y-2 p-5">
            <p className="kicker">New lead · {longDate(lead.created_at)}</p>
            <h1 className="text-2xl font-semibold">{lead.customer_name}</h1>
            <p className="text-sm text-muted">{lead.customer_contact}</p>
            <blockquote className="rounded-xl bg-cream p-3 text-sm">“{lead.note || "No note"}”</blockquote>
          </div>
        </div>
        <div className="space-y-4">
          {e && (
            <div className="card space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-semibold">Ballpark estimate</h2>
                <span className={`chip ${e.source === "bedrock" ? "bg-navy text-cream" : "bg-line text-navy"}`}>{e.source === "bedrock" ? `Amazon Bedrock · ${e.model ?? "vision"}` : "Shop rate card"}</span>
              </div>
              <p className="font-display text-4xl font-semibold">{usd(e.low)} – {usd(e.high)}</p>
              <p className="text-sm">{e.summary}</p>
              <ul className="divide-y divide-line rounded-xl border border-line text-sm">
                {e.line_items.map((li) => <li key={li.label} className="flex justify-between gap-3 px-3 py-2"><span>{li.label}</span><span className="shrink-0 tabular-nums">{usd(li.low)}–{usd(li.high)}</span></li>)}
              </ul>
              <p className="text-xs text-muted">{e.explanation}</p>
              {e.flags.length > 0 && <ul className="space-y-1 text-xs text-amber">{e.flags.map((f) => <li key={f}>⚑ {f}</li>)}</ul>}
              <p className="text-xs text-muted">Confidence: <b className="text-navy">{e.confidence}</b></p>
            </div>
          )}
          <form className="card space-y-3 p-5" onSubmit={(ev) => { ev.preventDefault(); const jobId = acceptLead(lead.id, title || "New job", q); if (jobId) flush().then(() => router.push(`/jobs/${jobId}`)); }}>
            <h2 className="text-xl font-semibold">Review & accept</h2>
            <div><label className="label" htmlFor="t">Job title</label><input id="t" className="input" value={title} onChange={(ev) => setTitle(ev.target.value)} required /></div>
            <div>
              <label className="label" htmlFor="q">Your quote ($)</label>
              <input id="q" type="number" min={0} step={5} className="input text-lg font-semibold" value={quote} onChange={(ev) => setQuote(ev.target.value)} required />
              <div className="mt-2 flex flex-wrap gap-2">
                {e && [e.low, mid, e.high].map((v, i) => <button type="button" key={i} className="btn-ghost px-3 py-1 text-xs" onClick={() => setQuote(String(v))}>{["Low", "Mid", "High"][i]} · {usd(v)}</button>)}
              </div>
            </div>
            <p className="text-xs text-muted">Accepting drafts the quote and a parts list. The quote waits on Approvals before it is logged as sent.</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button className="btn-primary" disabled={!(q > 0)}>Accept Job</button>
              <button type="button" className="btn-ghost" onClick={() => { declineLead(lead.id); flush().then(() => router.push("/jobs")); }}>Decline</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
