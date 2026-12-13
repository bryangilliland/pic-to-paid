import type { Invoice, Reminder, ReminderStage, Shop } from "./types";
import { DAY, firstName, uid, usd } from "./format";

export const STAGES: ReminderStage[] = [3, 7, 14];

export interface ReminderContext {
  customerName: string;
  jobTitle: string;
  shop: Pick<Shop, "name" | "phone" | "email">;
}

/** Polite, human follow-up copy for each stage. Same wording the scheduled Lambda sends. */
export function reminderCopy(stage: ReminderStage, inv: Pick<Invoice, "number" | "amount">, ctx: ReminderContext): { subject: string; body: string } {
  const hi = `Hi ${firstName(ctx.customerName)},`;
  const amt = usd(inv.amount, true);
  const sign = `Thanks again,\n${ctx.shop.name}\n${ctx.shop.phone} · ${ctx.shop.email}`;
  if (stage === 3) {
    return {
      subject: `Friendly reminder: invoice ${inv.number} for ${ctx.jobTitle}`,
      body: `${hi}\n\nThanks again for choosing ${ctx.shop.name}. This is a friendly note that invoice ${inv.number} for ${ctx.jobTitle} (${amt}) is still open.\n\nIf you've already sent payment, thank you — please disregard this note. We take card, Zelle, or check, and you can simply reply to this email with any questions.\n\n${sign}`,
    };
  }
  if (stage === 7) {
    return {
      subject: `Checking in on invoice ${inv.number}`,
      body: `${hi}\n\nWe wanted to check in on invoice ${inv.number} for ${ctx.jobTitle}. The balance of ${amt} is still showing as open on our side.\n\nIf anything about the work or the invoice doesn't look right, just reply and we'll make it right. Otherwise, whenever you get a minute, we'd appreciate getting this one squared away.\n\n${sign}`,
    };
  }
  return {
    subject: `Invoice ${inv.number} — a quick follow-up`,
    body: `${hi}\n\nInvoice ${inv.number} for ${ctx.jobTitle} (${amt}) is now two weeks past the invoice date. We know things get busy.\n\nIf it would help, we're happy to split the balance into two payments — just reply and let us know what works for you. We appreciate your business and want to keep things easy.\n\n${sign}`,
  };
}

/** Create the 3 / 7 / 14-day reminders for a newly issued invoice. */
export function scheduleReminders(inv: Invoice, ctx: ReminderContext): Reminder[] {
  const issued = Date.parse(inv.issued_at);
  return STAGES.map((stage) => {
    const { subject, body } = reminderCopy(stage, inv, ctx);
    return {
      id: uid(),
      invoice_id: inv.id,
      stage,
      scheduled_for: new Date(issued + stage * DAY).toISOString(),
      status: "scheduled",
      sent_at: null,
      subject,
      body,
      channel: "email-preview",
    };
  });
}

/**
 * The scheduler's decision for one reminder at time `nowMs`.
 * Mirrors infra/reminder-scheduler/index.mjs (the EventBridge-scheduled Lambda).
 */
export function reminderDecision(r: Reminder, invoice: Invoice | undefined, nowMs: number): "send" | "cancel" | "wait" | "done" {
  if (r.status !== "scheduled") return "done";
  if (!invoice || invoice.status === "paid") return "cancel";
  return Date.parse(r.scheduled_for) <= nowMs ? "send" : "wait";
}
