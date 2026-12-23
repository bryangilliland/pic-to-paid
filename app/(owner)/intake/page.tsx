"use client";
import Link from "next/link";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { INTAKE_LABELS } from "@/lib/intake";
import { shortDate, usd } from "@/lib/format";
import { Empty } from "@/components/ui";
import type { IntakeTag, Lead } from "@/lib/types";

const TAGS: IntakeTag[] = ["new_job", "reschedule", "complaint", "spam"];

export default function IntakePage() {
  const { db, tagLead, addOwnerLead, toast } = useStore();
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [note, setNote] = useState("");
  const [tag, setTag] = useState<IntakeTag | "">("");
  if (!db) return null;

  const open = db.leads.filter((l) => l.status === "new");
  const spam = open.filter((l) => l.intake_tag === "spam").sort((a, b) => b.created_at.localeCompare(a.created_at));
  const inbox = open.filter((l) => l.intake_tag !== "spam").sort((a, b) => b.created_at.localeCompare(a.created_at));

  const card = (l: Lead) => (
    <div key={l.id} className="card space-y-2 p-4" data-testid={`intake-${l.intake_tag}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{l.customer_name}</p>
          <p className="text-xs text-muted">{l.customer_contact} · {shortDate(l.created_at)} · {l.intake_source === "owner" ? "Owner entered" : "Customer page"}</p>
        </div>
        <span className={`chip ${l.intake_tag === "spam" ? "bg-line text-muted" : l.intake_tag === "complaint" ? "bg-brick/10 text-brick" : l.intake_tag === "reschedule" ? "bg-amber/10 text-amber" : "bg-navy/10 text-navy"}`}>{INTAKE_LABELS[l.intake_tag]}</span>
      </div>
      <p className="text-sm">{l.note || "No note"}</p>
      {l.estimate_high > 0 && <p className="text-xs text-muted">Ballpark {usd(l.estimate_low)}–{usd(l.estimate_high)}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-xs font-semibold text-muted" htmlFor={`tag-${l.id}`}>Tag</label>
        <select id={`tag-${l.id}`} className="input w-auto py-1 text-xs" value={l.intake_tag} onChange={(e) => tagLead(l.id, e.target.value as IntakeTag)}>
          {TAGS.map((t) => <option key={t} value={t}>{INTAKE_LABELS[t]}</option>)}
        </select>
        {l.intake_tag !== "spam" && <Link href={`/leads/${l.id}`} className="text-xs font-semibold text-rust underline">Open request</Link>}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <div>
        <p className="kicker">Contractor desk</p>
        <h1 className="text-3xl font-semibold sm:text-4xl">Intake</h1>
        <p className="text-sm text-muted">Incoming requests from the customer page or entered here. Sorted as new job, reschedule, complaint, or spam. Spam is set aside.</p>
      </div>

      <form className="card grid gap-3 p-5 sm:grid-cols-2" onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim() || !contact.trim() || !note.trim()) return;
        addOwnerLead({ customer_name: name.trim(), customer_contact: contact.trim(), note: note.trim(), intake_tag: tag || undefined });
        setName(""); setContact(""); setNote(""); setTag("");
        toast("Request added to intake");
      }}>
        <h2 className="text-xl font-semibold sm:col-span-2">Add a request</h2>
        <div><label className="label" htmlFor="in-name">Customer name</label><input id="in-name" className="input" value={name} onChange={(e) => setName(e.target.value)} required /></div>
        <div><label className="label" htmlFor="in-contact">Phone or email</label><input id="in-contact" className="input" value={contact} onChange={(e) => setContact(e.target.value)} required /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="in-note">Note</label><textarea id="in-note" className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} required /></div>
        <div><label className="label" htmlFor="in-tag">Tag (optional)</label>
          <select id="in-tag" className="input" value={tag} onChange={(e) => setTag(e.target.value as IntakeTag | "")}>
            <option value="">Sort from the note</option>
            {TAGS.map((t) => <option key={t} value={t}>{INTAKE_LABELS[t]}</option>)}
          </select>
        </div>
        <div className="flex items-end"><button className="btn-primary">Save request</button></div>
      </form>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Inbox <span className="text-muted">· {inbox.length}</span></h2>
        {inbox.length ? inbox.map(card) : <Empty>No open requests.</Empty>}
      </section>

      <section className="space-y-3" data-testid="spam-aside">
        <h2 className="text-xl font-semibold">Spam set aside <span className="text-muted">· {spam.length}</span></h2>
        <p className="text-sm text-muted">These stay out of the job board and the morning brief.</p>
        {spam.length ? spam.map(card) : <Empty>No spam waiting.</Empty>}
      </section>
    </div>
  );
}
