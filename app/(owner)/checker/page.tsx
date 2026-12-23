"use client";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { runChecker } from "@/lib/checker";
import { Empty } from "@/components/ui";

const KIND: Record<string, string> = { quote: "Rate card", double_book: "Schedule", unpaid: "Invoice" };

export default function CheckerPage() {
  const { db } = useStore();
  if (!db) return null;
  const flags = runChecker(db);
  return (
    <div className="space-y-5">
      <div>
        <p className="kicker">Shop checks</p>
        <h1 className="text-3xl font-semibold sm:text-4xl">Checker</h1>
        <p className="text-sm text-muted">Flags a quote that does not match the rate card, visits that overlap, and invoices that are still unpaid.</p>
      </div>
      <div className="space-y-3" data-testid="checker-flags">
        {flags.map((f) => (
          <Link key={f.id} href={f.href} className="card block p-4" data-testid={`flag-${f.kind}`}>
            <span className="chip bg-amber/10 text-amber">{KIND[f.kind]}</span>
            <p className="mt-2 font-semibold">{f.title}</p>
            <p className="text-sm text-muted">{f.detail}</p>
          </Link>
        ))}
        {!flags.length && <Empty>No flags right now.</Empty>}
      </div>
    </div>
  );
}
