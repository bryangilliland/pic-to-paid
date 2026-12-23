import type { DB, Draft, Invoice, Job, Lead, Message, Shop } from "./types";
import { DEFAULT_DURATION_MIN } from "./schedule";
import { classifyIntake } from "./intake";

export function hydrateShop(shop: Shop): Shop {
  return {
    ...shop,
    payment_link: shop.payment_link ?? "",
    review_url: shop.review_url ?? "",
    parts_catalog: Array.isArray(shop.parts_catalog) ? shop.parts_catalog : [],
    hourly_rate: Number(shop.hourly_rate),
    labor_cost_rate: Number(shop.labor_cost_rate),
    material_markup: Number(shop.material_markup),
    min_job: Number(shop.min_job),
  };
}

export function hydrateLead(lead: Lead): Lead {
  return {
    ...lead,
    intake_tag: lead.intake_tag ?? classifyIntake(lead.note),
    intake_source: lead.intake_source ?? "customer",
    estimate_low: Number(lead.estimate_low ?? 0),
    estimate_high: Number(lead.estimate_high ?? 0),
  };
}

export function hydrateJob(job: Job): Job {
  return {
    ...job,
    quote_amount: Number(job.quote_amount ?? 0),
    scheduled_at: job.scheduled_at ?? null,
    duration_minutes: Number(job.duration_minutes) > 0 ? Number(job.duration_minutes) : DEFAULT_DURATION_MIN,
    parts_list: Array.isArray(job.parts_list) ? job.parts_list : null,
  };
}

export function hydrateInvoice(inv: Invoice): Invoice {
  return { ...inv, amount: Number(inv.amount) };
}

export function hydrateMessage(m: Message): Message {
  return m;
}

export function hydrateDraft(d: Draft): Draft {
  return d;
}

/** Fill defaults so demo v2 rows and older cloud rows keep working. */
export function hydrateDb(db: DB): DB {
  return {
    ...db,
    version: 3,
    shop: hydrateShop(db.shop),
    leads: (db.leads ?? []).map(hydrateLead),
    jobs: (db.jobs ?? []).map(hydrateJob),
    invoices: (db.invoices ?? []).map(hydrateInvoice),
    drafts: db.drafts ?? [],
    messages: db.messages ?? [],
    clock_offset_days: db.clock_offset_days ?? 0,
  };
}
