"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { QrSvg, useShopUrl } from "@/components/QrCode";
import type { Shop } from "@/lib/types";
import { ShopBranding } from "@/components/ShopBranding";
import { TemplateEditor } from "@/components/TemplateEditor";

export default function ShopPage() {
  const { db, updateShop, mode, resetDemo, toast } = useStore();
  const [f, setF] = useState<Shop | null>(db?.shop ?? null);
  useEffect(() => { if (db) setF(db.shop); }, [db]);
  const url = useShopUrl(db?.shop.slug ?? "");
  if (!db || !f) return null;
  const set = <K extends keyof Shop>(k: K, v: Shop[K]) => setF({ ...f, [k]: v });
  const num = (k: "hourly_rate" | "labor_cost_rate" | "material_markup" | "min_job", label: string, step = "1") => (
    <div><label className="label" htmlFor={k}>{label}</label><input id={k} type="number" min="0" step={step} className="input" value={f[k]} onChange={(e) => set(k, Number(e.target.value))} /></div>
  );
  return (
    <div className="space-y-5">
      <div><p className="kicker">Trade-agnostic setup</p><h1 className="text-3xl font-semibold sm:text-4xl">Shop & QR</h1><p className="text-sm text-muted">Your trade, rates, branding and follow-up wording, all in one place.</p></div>
      <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
        <form className="card grid gap-3 p-5 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); const { name, trade, city, phone, email, hourly_rate, labor_cost_rate, material_markup, min_job, payment_link, review_url } = f; updateShop({ name, trade, city, phone, email, hourly_rate, labor_cost_rate, material_markup, min_job, payment_link, review_url }); toast("Shop settings saved"); }}>
          <div className="sm:col-span-2"><label className="label" htmlFor="name">Shop name</label><input id="name" className="input" value={f.name} onChange={(e) => set("name", e.target.value)} /></div>
          <div className="sm:col-span-2"><label className="label" htmlFor="trade">Trade</label><input id="trade" className="input" value={f.trade} onChange={(e) => set("trade", e.target.value)} placeholder="Plumbing, electrical, HVAC, carpentry…" /></div>
          <div><label className="label" htmlFor="city">City</label><input id="city" className="input" value={f.city} onChange={(e) => set("city", e.target.value)} /></div>
          <div><label className="label" htmlFor="phone">Phone</label><input id="phone" className="input" value={f.phone} onChange={(e) => set("phone", e.target.value)} /></div>
          <div className="sm:col-span-2"><label className="label" htmlFor="email">Reply-to email</label><input id="email" className="input" value={f.email} onChange={(e) => set("email", e.target.value)} /></div>
          {num("hourly_rate", "Billed rate ($/hr)")}
          {num("labor_cost_rate", "Labor cost ($/hr)")}
          {num("material_markup", "Material markup (×)", "0.05")}
          {num("min_job", "Minimum job ($)")}
          <div className="sm:col-span-2"><label className="label" htmlFor="payment_link">Payment link</label><input id="payment_link" className="input" value={f.payment_link ?? ""} onChange={(e) => set("payment_link", e.target.value)} placeholder="https://pay.example/your-shop" /></div>
          <div className="sm:col-span-2"><label className="label" htmlFor="review_url">Review link</label><input id="review_url" className="input" value={f.review_url ?? ""} onChange={(e) => set("review_url", e.target.value)} placeholder="https://reviews.example/your-shop" /></div>
          <div className="flex flex-wrap gap-2 sm:col-span-2"><button className="btn-primary">Save settings</button>{mode === "demo" && <button type="button" className="btn-ghost" onClick={resetDemo}>Reset demo data</button>}</div>
        </form>
        <div className="card flex flex-col items-center gap-3 p-5 text-center">
          <h2 className="text-xl font-semibold">Print-ready QR</h2>
          <div className="rounded-2xl border border-line bg-white p-4"><QrSvg value={url} className="w-56" /></div>
          <p className="font-display text-lg font-semibold">{f.name}</p>
          <p className="text-sm text-muted">{db.shop.tagline}</p>
          <code className="w-full break-all rounded-lg bg-cream px-3 py-2 text-xs">{url}</code>
          <div className="flex flex-wrap justify-center gap-2"><Link className="btn-navy" href={`/s/${db.shop.slug}`}>Open customer page</Link><button className="btn-ghost" onClick={() => window.print()}>Print</button></div>
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-[0.8fr_1.2fr]">
        <ShopBranding key={`b-${db.shop.id}`} />
        <TemplateEditor key={`t-${db.shop.id}`} />
      </div>
    </div>
  );
}
