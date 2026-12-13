"use client";
import { useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { downscale, uploadOwnerImage } from "@/lib/image";
import { BRAND_SWATCHES, DEFAULT_BRAND, DEFAULT_TAGLINE } from "@/lib/templates";
import { ShopLogo } from "./ShopLogo";

export function ShopBranding() {
  const { db, updateShop, mode, toast } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [color, setColor] = useState(db?.shop.brand_color || DEFAULT_BRAND);
  const [tagline, setTagline] = useState(db?.shop.tagline || DEFAULT_TAGLINE);
  const [busy, setBusy] = useState(false);
  if (!db) return null;
  const valid = /^#[0-9a-fA-F]{6}$/.test(color);

  async function onLogo(f: File | undefined) {
    if (!f || !f.type.startsWith("image/")) return;
    setBusy(true);
    try {
      const png = await downscale(f, 256, "image/png");
      const url = mode === "cloud" ? await uploadOwnerImage(png, "logo") : png;
      updateShop({ logo_url: url });
      toast("Logo updated");
    } catch (e) { toast((e as Error).message, "warn"); } finally { setBusy(false); }
  }

  return (
    <div className="card space-y-4 p-5" data-testid="branding">
      <div><h2 className="text-xl font-semibold">Shop branding</h2><p className="text-sm text-muted">Shows on your customer page, the job tracker and every email preview.</p></div>
      <div className="flex items-center gap-4">
        <ShopLogo src={db.shop.logo_url} name={db.shop.name} color={valid ? color : DEFAULT_BRAND} className="h-16 w-16 rounded-2xl border border-line bg-white" />
        <div className="flex flex-wrap gap-2">
          <input ref={fileRef} type="file" accept="image/*" className="hidden" aria-label="Logo file" onChange={(e) => { onLogo(e.target.files?.[0]); e.target.value = ""; }} />
          <button type="button" className="btn-navy" onClick={() => fileRef.current?.click()} disabled={busy}>{busy ? "Uploading…" : "Upload logo"}</button>
          {db.shop.logo_url && <button type="button" className="btn-ghost" onClick={() => { updateShop({ logo_url: null }); toast("Logo cleared · using monogram"); }}>Use monogram</button>}
        </div>
      </div>
      <div>
        <p className="label">Brand accent color</p>
        <div className="flex flex-wrap items-center gap-2">
          {BRAND_SWATCHES.map((c) => (
            <button key={c} type="button" aria-label={`Use ${c}`} onClick={() => setColor(c)} className={`h-8 w-8 rounded-full border-2 ${color.toLowerCase() === c ? "border-navy ring-2 ring-navy/30" : "border-white"}`} style={{ background: c }} />
          ))}
          <input type="color" aria-label="Pick a color" value={valid ? color : DEFAULT_BRAND} onChange={(e) => setColor(e.target.value)} className="h-8 w-10 cursor-pointer rounded border border-line bg-white" />
          <input aria-label="Hex color" className="input w-28 font-mono" value={color} onChange={(e) => setColor(e.target.value.trim())} />
        </div>
      </div>
      <div><label className="label" htmlFor="tagline">Shop tagline</label><input id="tagline" className="input" value={tagline} onChange={(e) => setTagline(e.target.value)} /></div>
      <div className="overflow-hidden rounded-xl border border-line">
        <div className="flex items-center gap-2 px-3 py-2 text-white" style={{ background: `linear-gradient(135deg, ${valid ? color : DEFAULT_BRAND}, #132238 140%)` }}>
          <ShopLogo src={db.shop.logo_url} name={db.shop.name} color="#132238" className="h-8 w-8 rounded-lg bg-white" /><b className="font-display">{db.shop.name}</b>
        </div>
        <p className="px-3 py-2 font-display text-sm font-semibold">{tagline || DEFAULT_TAGLINE}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" disabled={!valid} onClick={() => { updateShop({ brand_color: color.toLowerCase(), tagline: tagline.trim() || DEFAULT_TAGLINE }); toast("Branding saved"); }}>Save branding</button>
        <button type="button" className="btn-ghost" onClick={() => { setColor(DEFAULT_BRAND); setTagline(DEFAULT_TAGLINE); }}>Defaults</button>
      </div>
    </div>
  );
}
