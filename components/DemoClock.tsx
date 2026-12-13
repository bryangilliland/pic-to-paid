"use client";
import { useStore } from "@/lib/store";
import { longDate } from "@/lib/format";

export function DemoClock() {
  const { mode, demoDb, advanceClock, resetClock, nowMs } = useStore();
  if (mode !== "demo" || !demoDb) return null;
  return (
    <div className="card flex flex-col gap-3 border-rust/30 bg-rust/5 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="kicker">Demo Clock</p>
        <p className="text-sm">Simulated date: <b>{longDate(nowMs())}</b>{demoDb.clock_offset_days ? <span className="text-muted"> (+{demoDb.clock_offset_days} days)</span> : null}</p>
        <p className="text-xs text-muted">Fast-forward to watch the reminder scheduler send the 3 / 7 / 14-day follow-ups.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {[3, 7, 14].map((d) => <button key={d} className="btn-primary" onClick={() => advanceClock(d)}>+{d}d</button>)}
        <button className="btn-ghost" onClick={resetClock} disabled={!demoDb.clock_offset_days}>Reset</button>
      </div>
    </div>
  );
}
