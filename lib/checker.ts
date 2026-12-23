import type { DB, Job } from "./types";
import { rateCardEstimate } from "./estimator";
import { doubleBookedIds, formatWhen } from "./schedule";
import { balanceOf } from "./metrics";
import { usd } from "./format";

export type CheckKind = "quote" | "double_book" | "unpaid";

export interface CheckFlag {
  id: string;
  kind: CheckKind;
  title: string;
  detail: string;
  href: string;
}

function quoteRange(db: DB, job: Job): { low: number; high: number; label: string } {
  const lead = job.lead_id ? db.leads.find((l) => l.id === job.lead_id) : undefined;
  if (lead && lead.estimate_high > 0) {
    return { low: Number(lead.estimate_low), high: Number(lead.estimate_high), label: "the lead's rate-card ballpark" };
  }
  const est = rateCardEstimate(db.shop, job.notes || job.title, Boolean(job.photo_url));
  return { low: est.low, high: est.high, label: "the shop rate card" };
}

/** Flag quotes that miss the rate card, overlapping visits, and unpaid invoices. */
export function runChecker(db: DB): CheckFlag[] {
  const flags: CheckFlag[] = [];

  for (const job of db.jobs) {
    if (job.status !== "quoted" && job.status !== "in_progress") continue;
    const range = quoteRange(db, job);
    const q = Number(job.quote_amount);
    if (q > 0 && (q < range.low || q > range.high)) {
      flags.push({
        id: `quote-${job.id}`,
        kind: "quote",
        title: `Quote does not match the rate card · ${job.title}`,
        detail: `${usd(q)} is outside ${range.label} of ${usd(range.low)}–${usd(range.high)}.`,
        href: `/jobs/${job.id}`,
      });
    }
  }

  const booked = doubleBookedIds(db.jobs);
  const seenPairs = new Set<string>();
  const scheduled = db.jobs.filter((j) => booked.has(j.id));
  for (const a of scheduled) {
    for (const b of scheduled) {
      if (a.id >= b.id) continue;
      const key = `${a.id}:${b.id}`;
      if (seenPairs.has(key)) continue;
      seenPairs.add(key);
      flags.push({
        id: `book-${a.id}-${b.id}`,
        kind: "double_book",
        title: "Double booking",
        detail: `${a.title} (${formatWhen(a.scheduled_at!)}) overlaps ${b.title} (${formatWhen(b.scheduled_at!)}).`,
        href: "/schedule",
      });
    }
  }

  for (const inv of db.invoices) {
    if (inv.status !== "unpaid") continue;
    const bal = balanceOf(db, inv);
    if (bal <= 0) continue;
    const job = db.jobs.find((j) => j.id === inv.job_id);
    flags.push({
      id: `unpaid-${inv.id}`,
      kind: "unpaid",
      title: `Unpaid invoice ${inv.number}`,
      detail: `${job?.customer_name ?? "Customer"} still owes ${usd(bal, true)} for ${job?.title ?? "a job"}.`,
      href: "/invoices",
    });
  }

  return flags;
}
