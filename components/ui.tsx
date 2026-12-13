"use client";
import { useEffect } from "react";
import type { JobStatus } from "@/lib/types";

export function Stat({ label, value, sub, tone = "navy" }: { label: string; value: string; sub?: string; tone?: "navy" | "moss" | "rust" | "amber" }) {
  const color = { navy: "text-navy", moss: "text-moss", rust: "text-rust", amber: "text-amber" }[tone];
  return (
    <div className="card p-5">
      <p className="label">{label}</p>
      <p className={`font-display text-3xl font-semibold ${color}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </div>
  );
}

const STATUS: Record<JobStatus | "new", [string, string]> = {
  new: ["New lead", "bg-rust/10 text-rust"],
  quoted: ["Quoted", "bg-amber/10 text-amber"],
  in_progress: ["In progress", "bg-navy/10 text-navy"],
  complete: ["Complete · unpaid", "bg-brick/10 text-brick"],
  paid: ["Paid", "bg-moss/10 text-moss"],
};
export function StatusChip({ status }: { status: JobStatus | "new" }) {
  const [t, c] = STATUS[status];
  return <span className={`chip ${c}`}>{t}</span>;
}

export function MarginBar({ margin }: { margin: number }) {
  const w = Math.max(0, Math.min(100, margin * 100));
  const c = margin >= 0.35 ? "bg-moss" : margin >= 0.15 ? "bg-amber" : "bg-brick";
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-line">
      <div className={`h-full rounded-full ${c} transition-all`} style={{ width: `${w}%` }} />
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-navy/50 p-4" onClick={onClose} role="dialog" aria-modal aria-label={title}>
      <div className={`card max-h-[92vh] w-full ${wide ? "max-w-3xl" : "max-w-lg"} overflow-y-auto p-6`} onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-xl font-semibold">{title}</h2>
          <button className="btn-ghost px-3 py-1" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-muted">{children}</div>;
}
