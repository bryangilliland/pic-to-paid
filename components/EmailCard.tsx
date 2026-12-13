"use client";
import { longDate } from "@/lib/format";
import { QrSvg } from "./QrCode";
import { ShopLogo } from "./ShopLogo";

/** A rendered email preview. Optional brand header + scannable QR for tracking links. */
export function EmailCard({ from, to, subject, body, when, tag, qr, brand }: {
  from: string; to: string; subject: string; body: string; when?: string; tag?: string; qr?: string;
  brand?: { name: string; color: string; logo: string | null };
}) {
  const parts = qr ? body.split(qr) : [body];
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-white text-left text-sm" data-testid="email-preview">
      <div className="space-y-0.5 border-b border-line bg-cream/60 px-4 py-2 text-xs text-muted">
        <p><b className="text-navy">From:</b> {from}</p>
        <p className="break-all"><b className="text-navy">To:</b> {to}</p>
        {when && <p><b className="text-navy">{tag ?? "Sent"}:</b> {longDate(when)}</p>}
        <p><b className="text-navy">Subject:</b> {subject}</p>
      </div>
      {brand && (
        <div className="flex items-center gap-2 px-4 py-2.5 text-white" style={{ background: brand.color }}>
          <ShopLogo src={brand.logo} name={brand.name} color={brand.color} className="h-8 w-8 rounded-lg bg-white" />
          <b className="font-display">{brand.name}</b>
        </div>
      )}
      <div className="whitespace-pre-wrap break-words px-4 py-3 text-[13px] leading-relaxed text-navy">
        {parts.map((p, i) => (
          <span key={i}>{p}{i < parts.length - 1 && <a href={qr} target="_blank" rel="noreferrer" className="break-all font-semibold underline" style={{ color: brand?.color }}>{qr}</a>}</span>
        ))}
      </div>
      {qr && (
        <div className="flex items-center gap-4 border-t border-line px-4 py-3">
          <div className="rounded-lg border border-line bg-white p-1.5"><QrSvg value={qr} className="w-28" /></div>
          <p className="text-xs text-muted"><b className="block text-sm text-navy">Scan to follow your job</b>Live status: Request Received → Quoted → In Progress → Complete → Paid.</p>
        </div>
      )}
      <p className="border-t border-line px-4 py-1.5 text-[11px] text-muted">Email preview · logged in-app (delivery provider not connected)</p>
    </div>
  );
}
