import Link from "next/link";

export function Mark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 44" className={className} aria-hidden>
      <rect width="40" height="44" rx="9" fill="#f6f4ef" />
      <path d="M5 40V21A15 15 0 0 1 35 21V40Z" fill="#132238" />
      <path d="M12 22l4.2 9.6L20 24.4l3.8 7.2L28 22" fill="none" stroke="#f6f4ef" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="20" cy="14" r="2.6" fill="#c85a28" />
    </svg>
  );
}

export function Brand({ href = "/", dark = false }: { href?: string; dark?: boolean }) {
  return (
    <Link href={href} className="flex items-center gap-2.5">
      <Mark className="h-9 w-9 rounded-lg ring-1 ring-line" />
      <span className="leading-tight">
        <span className={`block font-display text-lg font-semibold ${dark ? "text-cream" : "text-navy"}`}>Photo-to-Paid</span>
        <span className={`block text-[11px] font-medium uppercase tracking-[0.16em] ${dark ? "text-cream/60" : "text-muted"}`}>by CodeyWorks</span>
      </span>
    </Link>
  );
}
