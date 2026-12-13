"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { usd } from "@/lib/format";
import { Mark } from "@/components/Brand";
import { Footer } from "@/components/Footer";
import type { EstimateResult, Shop } from "@/lib/types";

type PublicShop = Pick<Shop, "slug" | "name" | "trade" | "city" | "phone" | "tagline" | "hourly_rate" | "material_markup" | "min_job">;
const SAMPLES = [
  { src: "/samples/gate.jpg", label: "Sagging gate", note: "Driveway gate is sagging and drags on the concrete. One hinge looks broken and it's rusty." },
  { src: "/samples/fence.jpg", label: "Storm-damaged fence", note: "Storm knocked a few cedar fence pickets loose and one rail is cracked." },
  { src: "/samples/trailer.jpg", label: "Cracked trailer weld", note: "Cracked weld on my utility trailer tongue near the coupler. Some rust too." },
];

/** Downscale a photo in the browser so uploads are fast and small. */
async function downscale(file: File, max = 1280): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.82);
  } finally { URL.revokeObjectURL(url); }
}

export default function PublicQuote() {
  const { slug } = useParams<{ slug: string }>();
  const { ready, demoDb, addDemoLead } = useStore();
  const [cloudShop, setCloudShop] = useState<PublicShop | null>(null);
  const [missing, setMissing] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [est, setEst] = useState<EstimateResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const isDemo = demoDb?.shop.slug === slug;
  const shop: PublicShop | null = isDemo ? demoDb!.shop : cloudShop;

  useEffect(() => {
    if (!ready || isDemo) return;
    fetch(`/api/shops/${encodeURIComponent(slug)}`).then((r) => (r.ok ? r.json() : Promise.reject())).then((j: { shop: PublicShop }) => setCloudShop(j.shop)).catch(() => setMissing(true));
  }, [ready, isDemo, slug]);

  async function onFile(f: File | undefined) {
    if (!f) return;
    if (!f.type.startsWith("image/")) { setErr("Please choose a photo."); return; }
    setErr(""); setEst(null);
    try { setPhoto(await downscale(f)); } catch { setErr("Couldn't read that photo — try another."); }
  }

  /** In cloud mode, move an inline photo to S3 through a presigned URL. */
  async function storedPhoto(): Promise<string | null> {
    if (!photo || !photo.startsWith("data:") || isDemo) return photo;
    const r = await fetch("/api/upload", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ contentType: "image/jpeg" }) });
    const j = (await r.json()) as { mode: string; key?: string; uploadUrl?: string };
    if (j.mode !== "s3" || !j.uploadUrl) return null;
    await fetch(j.uploadUrl, { method: "PUT", headers: { "content-type": "image/jpeg" }, body: await (await fetch(photo)).blob() });
    return `s3:${j.key}`;
  }

  async function getEstimate(e: React.FormEvent) {
    e.preventDefault();
    if (!shop) return;
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/estimate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug: isDemo ? undefined : slug, note, photo, shop }) });
      const j = (await r.json()) as { estimate?: EstimateResult; error?: string };
      if (!r.ok || !j.estimate) throw new Error(j.error || "Estimate failed");
      setEst(j.estimate);
      setTimeout(() => document.getElementById("estimate")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  }

  async function submitLead() {
    if (!est || !shop) return;
    if (!name.trim() || !contact.trim()) { setErr("Add your name and a phone or email so the shop can reach you."); return; }
    setBusy(true); setErr("");
    try {
      if (isDemo) {
        addDemoLead({ customer_name: name.trim(), customer_contact: contact.trim(), note, photo_url: photo, estimate: est, estimate_low: est.low, estimate_high: est.high });
      } else {
        const photo_url = await storedPhoto();
        const r = await fetch("/api/leads", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug, customer_name: name, customer_contact: contact, note, photo_url, estimate: est }) });
        if (!r.ok) throw new Error(((await r.json()) as { error?: string }).error || "Couldn't send");
      }
      setDone(true);
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  }

  if (!ready || (!shop && !missing)) return <div className="flex min-h-screen items-center justify-center text-sm text-muted">Loading…</div>;
  if (!shop) return <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center"><h1 className="text-2xl font-semibold">Shop not found</h1><Link href="/" className="btn-navy">Go home</Link></div>;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-navy text-cream">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-5">
          <Mark className="h-11 w-11 shrink-0 rounded-xl" />
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold sm:text-2xl">{shop.name}</h1>
            <p className="truncate text-xs text-cream/70">{shop.trade} · {shop.city}</p>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-5 px-4 py-6">
        {done ? (
          <div className="card space-y-3 p-8 text-center">
            <p className="text-4xl">✓</p>
            <h2 className="text-2xl font-semibold">Sent to {shop.name}</h2>
            <p className="text-sm text-muted">They’ll review your photo and reach out at <b className="text-navy">{contact}</b>{shop.phone ? <> — or call {shop.phone}</> : null}.</p>
            {isDemo && <Link href="/jobs" className="btn-primary">See it on the owner’s Job Board →</Link>}
            <button className="btn-ghost" onClick={() => { setDone(false); setEst(null); setPhoto(null); setNote(""); }}>Send another</button>
          </div>
        ) : (
          <>
            <div>
              <p className="kicker">Pic-to-Quote</p>
              <h2 className="mt-1 text-3xl font-semibold">Snap a photo. Get a ballpark.</h2>
              <p className="mt-1 text-sm text-muted">{shop.tagline || "Send a picture of the job and a quick note — we'll give you an honest price range in seconds."}</p>
            </div>
            <form onSubmit={getEstimate} className="card space-y-4 p-5">
              <div>
                <p className="label">1 · Photo of the job</p>
                <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} aria-label="Upload a photo" />
                {photo ? (
                  <div className="relative overflow-hidden rounded-xl border border-line">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo} alt="Your job photo" className="h-64 w-full object-cover" />
                    <button type="button" className="btn absolute right-2 top-2 bg-white/90 text-navy" onClick={() => { setPhoto(null); setEst(null); }}>Change</button>
                  </div>
                ) : (
                  <button type="button" onClick={() => fileRef.current?.click()} className="flex h-40 w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line bg-cream/60 text-sm font-semibold hover:border-rust">
                    <span className="text-3xl">📷</span>Take or upload a photo
                  </button>
                )}
                <p className="mt-3 text-xs text-muted">No photo handy? Try a sample:</p>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {SAMPLES.map((s) => (
                    <button type="button" key={s.src} onClick={() => { setPhoto(s.src); setNote(s.note); setEst(null); }} className={`overflow-hidden rounded-lg border text-left text-[11px] font-semibold ${photo === s.src ? "border-rust ring-2 ring-rust/30" : "border-line"}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={s.src} alt={s.label} className="h-16 w-full object-cover sm:h-20" />
                      <span className="block truncate px-1.5 py-1">{s.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="label" htmlFor="note">2 · What needs doing?</label>
                <textarea id="note" rows={3} className="input" value={note} onChange={(e) => { setNote(e.target.value); setEst(null); }} placeholder="e.g. Gate hinge snapped and the gate drags on the driveway." required />
              </div>
              <button className="btn-primary w-full py-3 text-base" disabled={busy || !note.trim()}>{busy && !est ? "Sizing up your job…" : "Get my ballpark estimate"}</button>
              {err && !est && <p className="text-sm text-brick">{err}</p>}
            </form>

            {est && (
              <div id="estimate" className="card scroll-mt-4 space-y-4 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="kicker">Your ballpark</p>
                  <span className={`chip ${est.source === "bedrock" ? "bg-navy text-cream" : "bg-line text-navy"}`}>{est.source === "bedrock" ? "AI photo review · Amazon Bedrock" : "Shop rate card"}</span>
                </div>
                <p className="font-display text-5xl font-semibold">{usd(est.low)} – {usd(est.high)}</p>
                <p className="text-sm">{est.summary}</p>
                <ul className="divide-y divide-line rounded-xl border border-line text-sm">
                  {est.line_items.map((li) => <li key={li.label} className="flex justify-between gap-3 px-3 py-2"><span>{li.label}</span><span className="shrink-0 tabular-nums">{usd(li.low)}–{usd(li.high)}</span></li>)}
                </ul>
                <p className="text-sm text-muted">{est.explanation}</p>
                {est.flags.length > 0 && <ul className="space-y-1 text-xs text-amber">{est.flags.map((f) => <li key={f}>⚑ {f}</li>)}</ul>}
                <div className="space-y-3 rounded-xl bg-cream p-4">
                  <p className="text-sm font-semibold">3 · Send it to {shop.name} for a firm quote</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input aria-label="Your name" className="input" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />
                    <input aria-label="Phone or email" className="input" placeholder="Phone or email" value={contact} onChange={(e) => setContact(e.target.value)} />
                  </div>
                  <button className="btn-navy w-full py-3" onClick={submitLead} disabled={busy}>{busy ? "Sending…" : "Send my request"}</button>
                  {err && <p className="text-sm text-brick">{err}</p>}
                  <p className="text-[11px] text-muted">Ballpark only. Final price is confirmed after the shop takes a look.</p>
                </div>
              </div>
            )}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
