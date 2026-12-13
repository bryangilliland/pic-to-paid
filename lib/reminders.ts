import type { Invoice, Reminder, ReminderStage, Shop } from "./types";
import { DAY, uid } from "./format";
import { invoiceVars, reminderTemplate, render } from "./templates";

export const STAGES: ReminderStage[] = [3, 7, 14];

export interface ReminderContext {
  customerName: string;
  jobTitle: string;
  shop: Pick<Shop, "name" | "phone" | "email" | "templates">;
  trackingUrl: string;
}

/** Follow-up copy for each stage, rendered from the shop's own templates (or the defaults). */
export function reminderCopy(stage: ReminderStage, inv: Pick<Invoice, "number" | "amount">, ctx: ReminderContext): { subject: string; body: string } {
  return render(reminderTemplate(stage, ctx.shop), invoiceVars(inv, ctx.customerName, ctx.jobTitle, ctx.shop, ctx.trackingUrl));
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
