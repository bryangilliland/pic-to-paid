import type { DB, Invoice, Job, Material, Message, Payment, Reminder, Shop, TimeEntry, Lead } from "./types";
import { DAY, uid } from "./format";
import { rateCardEstimate } from "./estimator";
import { scheduleReminders } from "./reminders";
import { DEFAULT_BRAND, DEFAULT_TAGLINE, confirmationEmail, invoiceVars, newToken, render, templatesOf, trackUrl } from "./templates";

export const DEMO_SLUG = "fort-worth-craft";

export function demoShop(): Shop {
  return {
    id: "shop-demo-0001",
    slug: DEMO_SLUG,
    name: "Stockyards Trade & Repair",
    trade: "Plumbing, electrical, carpentry & home repairs",
    city: "Fort Worth, TX",
    phone: "(817) 555-0142",
    email: "office@stockyards-trade.example",
    tagline: DEFAULT_TAGLINE,
    hourly_rate: 95,
    labor_cost_rate: 38,
    material_markup: 1.25,
    min_job: 150,
    logo_url: null,
    brand_color: DEFAULT_BRAND,
    templates: null,
    created_at: new Date(Date.now() - 120 * DAY).toISOString(),
  };
}

/** A realistic month in the life of a Fort Worth trade shop. Dates are relative to now. */
export function seedDemo(now = Date.now()): DB {
  const shop = demoShop();
  const ago = (d: number, h = 0) => new Date(now - d * DAY - h * 3_600_000).toISOString();
  const leads: Lead[] = [];
  const jobs: Job[] = [];
  const time_entries: TimeEntry[] = [];
  const materials: Material[] = [];
  const invoices: Invoice[] = [];
  const payments: Payment[] = [];
  const reminders: Reminder[] = [];
  const messages: Message[] = [];

  const mkLead = (name: string, contact: string, note: string, photo: string, d: number) => {
    const est = rateCardEstimate(shop, note, true);
    const id = uid(), tracking_token = newToken();
    leads.push({ id, shop_id: shop.id, customer_name: name, customer_contact: contact, note, photo_url: photo, estimate_low: est.low, estimate_high: est.high, estimate: est, status: "new", tracking_token, created_at: ago(d, 3) });
    const em = confirmationEmail({ shop, customerName: name, contact, note, low: est.low, high: est.high, trackingUrl: trackUrl(tracking_token) });
    messages.push({ id: uid(), shop_id: shop.id, lead_id: id, job_id: null, invoice_id: null, kind: "confirmation", to_name: name, to_contact: contact, ...em, tracking_token, status: "sent", channel: "email-preview", sent_at: ago(d, 3) });
  };
  mkLead("Maria Delgado", "maria.d@example.com", "Driveway gate is sagging and drags on the concrete. One hinge looks broken and it's rusty.", "/samples/gate.jpg", 0);
  mkLead("Travis Coleman", "travis.c@example.com", "Storm knocked three fence pickets loose and a rail is cracked on our cedar fence.", "/samples/fence.jpg", 1);

  let invSeq = 1041;
  const mkJob = (o: { title: string; customer: string; contact: string; quote: number; status: Job["status"]; startedDaysAgo?: number; completedDaysAgo?: number; hours: number[]; mats: [string, number, number][]; photo?: string; payDaysAfter?: number; partial?: number }) => {
    const id = uid();
    const job: Job = {
      id, shop_id: shop.id, lead_id: null, title: o.title, customer_name: o.customer, customer_contact: o.contact, photo_url: o.photo ?? null, notes: "",
      quote_amount: o.quote, status: o.status, timer_started_at: null, tracking_token: newToken(),
      started_at: o.startedDaysAgo !== undefined ? ago(o.startedDaysAgo) : null,
      completed_at: o.completedDaysAgo !== undefined ? ago(o.completedDaysAgo) : null,
      created_at: ago((o.startedDaysAgo ?? 0) + 2),
    };
    jobs.push(job);
    o.hours.forEach((h, i) => time_entries.push({ id: uid(), job_id: id, hours: h, note: i === 0 ? "Diagnose & prep" : "Repair & finish", source: "manual", created_at: ago(Math.max(0, (o.startedDaysAgo ?? 0) - i)) }));
    o.mats.forEach(([d, q, c]) => materials.push({ id: uid(), job_id: id, description: d, quantity: q, unit_cost: c, vendor: "", receipt_url: null, created_at: ago(o.startedDaysAgo ?? 0) }));
    if (o.completedDaysAgo !== undefined) {
      const inv: Invoice = { id: uid(), job_id: id, number: `INV-${invSeq++}`, amount: o.quote, issued_at: ago(o.completedDaysAgo), due_at: ago(o.completedDaysAgo), status: "unpaid", paid_at: null };
      const rs = scheduleReminders(inv, { customerName: o.customer, jobTitle: o.title, shop, trackingUrl: trackUrl(job.tracking_token) });
      if (o.status === "paid") {
        const paidAt = new Date(Date.parse(inv.issued_at) + (o.payDaysAfter ?? 2) * DAY).toISOString();
        inv.status = "paid"; inv.paid_at = paidAt;
        payments.push({ id: uid(), invoice_id: inv.id, amount: o.quote, method: "Zelle", received_at: paidAt });
        rs.forEach((r) => { if (Date.parse(r.scheduled_for) <= Date.parse(paidAt)) { r.status = "sent"; r.sent_at = r.scheduled_for; } else r.status = "canceled"; });
        const ty = render(templatesOf(shop).thanks, invoiceVars(inv, o.customer, o.title, shop, trackUrl(job.tracking_token)));
        messages.push({ id: uid(), shop_id: shop.id, lead_id: null, job_id: id, invoice_id: inv.id, kind: "thank_you", to_name: o.customer, to_contact: o.contact, ...ty, tracking_token: job.tracking_token, status: "sent", channel: "email-preview", sent_at: paidAt });
      } else {
        if (o.partial) payments.push({ id: uid(), invoice_id: inv.id, amount: o.partial, method: "Check", received_at: ago(o.completedDaysAgo - 5) });
        rs.forEach((r) => { if (Date.parse(r.scheduled_for) <= now) { r.status = "sent"; r.sent_at = r.scheduled_for; } });
      }
      invoices.push(inv);
      reminders.push(...rs);
    }
    return job;
  };

  mkJob({ title: "Trailer hitch crack repair", customer: "Dub Patterson", contact: "dub.p@example.com", quote: 480, status: "quoted", hours: [], mats: [], photo: "/samples/trailer.jpg" });
  mkJob({ title: "Back porch handrail rebuild", customer: "Linda Okafor", contact: "linda.okafor@example.com", quote: 1250, status: "in_progress", startedDaysAgo: 3, hours: [4, 2.5], mats: [["Pressure-treated 2x4 & balusters", 1, 142.5], ["Exterior stain", 1, 58], ["Structural screws & brackets", 12, 3]] });
  mkJob({ title: "Kitchen faucet & shutoff valves", customer: "Ray Whitfield", contact: "ray@whitfieldauto.example", quote: 640, status: "complete", startedDaysAgo: 11, completedDaysAgo: 9, hours: [3, 2], mats: [["Pull-down faucet", 1, 189], ["1/4-turn shutoff valves", 2, 14.98]] });
  mkJob({ title: "Drywall holes patched & painted", customer: "Gloria Benavides", contact: "gloria.b@example.com", quote: 1850, status: "complete", startedDaysAgo: 44, completedDaysAgo: 41, hours: [6, 5.5], mats: [["Drywall, mud & tape", 1, 165], ["Paint & primer", 2, 96]], partial: 600 });
  mkJob({ title: "Ceiling fan + GFCI outlets", customer: "Kevin Tran", contact: "kevin.tran@example.com", quote: 380, status: "complete", startedDaysAgo: 68, completedDaysAgo: 67, hours: [2.5], mats: [["GFCI outlets & wire nuts", 1, 92]] });
  mkJob({ title: "Cedar fence section rebuild", customer: "Hector Ruiz", contact: "hector.ruiz@example.com", quote: 2400, status: "paid", startedDaysAgo: 30, completedDaysAgo: 26, hours: [7, 6, 4], mats: [["Cedar pickets & rails", 3, 210], ["Posts, concrete & stain", 1, 180]], payDaysAfter: 4 });
  mkJob({ title: "AC condensate line & drain pan", customer: "Northside Supply Co.", contact: "ap@northside.example", quote: 960, status: "paid", startedDaysAgo: 19, completedDaysAgo: 18, hours: [5], mats: [["PVC, pan & float switch", 1, 135]], payDaysAfter: 8 });
  mkJob({ title: "Squeaky door + screen door re-screen", customer: "Beth Sorensen", contact: "beth.s@example.com", quote: 275, status: "paid", startedDaysAgo: 8, completedDaysAgo: 8, hours: [1.5], mats: [["Screen roll, spline & hinges", 1, 64]], payDaysAfter: 1 });

  return { version: 2, shop, leads, jobs, time_entries, materials, invoices, payments, reminders, messages, clock_offset_days: 0 };
}
