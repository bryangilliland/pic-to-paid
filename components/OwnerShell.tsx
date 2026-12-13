"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { Brand } from "./Brand";
import { Footer } from "./Footer";
import { QrModal } from "./QrCode";

const NAV = [
  { href: "/dashboard", label: "Cash View" },
  { href: "/jobs", label: "Job Board" },
  { href: "/invoices", label: "Invoices" },
  { href: "/shop", label: "Shop & QR" },
];

export function OwnerShell({ children }: { children: React.ReactNode }) {
  const { ready, mode, db, loginDemo, logout } = useStore();
  const path = usePathname();
  const router = useRouter();
  const [qr, setQr] = useState(false);

  if (!ready) return <div className="flex min-h-screen items-center justify-center text-sm text-muted">Loading your shop…</div>;
  if (!mode || !db) {
    return (
      <div className="flex min-h-screen flex-col">
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-5 px-4 text-center">
          <Brand />
          <h1 className="text-3xl font-semibold">Sign in to your shop</h1>
          <p className="text-sm text-muted">Judges and visitors: jump straight into a seeded Fort Worth shop. No account needed.</p>
          <button className="btn-primary w-full py-3 text-base" onClick={loginDemo}>1-click Demo Login</button>
          <Link href="/login" className="text-sm font-semibold text-navy underline underline-offset-4">Owner sign-in</Link>
        </div>
        <Footer />
      </div>
    );
  }
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-cream/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Brand href="/dashboard" />
          <nav className="hidden items-center gap-1 md:flex">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${path.startsWith(n.href) ? "bg-navy text-cream" : "text-navy hover:bg-line/60"}`}>{n.label}</Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <button className="btn-ghost hidden px-3 sm:inline-flex" onClick={() => setQr(true)}>QR link</button>
            <span className={`chip hidden lg:inline-flex ${mode === "demo" ? "bg-rust/10 text-rust" : "bg-moss/10 text-moss"}`}>{mode === "demo" ? "Demo mode" : "Cloud · Amplify"}</span>
            <button className="btn-ghost px-3" onClick={async () => { await logout(); router.push("/"); }}>Sign out</button>
          </div>
        </div>
        <nav className="mx-auto grid max-w-6xl grid-cols-4 gap-1 px-2 pb-2 md:hidden">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={`rounded-lg px-1 py-1.5 text-center text-xs font-semibold ${path.startsWith(n.href) ? "bg-navy text-cream" : "text-navy"}`}>{n.label}</Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">{children}</main>
      <Footer />
      <QrModal open={qr} onClose={() => setQr(false)} slug={db.shop.slug} shopName={db.shop.name} />
    </div>
  );
}
