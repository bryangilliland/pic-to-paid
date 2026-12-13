"use client";
import type { Reminder } from "@/lib/types";
import { EmailCard } from "./EmailCard";

export function EmailPreview({ r, to, from, live }: { r: Reminder; to: string; from: string; live?: { subject: string; body: string } }) {
  const c = r.status === "scheduled" && live ? live : r;
  return <EmailCard from={from} to={to} subject={c.subject} body={c.body} when={r.sent_at ?? r.scheduled_for} tag={r.status === "sent" ? `Sent · day ${r.stage}` : `Scheduled · day ${r.stage}`} />;
}
