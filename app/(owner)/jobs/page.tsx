"use client";
import Link from "next/link";
import { useStore, useTick } from "@/lib/store";
import { jobNumbers } from "@/lib/metrics";
import { pct, shortDate, usd } from "@/lib/format";
import { Empty } from "@/components/ui";
import { Photo } from "@/components/Photo";
import type { JobStatus } from "@/lib/types";

const COLS: { key: "new" | JobStatus; title: string; hint: string }[] = [
  { key: "new", title: "Leads", hint: "Photo + rate card ballpark" },
  { key: "quoted", title: "Quoted", hint: "Accepted, ready to start" },
  { key: "in_progress", title: "In Progress", hint: "Timer & materials" },
  { key: "complete", title: "Complete", hint: "Invoiced, awaiting pay" },
  { key: "paid", title: "Paid", hint: "Done & collected" },
];

export default function Jobs() {
  const { db } = useStore();
  const now = useTick(1000);
  if (!db) return null;
  return (
    <div className="space-y-5">
      <div>
        <p className="kicker">Start-to-finish job board</p>
        <h1 className="text-3xl font-semibold sm:text-4xl">Job Board</h1>
        <p className="text-sm text-muted">Leads → Quoted → In Progress → Complete → Paid. Tap any card.</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-5">
        {COLS.map((c) => {
          const leads = c.key === "new" ? db.leads.filter((l) => l.status === "new" && l.intake_tag !== "spam").sort((a, b) => b.created_at.localeCompare(a.created_at)) : [];
          const jobs = c.key === "new" ? [] : db.jobs.filter((j) => j.status === c.key).sort((a, b) => b.created_at.localeCompare(a.created_at));
          const count = leads.length + jobs.length;
          return (
            <section key={c.key} className="min-w-0 rounded-2xl border border-line bg-cream/60 p-3">
              <header className="mb-3 px-1">
                <h2 className="text-base font-semibold">{c.title} <span className="text-muted">· {count}</span></h2>
                <p className="text-[11px] text-muted">{c.hint}</p>
              </header>
              <div className="space-y-2.5">
                {leads.map((l) => (
                  <Link key={l.id} href={`/leads/${l.id}`} className="card block overflow-hidden transition hover:border-rust/50">
                    <Photo src={l.photo_url} alt={l.note} className="h-28 w-full" />
                    <div className="space-y-1 p-3">
                      <span className="chip bg-rust/10 text-rust">{l.estimate?.source === "bedrock" ? "Photo review" : "Rate card"} estimate</span>
                      <p className="line-clamp-2 text-sm font-semibold">{l.estimate?.category ?? "New request"}</p>
                      <p className="text-xs text-muted">{l.customer_name} · {shortDate(l.created_at)}</p>
                      <p className="font-display text-lg font-semibold">{usd(l.estimate_low)}–{usd(l.estimate_high)}</p>
                    </div>
                  </Link>
                ))}
                {jobs.map((j) => {
                  const n = jobNumbers(db, j, now);
                  return (
                    <Link key={j.id} href={`/jobs/${j.id}`} className="card block p-3 transition hover:border-rust/50">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold">{j.title}</p>
                        {j.timer_started_at && <span className="chip shrink-0 bg-rust text-white">● Live</span>}
                      </div>
                      <p className="text-xs text-muted">{j.customer_name}</p>
                      <div className="mt-2 flex items-end justify-between">
                        <span className="font-display text-lg font-semibold">{usd(n.quote)}</span>
                        {c.key !== "quoted" && <span className={`text-xs font-semibold ${n.margin >= 0.35 ? "text-moss" : n.margin >= 0.15 ? "text-amber" : "text-brick"}`}>{pct(n.margin)} margin</span>}
                      </div>
                    </Link>
                  );
                })}
                {!count && <Empty>{c.key === "new" ? "Share your QR link to get photo leads." : "Nothing here yet."}</Empty>}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
