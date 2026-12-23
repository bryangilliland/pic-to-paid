import type { DB } from "./types";
import { sameDay } from "./schedule";
import { usd } from "./format";

export interface MorningBrief {
  todayJobs: DB["jobs"];
  moneyIn: number;
  moneyInCount: number;
  newLeads: DB["leads"];
  pendingApprovals: number;
}

/** In-app morning brief. Computed when the owner opens it. No scheduled routine. */
export function morningBrief(db: DB, nowMs: number): MorningBrief {
  const todayJobs = db.jobs
    .filter((j) => (j.scheduled_at && sameDay(j.scheduled_at, nowMs)) || j.status === "in_progress")
    .sort((a, b) => (a.scheduled_at ?? a.created_at).localeCompare(b.scheduled_at ?? b.created_at));
  const todaysPays = db.payments.filter((p) => sameDay(p.received_at, nowMs));
  const moneyIn = todaysPays.reduce((s, p) => s + Number(p.amount), 0);
  const newLeads = db.leads.filter((l) => l.status === "new" && l.intake_tag !== "spam");
  return {
    todayJobs,
    moneyIn,
    moneyInCount: todaysPays.length,
    newLeads,
    pendingApprovals: db.drafts.filter((d) => d.status === "pending").length,
  };
}

export function moneyInLabel(n: number): string {
  return usd(n, true);
}
