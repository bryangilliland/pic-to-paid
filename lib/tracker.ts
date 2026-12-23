import type { Invoice, Job, Lead, Payment, Shop } from "./types";
import { firstName } from "./format";

export const TRACK_STAGES = ["Request Received", "Quoted", "In Progress", "Complete", "Paid"] as const;

export interface TrackerView {
  shop: { name: string; city: string; phone: string; email: string; tagline: string; logo_url: string | null; brand_color: string; trade: string };
  payment_link: string;
  customer_first: string;
  customer_name: string;
  title: string;
  note: string;
  photo: string | null;
  stage: number;
  declined: boolean;
  estimate_low: number;
  estimate_high: number;
  quote: number | null;
  invoice: { number: string; amount: number; paid: number; status: "unpaid" | "paid"; issued_at: string; paid_at: string | null } | null;
  updated_at: string;
}

/** Customer-safe projection of a job (or a lead that isn't a job yet). No contact details, no costs, no margins. */
export function trackerView(shop: Pick<Shop, "name" | "city" | "phone" | "email" | "tagline" | "logo_url" | "brand_color" | "trade" | "payment_link">, job: Job | null, lead: Lead | null, invoice: Invoice | null, payments: Payment[]): TrackerView {
  const stageOf: Record<Job["status"], number> = { quoted: 1, in_progress: 2, complete: 3, paid: 4 };
  const paid = payments.reduce((s, p) => s + Number(p.amount), 0);
  const times = [lead?.created_at, job?.created_at, job?.started_at, job?.completed_at, invoice?.issued_at, invoice?.paid_at, ...payments.map((p) => p.received_at)].filter(Boolean) as string[];
  return {
    shop: { name: shop.name, city: shop.city, phone: shop.phone, email: shop.email ?? "", tagline: shop.tagline, logo_url: shop.logo_url ?? null, brand_color: shop.brand_color || "#c85a28", trade: shop.trade },
    payment_link: shop.payment_link ?? "",
    customer_name: job?.customer_name ?? lead?.customer_name ?? "",
    customer_first: firstName(job?.customer_name ?? lead?.customer_name ?? ""),
    title: job?.title ?? (lead?.estimate?.category ? `${lead.estimate.category} request` : "Your repair request"),
    note: lead?.note ?? job?.notes ?? "",
    photo: job?.photo_url ?? lead?.photo_url ?? null,
    stage: job ? stageOf[job.status] : 0,
    declined: !job && lead?.status === "declined",
    estimate_low: Number(lead?.estimate_low ?? 0),
    estimate_high: Number(lead?.estimate_high ?? 0),
    quote: job ? Number(job.quote_amount) : null,
    invoice: invoice ? { number: invoice.number, amount: Number(invoice.amount), paid, status: invoice.status, issued_at: invoice.issued_at, paid_at: invoice.paid_at } : null,
    updated_at: times.sort().at(-1) ?? new Date().toISOString(),
  };
}
