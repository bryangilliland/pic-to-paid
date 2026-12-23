"use client";
import { useStore } from "@/lib/store";
import { partsTotal } from "@/lib/parts";
import { usd } from "@/lib/format";
import type { Job } from "@/lib/types";
import { Empty } from "./ui";

export function PartsListCard({ job }: { job: Job }) {
  const { draftJobParts, updatePartsLine } = useStore();
  const lines = job.parts_list;
  const tot = partsTotal(lines);
  return (
    <div className="card space-y-3 p-5" data-testid="parts-list">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">Parts list</h2>
        <button className="btn-navy" onClick={() => draftJobParts(job.id)}>{lines?.length ? "Redraft from shop data" : "Draft parts list"}</button>
      </div>
      <p className="text-sm text-muted">Prices come only from this shop&apos;s rate card, past materials, and receipts. A part with no price on file stays unpriced for you to fill in.</p>
      {lines?.length ? (
        <ul className="divide-y divide-line text-sm">
          {lines.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="min-w-0">
                <b>{l.description}</b> <span className="text-muted">· qty {l.quantity}</span>
                <p className="text-xs text-muted">{l.source_note}</p>
              </span>
              {l.unit_price == null ? (
                <label className="flex items-center gap-2 text-xs font-semibold text-amber">
                  Unpriced
                  <input aria-label={`Price for ${l.description}`} type="number" min="0" step="0.01" className="input w-24 py-1" placeholder="Fill in" onBlur={(e) => { const v = Number(e.target.value); if (v >= 0 && e.target.value !== "") updatePartsLine(job.id, l.id, { unit_price: v }); }} />
                </label>
              ) : (
                <b className="tabular-nums">{usd(l.quantity * l.unit_price, true)}</b>
              )}
            </li>
          ))}
        </ul>
      ) : <Empty>No parts list yet. Draft one from the job note and the shop&apos;s own prices.</Empty>}
      {lines?.length ? <p className="text-sm">Priced total {usd(tot.priced, true)}{tot.unpriced ? ` · ${tot.unpriced} unpriced` : ""}</p> : null}
    </div>
  );
}
