"use client";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { doubleBookedIds, fromLocalInput, toLocalInput } from "@/lib/schedule";
import type { Job } from "@/lib/types";

export function ScheduleCard({ job }: { job: Job }) {
  const { db, scheduleJob } = useStore();
  const [when, setWhen] = useState(toLocalInput(job.scheduled_at));
  const [mins, setMins] = useState(String(job.duration_minutes || 120));
  if (!db) return null;
  const booked = doubleBookedIds(db.jobs).has(job.id);
  return (
    <div className="card space-y-3 p-5">
      <h2 className="text-xl font-semibold">Schedule</h2>
      {booked && <p className="text-sm font-semibold text-brick" data-testid="job-double-booked">This visit overlaps another job.</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <div><label className="label" htmlFor="sched">Date and time</label><input id="sched" type="datetime-local" className="input" value={when} onChange={(e) => setWhen(e.target.value)} /></div>
        <div><label className="label" htmlFor="dur">Minutes</label><input id="dur" type="number" min="15" step="15" className="input" value={mins} onChange={(e) => setMins(e.target.value)} /></div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn-navy" onClick={() => scheduleJob(job.id, fromLocalInput(when), Number(mins) || 120)}>Save visit</button>
        {job.scheduled_at && <button className="btn-ghost" onClick={() => { setWhen(""); scheduleJob(job.id, null); }}>Clear</button>}
      </div>
      <p className="text-xs text-muted">Saving a time drafts a day-before reminder. It waits for your approval.</p>
    </div>
  );
}
