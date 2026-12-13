import type { Reminder } from "@/lib/types";
import { longDate } from "@/lib/format";

export function EmailPreview({ r, to, from }: { r: Reminder; to: string; from: string }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-white text-sm">
      <div className="space-y-0.5 border-b border-line bg-cream/60 px-4 py-2 text-xs text-muted">
        <p><b className="text-navy">From:</b> {from}</p>
        <p className="break-all"><b className="text-navy">To:</b> {to}</p>
        <p><b className="text-navy">{r.status === "sent" ? "Sent" : "Scheduled"}:</b> {longDate(r.sent_at ?? r.scheduled_for)} · day {r.stage}</p>
        <p><b className="text-navy">Subject:</b> {r.subject}</p>
      </div>
      <pre className="whitespace-pre-wrap break-words px-4 py-3 font-sans text-[13px] leading-relaxed text-navy">{r.body}</pre>
      <p className="border-t border-line px-4 py-1.5 text-[11px] text-muted">Email preview · logged in-app (delivery provider not connected)</p>
    </div>
  );
}
