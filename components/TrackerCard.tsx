"use client";
import { useEffect, useState } from "react";
import type { DB, Job } from "@/lib/types";
import { QrSvg } from "./QrCode";
import { Modal } from "./ui";
import { EmailCard } from "./EmailCard";
import { confirmationEmail } from "@/lib/templates";

/** Owner view of the customer's live tracker link, QR and confirmation email. */
export function TrackerCard({ db, job }: { db: DB; job: Job }) {
  const [origin, setOrigin] = useState("");
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => setOrigin(window.location.origin), []);
  const url = `${origin}/track/${job.tracking_token}`;
  const lead = job.lead_id ? db.leads.find((l) => l.id === job.lead_id) : undefined;
  const logged = db.messages.find((m) => m.kind === "confirmation" && (m.tracking_token === job.tracking_token || (job.lead_id && m.lead_id === job.lead_id)));
  const email = logged ?? { ...confirmationEmail({ shop: db.shop, customerName: job.customer_name, contact: job.customer_contact, note: lead?.note ?? job.notes ?? job.title, low: lead?.estimate_low ?? 0, high: lead?.estimate_high ?? 0, trackingUrl: url }), sent_at: new Date().toISOString() };
  return (
    <div className="card space-y-3 p-5" data-testid="tracker-card">
      <h2 className="text-xl font-semibold">Customer tracker & QR</h2>
      <div className="flex items-center gap-3">
        <div className="rounded-xl border border-line bg-white p-1.5"><QrSvg value={url} className="w-24" /></div>
        <p className="text-xs text-muted">{job.customer_name.split(" ")[0] || "Your customer"} sees live status, photo, quote and invoice here. No login needed.</p>
      </div>
      <code className="block break-all rounded-lg bg-cream px-2 py-1.5 text-[11px]">{url}</code>
      <div className="flex flex-wrap gap-2">
        <button className="btn-navy" onClick={() => navigator.clipboard?.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {})}>{copied ? "Copied ✓" : "Copy link"}</button>
        <a className="btn-ghost" href={url} target="_blank" rel="noreferrer">Open tracker ↗</a>
        <button className="btn-ghost" onClick={() => setOpen(true)}>Confirmation email</button>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Customer confirmation email">
        <EmailCard from={`${db.shop.name} <${db.shop.email}>`} to={`${job.customer_name} <${job.customer_contact}>`} subject={email.subject} body={email.body.split(/https?:\/\/\S+\/track\/[a-f0-9]+/).join(url)} when={email.sent_at} tag={logged ? "Sent" : "Preview"} qr={url} brand={{ name: db.shop.name, color: db.shop.brand_color, logo: db.shop.logo_url }} />
      </Modal>
    </div>
  );
}
