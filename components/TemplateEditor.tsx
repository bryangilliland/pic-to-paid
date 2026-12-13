"use client";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { DEFAULT_TEMPLATES, PLACEHOLDERS, TEMPLATE_LABELS, render, templatesOf, trackUrl, type TemplateKey } from "@/lib/templates";
import type { ShopTemplates } from "@/lib/types";
import { EmailCard } from "./EmailCard";

const KEYS: TemplateKey[] = ["d3", "d7", "d14", "thanks"];

export function TemplateEditor() {
  const { db, updateShop, toast } = useStore();
  const [tpl, setTpl] = useState<ShopTemplates>(() => templatesOf(db?.shop ?? { templates: null }));
  const [k, setK] = useState<TemplateKey>("d3");
  if (!db) return null;
  const cur = tpl[k];
  const set = (patch: Partial<ShopTemplates[TemplateKey]>) => setTpl({ ...tpl, [k]: { ...tpl[k], ...patch } });
  const sample = render(cur, { customerName: "Maria Delgado", jobTitle: "Gate hinge repair", amount: 485, invoiceNumber: "INV-1052", shop: db.shop, trackingUrl: trackUrl("3f9c1a7e5b2d4c6e8a10") });
  return (
    <div className="card space-y-4 p-5" data-testid="templates">
      <div><h2 className="text-xl font-semibold">Follow-up templates</h2><p className="text-sm text-muted">Your words for unpaid-invoice reminders and the paid thank-you. New and scheduled emails use them automatically.</p></div>
      <div className="flex flex-wrap gap-1.5" role="tablist">
        {KEYS.map((x) => <button key={x} type="button" role="tab" aria-selected={k === x} onClick={() => setK(x)} className={`chip px-3 py-1.5 ${k === x ? "bg-navy text-cream" : "border border-line bg-paper text-navy"}`}>{TEMPLATE_LABELS[x]}</button>)}
      </div>
      {k === "thanks" && (
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" className="h-4 w-4 accent-[var(--color-rust)]" checked={tpl.thanks.enabled} onChange={(e) => setTpl({ ...tpl, thanks: { ...tpl.thanks, enabled: e.target.checked } })} aria-label="Send thank-you when paid" />
          Send a thank-you automatically when a job is paid
        </label>
      )}
      <div><label className="label" htmlFor="tpl-subject">Subject</label><input id="tpl-subject" className="input" value={cur.subject} onChange={(e) => set({ subject: e.target.value })} /></div>
      <div><label className="label" htmlFor="tpl-body">Body</label><textarea id="tpl-body" rows={9} className="input font-mono text-xs leading-relaxed" value={cur.body} onChange={(e) => set({ body: e.target.value })} /></div>
      <div className="flex flex-wrap gap-1">{PLACEHOLDERS.map((p) => <button key={p} type="button" className="chip border border-line bg-cream font-mono text-[11px]" onClick={() => set({ body: `${cur.body}${cur.body.endsWith(" ") || cur.body.endsWith("\n") ? "" : " "}${p}` })}>{p}</button>)}</div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" onClick={() => { updateShop({ templates: tpl }); toast("Templates saved"); }}>Save templates</button>
        <button type="button" className="btn-ghost" onClick={() => { setTpl({ ...tpl, [k]: DEFAULT_TEMPLATES[k] }); toast(`${TEMPLATE_LABELS[k]} reset to default · save to apply`); }}>Reset this one</button>
        <button type="button" className="btn-ghost" onClick={() => { setTpl(DEFAULT_TEMPLATES); toast("All templates reset · save to apply"); }}>Reset defaults</button>
      </div>
      <div><p className="label">Live preview</p><EmailCard from={`${db.shop.name} <${db.shop.email}>`} to="Maria Delgado <maria.d@example.com>" subject={sample.subject} body={sample.body} brand={{ name: db.shop.name, color: db.shop.brand_color, logo: db.shop.logo_url }} /></div>
    </div>
  );
}
