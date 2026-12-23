"use client";
import Link from "next/link";
import { useState } from "react";
import { useStore, useTick } from "@/lib/store";
import { dashboardNumbers } from "@/lib/metrics";
import { hours, pct, usd } from "@/lib/format";
import { MarginBar, Stat, StatusChip } from "@/components/ui";
import { QrModal, QrSvg, useShopUrl } from "@/components/QrCode";
import { DemoClock } from "@/components/DemoClock";

export default function Dashboard() {
  const { db, nowMs } = useStore();
  const tick = useTick(5000);
  const [qr, setQr] = useState(false);
  const url = useShopUrl(db?.shop.slug ?? "");
  if (!db) return null;
  const n = dashboardNumbers(db, nowMs(), tick);
  const maxBucket = Math.max(1, ...Object.values(n.buckets).map((b) => b.amount));
  const active = n.rows.filter((r) => r.job.status === "in_progress" || r.job.status === "quoted");
  const order = { in_progress: 0, quoted: 1, complete: 2, paid: 3 } as const;
  const rows = [...n.rows].sort((a, b) => order[a.job.status] - order[b.job.status]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="kicker">Live Cash View</p>
          <h1 className="text-3xl font-semibold sm:text-4xl">{db.shop.name}</h1>
          <p className="text-sm text-muted">{db.shop.trade} · {db.shop.city}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/brief" className="btn-navy self-start">Morning brief</Link>
          {n.newLeads > 0 && <Link href="/intake" className="btn-primary self-start">{n.newLeads} new lead{n.newLeads > 1 ? "s" : ""} waiting →</Link>}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Cash collected" value={usd(n.cashCollected)} sub={`${db.payments.length} payments received`} tone="moss" />
        <Stat label="Unpaid receivables" value={usd(n.receivables)} sub={`${Object.values(n.buckets).reduce((s, b) => s + b.count, 0)} open invoices`} tone="rust" />
        <Stat label="Hours worked" value={hours(n.totalHours)} sub={`across ${db.jobs.length} jobs`} />
        <Stat label="Real net margin" value={pct(n.netMargin)} sub={`${usd(n.netProfit)} profit on ${usd(n.revenue)} finished work`} tone={n.netMargin >= 0.35 ? "moss" : "amber"} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center justify-between"><h2 className="text-xl font-semibold">Receivables aging</h2><Link href="/invoices" className="text-sm font-semibold text-rust">Invoices & follow-ups →</Link></div>
          <div className="mt-4 space-y-3">
            {(Object.keys(n.buckets) as (keyof typeof n.buckets)[]).map((k) => (
              <div key={k} className="grid grid-cols-[92px_1fr_auto] items-center gap-3 text-sm">
                <span className="whitespace-nowrap font-semibold">{k} days</span>
                <div className="h-3 overflow-hidden rounded-full bg-line"><div className={`h-full rounded-full ${k === "0–30" ? "bg-navy" : k === "31–60" ? "bg-amber" : "bg-brick"}`} style={{ width: `${(n.buckets[k].amount / maxBucket) * 100}%` }} /></div>
                <span className="w-28 text-right tabular-nums">{usd(n.buckets[k].amount)} <span className="text-xs text-muted">({n.buckets[k].count})</span></span>
              </div>
            ))}
          </div>
        </div>
        <div className="card flex flex-col items-center gap-3 p-5 text-center">
          <h2 className="text-xl font-semibold">Your quote link</h2>
          <button onClick={() => setQr(true)} className="rounded-xl border border-line bg-white p-2" aria-label="Show QR code"><QrSvg value={url} className="w-32" /></button>
          <p className="break-all text-xs text-muted">{url}</p>
          <div className="flex flex-wrap justify-center gap-2"><button className="btn-navy" onClick={() => setQr(true)}>Show QR</button><Link className="btn-ghost" href={`/s/${db.shop.slug}`}>Customer view</Link></div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between p-5 pb-3"><h2 className="text-xl font-semibold">Job margins</h2><span className="text-xs text-muted">{active.length} active</span></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-cream/70 text-left text-xs uppercase tracking-wide text-muted">
              <tr><th className="px-5 py-2">Job</th><th className="px-3 py-2">Status</th><th className="px-3 py-2 text-right">Quote</th><th className="px-3 py-2 text-right">Hours</th><th className="px-3 py-2 text-right">Costs</th><th className="px-3 py-2 text-right">Profit</th><th className="w-40 px-5 py-2">Margin</th></tr>
            </thead>
            <tbody>
              {rows.map(({ job, n: j }) => (
                <tr key={job.id} className="border-t border-line">
                  <td className="px-5 py-2.5"><Link href={`/jobs/${job.id}`} className="font-semibold hover:text-rust">{job.title}</Link><p className="text-xs text-muted">{job.customer_name}</p></td>
                  <td className="px-3"><StatusChip status={job.status} /></td>
                  <td className="px-3 text-right tabular-nums">{usd(j.quote)}</td>
                  <td className="px-3 text-right tabular-nums">{j.hours.toFixed(1)}</td>
                  <td className="px-3 text-right tabular-nums">{usd(j.laborCost + j.materialsCost)}</td>
                  <td className={`px-3 text-right font-semibold tabular-nums ${j.profit >= 0 ? "text-moss" : "text-brick"}`}>{usd(j.profit)}</td>
                  <td className="px-5"><div className="flex items-center gap-2"><MarginBar margin={j.margin} /><span className="w-10 text-right text-xs font-semibold">{pct(j.margin)}</span></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <DemoClock />
      <QrModal open={qr} onClose={() => setQr(false)} slug={db.shop.slug} shopName={db.shop.name} />
    </div>
  );
}
