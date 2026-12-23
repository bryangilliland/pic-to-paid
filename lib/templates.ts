import type { EmailTemplate, Invoice, Shop, ShopTemplates } from "./types";
import { firstName, usd } from "./format";

export const DEFAULT_TAGLINE = "Cracks, holes, rips, tears. All the broken, squeaky things.";
export const DEFAULT_BRAND = "#c85a28";
export const BRAND_SWATCHES = ["#c85a28", "#132238", "#2f6b4f", "#1f6feb", "#b8860b", "#7c3aed", "#be123c", "#0f766e"];

export const PLACEHOLDERS = ["{{customer_name}}", "{{job_title}}", "{{amount}}", "{{invoice_number}}", "{{shop_name}}", "{{shop_phone}}", "{{tracking_url}}"] as const;

export const DEFAULT_TEMPLATES: ShopTemplates = {
  d3: {
    subject: "Invoice {{invoice_number}} for {{job_title}} · {{amount}}",
    body: "Hi {{customer_name}},\n\nThanks for choosing {{shop_name}}. Invoice {{invoice_number}} for {{job_title}} ({{amount}}) is open.\n\nPay by card, Zelle or check, or reply with any questions. Your job, photos and invoice are always here:\n{{tracking_url}}\n\nThanks,\n{{shop_name}}\n{{shop_phone}}",
  },
  d7: {
    subject: "Reminder: {{amount}} still open for {{job_title}}",
    body: "Hi {{customer_name}},\n\nInvoice {{invoice_number}} for {{job_title}} ({{amount}}) is still showing open on our side.\n\nIf anything about the work isn't right, reply and we'll fix it. Otherwise you can settle up today by card, Zelle or check.\n\nJob & invoice: {{tracking_url}}\n\n{{shop_name}}\n{{shop_phone}}",
  },
  d14: {
    subject: "Invoice {{invoice_number}} is 14 days past due",
    body: "Hi {{customer_name}},\n\nInvoice {{invoice_number}} for {{job_title}} ({{amount}}) is now two weeks past the invoice date.\n\nNeed to split it into two payments? Reply and we'll set it up today. Otherwise, card, Zelle or check all work.\n\nJob & invoice: {{tracking_url}}\n\n{{shop_name}}\n{{shop_phone}}",
  },
  thanks: {
    enabled: true,
    subject: "Paid in full. Thank you, {{customer_name}}!",
    body: "Hi {{customer_name}},\n\nPayment received for {{job_title}} ({{amount}}). You're all paid up.\n\nThanks for trusting {{shop_name}} with the work. Next time something cracks, leaks, rips or squeaks, snap a photo and send it our way. A quick review or referral means a lot to a small shop.\n\nYour job record: {{tracking_url}}\n\n{{shop_name}}\n{{shop_phone}}",
  },
};

export type TemplateKey = keyof ShopTemplates;
export const TEMPLATE_LABELS: Record<TemplateKey, string> = { d3: "Day 3 reminder", d7: "Day 7 reminder", d14: "Day 14 reminder", thanks: "Paid thank-you" };

/** The shop's saved templates merged over the defaults. */
export function templatesOf(shop: Pick<Shop, "templates">): ShopTemplates {
  const t = shop.templates ?? ({} as Partial<ShopTemplates>);
  const pick = (k: "d3" | "d7" | "d14"): EmailTemplate => ({ ...DEFAULT_TEMPLATES[k], ...(t[k] ?? {}) });
  return { d3: pick("d3"), d7: pick("d7"), d14: pick("d14"), thanks: { ...DEFAULT_TEMPLATES.thanks, ...(t.thanks ?? {}) } };
}

export interface TemplateVars {
  customerName: string;
  jobTitle: string;
  amount: number;
  invoiceNumber?: string;
  shop: Pick<Shop, "name" | "phone">;
  trackingUrl: string;
}

/** Fill {{placeholders}}. Unknown placeholders are left as-is so typos are visible in the preview. */
export function render(tpl: EmailTemplate, v: TemplateVars): EmailTemplate {
  const map: Record<string, string> = {
    customer_name: firstName(v.customerName),
    job_title: v.jobTitle,
    amount: usd(v.amount, true),
    invoice_number: v.invoiceNumber ?? "",
    shop_name: v.shop.name,
    shop_phone: v.shop.phone ?? "",
    tracking_url: v.trackingUrl,
  };
  const fill = (s: string) => s.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (m, k: string) => (k in map ? map[k] : m));
  return { subject: fill(tpl.subject), body: fill(tpl.body).replace(/\n{3,}/g, "\n\n").trim() };
}

/** Public site origin for links inside emails and QR codes. */
export function appOrigin(): string {
  if (typeof window !== "undefined") return window.location.origin;
  return process.env.NEXT_PUBLIC_SITE_URL || "https://preview-st75--pic-to-paid.amplify.app";
}
export const trackPath = (token: string) => `/track/${token}`;
export const trackUrl = (token: string, origin = appOrigin()) => `${origin}${trackPath(token)}`;

