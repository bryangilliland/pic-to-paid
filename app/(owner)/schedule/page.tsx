"use client";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { doubleBookedIds, formatWhen } from "@/lib/schedule";
import { Empty, StatusChip } from "@/components/ui";

export default function SchedulePage() {
  const { db } = useStore();
  if (!db) return null;
  const booked = doubleBookedIds(db.jobs);
  const scheduled = db.jobs.filter((j) => j.scheduled_at).sort((a, b) => (a.scheduled_at ?? "").localeCompare(b.scheduled_at ?? ""));
  const unscheduled = db.jobs.filter((j) => !j.scheduled_at && (j.status === "quoted" || j.status === "in_progress"));
  const pendingReminders = db.drafts.filter((d) => d.kind === "day_before" && d.status === "pending");

  return (
    <div className="space-y-5">
      <div>
        <p className="kicker">Shop calendar</p>
        <h1 className="text-3xl font-semibold sm:text-4xl">Schedule</h1>
        <p className="text-sm text-muted">Jobs with a date and time. Overlaps are flagged. Day-before reminders stay drafts until you approve them.</p>
      </div>

      {booked.size > 0 && (
        <div className="card border-brick/40 bg-brick/5 p-4" data-testid="double-booking-flag">
          <p className="font-semibold text-brick">Double booking</p>
          <p className="text-sm">Two or more visits overlap. Open a job to change the time.</p>
        </div>
      )}

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Upcoming visits</h2>
        {scheduled.length ? scheduled.map((j) => (
          <Link key={j.id} href={`/jobs/${j.id}`} className={`card flex flex-wrap items-center justify-between gap-3 p-4 ${booked.has(j.id) ? "border-brick/50" : ""}`}>
            <div>
              <p className="font-semibold">{j.title}</p>
              <p className="text-xs text-muted">{j.customer_name} · {j.scheduled_at ? formatWhen(j.scheduled_at) : ""} · {j.duration_minutes} min</p>
            </div>
            <div className="flex items-center gap-2">
              {booked.has(j.id) && <span className="chip bg-brick/10 text-brick">Double booked</span>}
              <StatusChip status={j.status} />
            </div>
          </Link>
        )) : <Empty>No visits on the calendar yet. Open a job and set a date and time.</Empty>}
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Not scheduled</h2>
        {unscheduled.length ? unscheduled.map((j) => (
          <Link key={j.id} href={`/jobs/${j.id}`} className="card block p-4">
            <p className="font-semibold">{j.title}</p>
            <p className="text-xs text-muted">{j.customer_name}</p>
          </Link>
        )) : <Empty>Every open job has a time.</Empty>}
      </section>

      <section className="card space-y-2 p-5">
        <h2 className="text-xl font-semibold">Day-before reminder drafts</h2>
        <p className="text-sm text-muted">{pendingReminders.length} waiting for approval. Nothing goes out until you approve it.</p>
        <Link href="/approvals" className="text-sm font-semibold text-rust underline">Open approvals</Link>
      </section>
    </div>
  );
}
