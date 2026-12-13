"use client";
import { Photo } from "./Photo";

/** Shop logo (data URL, signed URL, or private s3: key for the owner) or a monogram in the brand color. */
export function ShopLogo({ src, name, color, className = "h-11 w-11 rounded-xl" }: { src: string | null | undefined; name: string; color: string; className?: string }) {
  if (src) return <Photo src={src} alt={`${name} logo`} className={`${className} !object-contain`} />;
  const initials = name.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w[0] ?? "")).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "P";
  return <span className={`${className} flex shrink-0 items-center justify-center font-display text-lg font-semibold text-white ring-2 ring-white/30`} style={{ background: color }} aria-label={`${name} logo`}>{initials}</span>;
}