/** Unguessable, URL-safe token (20 hex chars = 80 bits). */
export function newToken(): string {
  const b = new Uint8Array(10);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

/** The confirmation a customer gets right after sending a request. */
export function confirmationEmail(o: { shop: Pick<Shop, "name" | "phone">; customerName: string; contact: string; note: string; low: number; high: number; trackingUrl: string }): EmailTemplate {
  const note = o.note.trim().replace(/\s+/g, " ").slice(0, 240);
  return {
    subject: `Got it! Your request to ${o.shop.name} is in`,
    body: [
      `Hi ${firstName(o.customerName)},`,
      "",
      `${o.shop.name} received your photo and request:`,
      `"${note}"`,
      "",
      o.high > 0 ? `Ballpark: ${usd(o.low)} – ${usd(o.high)} (final price confirmed once we take a look).` : "",
      "",
      "Follow your job live (scan the QR code or tap the link). It updates as we quote, start, finish and invoice:",
      o.trackingUrl,
      "",
      `We'll reach you at ${o.contact}.`,
      "",
      o.shop.name,
      o.shop.phone ?? "",
    ].join("\n").replace(/\n{3,}/g, "\n\n").trim(),
  };
}

export function reminderTemplate(stage: 3 | 7 | 14, shop: Pick<Shop, "templates">): EmailTemplate {
  const t = templatesOf(shop);
  return stage === 3 ? t.d3 : stage === 7 ? t.d7 : t.d14;
}

export function invoiceVars(inv: Pick<Invoice, "number" | "amount">, customerName: string, jobTitle: string, shop: Pick<Shop, "name" | "phone">, trackingUrl: string): TemplateVars {
  return { customerName, jobTitle, amount: Number(inv.amount), invoiceNumber: inv.number, shop, trackingUrl };
}

export function quoteDraftEmail(o: { shop: Pick<Shop, "name" | "phone">; customerName: string; jobTitle: string; amount: number; trackingUrl: string }): EmailTemplate {
  return {
    subject: `Quote for ${o.jobTitle} · ${usd(o.amount, true)}`,
    body: [
      `Hi ${firstName(o.customerName)},`,
      "",
      `${o.shop.name} has a quote ready for ${o.jobTitle}: ${usd(o.amount, true)}.`,
      "",
      "This is the shop's price for the work we discussed. Reply if you want to go ahead, or if you have questions.",
      "",
      "Follow the job here:",
      o.trackingUrl,
      "",
      o.shop.name,
      o.shop.phone ?? "",
    ].join("\n").trim(),
  };
}

export function invoiceDraftEmail(o: { shop: Pick<Shop, "name" | "phone" | "payment_link">; customerName: string; jobTitle: string; amount: number; invoiceNumber: string; trackingUrl: string }): EmailTemplate {
  const pay = o.shop.payment_link?.trim()
    ? `Pay here: ${o.shop.payment_link.trim()}`
    : "Payment link: the shop will add a pay link, or you can pay by card, Zelle, check, or cash.";
  return {
    subject: `Invoice ${o.invoiceNumber} for ${o.jobTitle} · ${usd(o.amount, true)}`,
    body: [
      `Hi ${firstName(o.customerName)},`,
      "",
      `Invoice ${o.invoiceNumber} for ${o.jobTitle} is ${usd(o.amount, true)}.`,
      "",
      pay,
      "",
      "Your job and invoice:",
      o.trackingUrl,
      "",
      o.shop.name,
      o.shop.phone ?? "",
    ].join("\n").trim(),
  };
}

export function reviewAskEmail(o: { shop: Pick<Shop, "name" | "phone" | "review_url">; customerName: string; jobTitle: string }): EmailTemplate {
  const link = o.shop.review_url?.trim() || "(the shop will add a review link)";
  return {
    subject: `How did ${o.jobTitle} turn out?`,
    body: [
      `Hi ${firstName(o.customerName)},`,
      "",
      `Thanks again for having ${o.shop.name} out for ${o.jobTitle}.`,
      "",
      "If the work looks right, a short review helps other neighbors find a local shop:",
      link,
      "",
      "If anything still needs attention, reply to this note and we will take a look.",
      "",
      o.shop.name,
      o.shop.phone ?? "",
    ].join("\n").trim(),
  };
}

export function dayBeforeEmail(o: { shop: Pick<Shop, "name" | "phone">; customerName: string; jobTitle: string; when: string; dayLabel: string; trackingUrl: string }): EmailTemplate {
  const named = o.dayLabel !== "today" && o.dayLabel !== "tomorrow";
  const subject = named ? `Reminder: ${o.jobTitle} on ${o.dayLabel}` : `Reminder: ${o.jobTitle} is ${o.dayLabel}`;
  const line = named
    ? `This is a reminder that ${o.shop.name} is scheduled for ${o.jobTitle} on ${o.dayLabel} (${o.when}).`
    : `This is a reminder that ${o.shop.name} is scheduled for ${o.jobTitle} ${o.dayLabel} (${o.when}).`;
  return {
    subject,
    body: [
      `Hi ${firstName(o.customerName)},`,
      "",
      line,
      "",
      "If you need a different time, reply to this note or call the shop.",
      "",
      "Job tracker:",
      o.trackingUrl,
      "",
      o.shop.name,
      o.shop.phone ?? "",
    ].join("\n").trim(),
  };
}
