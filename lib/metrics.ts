import type { DB, Invoice, Job } from "./types";
import { daysSince } from "./format";

export interface JobNumbers {
  hours: number;
  laborCost: number;
  materialsCost: number;
  quote: number;
  profit: number;
  margin: number;
}

export function jobNumbers(db: DB, job: Job, realNowMs: number = Date.now()): JobNumbers {
  let hours = db.time_entries.filter((t) => t.job_id === job.id).reduce((s, t) => s + Number(t.hours || 0), 0);
  if (job.timer_started_at) hours += Math.max(0, realNowMs - Date.parse(job.timer_started_at)) / 3_600_000;
  const laborCost = hours * db.shop.labor_cost_rate;
  const materialsCost = db.materials.filter((m) => m.job_id === job.id).reduce((s, m) => s + Number(m.quantity) * Number(m.unit_cost), 0);
  const quote = Number(job.quote_amount || 0);
  const profit = quote - laborCost - materialsCost;
  return { hours, laborCost, materialsCost, quote, profit, margin: quote > 0 ? profit / quote : 0 };
}

export function paidOn(db: DB, inv: Invoice): number {
  return db.payments.filter((p) => p.invoice_id === inv.id).reduce((s, p) => s + Number(p.amount), 0);
}

export function balanceOf(db: DB, inv: Invoice): number {
  return Math.max(0, Math.round((Number(inv.amount) - paidOn(db, inv)) * 100) / 100);
}

export type AgingBucket = "0–30" | "31–60" | "60+";

export function agingBucket(days: number): AgingBucket {
  if (days <= 30) return "0–30";
  if (days <= 60) return "31–60";
  return "60+";
}

export function dashboardNumbers(db: DB, nowMs: number, realNowMs: number = Date.now()) {
  const cashCollected = db.payments.reduce((s, p) => s + Number(p.amount), 0);
  const buckets: Record<AgingBucket, { amount: number; count: number }> = {
    "0–30": { amount: 0, count: 0 },
    "31–60": { amount: 0, count: 0 },
    "60+": { amount: 0, count: 0 },
  };
  for (const inv of db.invoices) {
    if (inv.status === "paid") continue;
    const bal = balanceOf(db, inv);
    if (bal <= 0) continue;
    const b = agingBucket(daysSince(inv.issued_at, nowMs));
    buckets[b].amount += bal;
    buckets[b].count += 1;
  }
  const receivables = buckets["0–30"].amount + buckets["31–60"].amount + buckets["60+"].amount;

  const rows = db.jobs.map((job) => ({ job, n: jobNumbers(db, job, realNowMs) }));
  const totalHours = rows.reduce((s, r) => s + r.n.hours, 0);
  const finished = rows.filter((r) => r.job.status === "complete" || r.job.status === "paid");
  const revenue = finished.reduce((s, r) => s + r.n.quote, 0);
  const costs = finished.reduce((s, r) => s + r.n.laborCost + r.n.materialsCost, 0);
  const netProfit = revenue - costs;
  return {
    cashCollected,
    receivables,
    buckets,
    totalHours,
    revenue,
    netProfit,
    netMargin: revenue > 0 ? netProfit / revenue : 0,
    rows,
    newLeads: db.leads.filter((l) => l.status === "new" && l.intake_tag !== "spam").length,
    activeJobs: db.jobs.filter((j) => j.status === "quoted" || j.status === "in_progress").length,
  };
}
