"use client";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { morningBrief, moneyInLabel } from "@/lib/brief";
import { formatWhen } from "@/lib/schedule";
import { longDate } from "@/lib/format";
import { Empty, Stat, StatusChip } from "@/components/ui";
import { INTAKE_LABELS } from "@/lib/intake";

export default function BriefPage() {
  const { db, nowMs } = useStore();
  if (!db) return null;
  const now = nowMs();
  const b = morningBrief(db, now);
  return (
    <div className="space-y-5" data-testid="morning-brief">
      <div>
        <p className="kicker">Today in the shop</p>
        <h1 className="text-3xl font-semibold sm:text-4xl">Morning brief</h1>
        <p className="text-sm text-muted">{longDate(now)}. Today&apos;s jobs, money in, and new leads. Open this page when you want the day&apos;s picture.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Today's jobs" value={String(b.todayJobs.length)} sub="scheduled today or still in progress" />
        <Stat label="Money in" value={moneyInLabel(b.moneyIn)} sub={`${b.moneyInCount} payment${b.moneyInCount === 1 ? "" : "s"} recorded today`} tone="moss" />
        <Stat label="New leads" value={String(b.newLeads.length)} sub="spam is left out" tone="rust" />
      </div>
      {b.pendingApprovals > 0 && (
        <Link href="/approvals" className="card block p-4">
          <p className="font-semibold">{b.pendingApprovals} draft{b.pendingApprovals === 1 ? "" : "s"} waiting for your approval</p>
          <p className="text-sm text-muted">Quotes, invoices, review asks, and day-before reminders stay here until you approve them.</p>
        </Link>
      )}
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Today&apos;s jobs</h2>
        {b.todayJobs.length ? b.todayJobs.map((j) => (
          <Link key={j.id} href={`/jobs/${j.id}`} className="card flex flex-wrap items-center justify-between gap-2 p-4">
            <div>
              <p className="font-semibold">{j.title}</p>
              <p className="text-xs text-muted">{j.customer_name}{j.scheduled_at ? ` · ${formatWhen(j.scheduled_at)}` : ""}</p>
            </div>
            <StatusChip status={j.status} />
          </Link>
        )) : <Empty>No jobs on today&apos;s list.</Empty>}
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">New leads</h2>
        {b.newLeads.length ? b.newLeads.map((l) => (
          <Link key={l.id} href={l.intake_tag === "spam" ? "/intake" : `/leads/${l.id}`} className="card block p-4">
            <p className="font-semibold">{l.customer_name}</p>
            <p className="text-xs text-muted">{INTAKE_LABELS[l.intake_tag]} · {l.note}</p>
          </Link>
        )) : <Empty>No new leads.</Empty>}
      </section>
    </div>
  );
}
