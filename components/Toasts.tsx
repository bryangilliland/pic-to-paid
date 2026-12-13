"use client";
import { useStore } from "@/lib/store";

export function Toasts() {
  const { toasts } = useStore();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`pointer-events-auto max-w-md rounded-full px-4 py-2 text-sm font-semibold shadow-lg ${t.tone === "warn" ? "bg-brick text-white" : "bg-navy text-cream"}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}
