"use client";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { EmailCard } from "@/components/EmailCard";
import { Empty } from "@/components/ui";
import type { Draft, DraftKind } from "@/lib/types";

const LABEL: Record<DraftKind, string> = {
  quote: "Quote",
  invoice: "Invoice",
  review_ask: "Review ask",
  day_before: "Day-before reminder",
};

export default function ApprovalsPage() {
  const { db, approveDraft, discardDraft, updateDraft } = useStore();
  const [edit, setEdit] = useState<string | null>(null);
  if (!db) return null;
  const pending = db.drafts.filter((d) => d.status === "pending").sort((a, b) => b.created_at.localeCompare(a.created_at));
  const brand = { name: db.shop.name, color: db.shop.brand_color, logo: db.shop.logo_url };

  const card = (d: Draft) => (
    <div key={d.id} className="card space-y-3 p-5" data-testid={`draft-${d.kind}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="chip bg-amber/10 text-amber">Waiting for approval</span>
          <h2 className="mt-2 text-xl font-semibold">{LABEL[d.kind]} · {d.to_name}</h2>
          <p className="text-sm text-muted">Nothing goes to the customer until you approve this draft.</p>
        </div>
      </div>
      {edit === d.id ? (
        <div className="space-y-2">
          <input className="input" value={d.subject} onChange={(e) => updateDraft(d.id, { subject: e.target.value })} aria-label="Draft subject" />
          <textarea className="input" rows={8} value={d.body} onChange={(e) => updateDraft(d.id, { body: e.target.value })} aria-label="Draft body" />
        </div>
      ) : (
        <EmailCard from={`${db.shop.name} <${db.shop.email}>`} to={`${d.to_name} <${d.to_contact}>`} subject={d.subject} body={d.body} tag="Draft" brand={brand} />
      )}
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" onClick={() => approveDraft(d.id)}>Approve</button>
        <button className="btn-ghost" onClick={() => setEdit(edit === d.id ? null : d.id)}>{edit === d.id ? "Done editing" : "Edit draft"}</button>
        <button className="btn-ghost" onClick={() => discardDraft(d.id)}>Discard</button>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <div>
        <p className="kicker">Owner approval</p>
        <h1 className="text-3xl font-semibold sm:text-4xl">Approvals</h1>
        <p className="text-sm text-muted">The quote, the invoice, the review ask, and the day-before reminder wait here. Approving logs a preview. No email is sent from this app.</p>
      </div>
      {pending.length ? pending.map(card) : <Empty>Nothing waiting for approval.</Empty>}
    </div>
  );
}
