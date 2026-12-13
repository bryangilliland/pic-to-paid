"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { Brand } from "@/components/Brand";
import { Footer } from "@/components/Footer";
import { DEMO_SLUG } from "@/lib/seed";

const FLOWS = [
  { n: "01", t: "Pic-to-Quote", d: "Customers scan your QR, snap a photo, add a note and get an honest ballpark range — sized by Amazon Bedrock vision, priced by your own rate card." },
  { n: "02", t: "Accept & Track", d: "Turn a lead into a job in one tap. Start/stop timer, materials and live profit & margin while the work is underway." },
  { n: "03", t: "Polite Follow-Ups", d: "Mark it complete and the invoice is done. Friendly 3, 7 and 14-day reminders go out on schedule until it's paid." },
  { n: "04", t: "Live Cash View", d: "Cash collected, aging receivables, hours worked and real net margin — one screen, no spreadsheets." },
];

export default function Home() {
  const { loginDemo } = useStore();
  const router = useRouter();
  const demo = () => { loginDemo(); router.push("/dashboard"); };
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-4">
        <Brand />
        <div className="flex items-center gap-2">
          <Link href="/login" className="btn-ghost hidden sm:inline-flex">Owner sign-in</Link>
          <button onClick={demo} className="btn-primary">Demo Login</button>
        </div>
      </header>

      <section className="mx-auto grid w-full max-w-6xl gap-10 px-4 pb-14 pt-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:pt-16">
        <div>
          <p className="kicker">For Main Street trade shops · Fort Worth, TX</p>
          <h1 className="mt-3 text-4xl font-semibold leading-[1.05] sm:text-6xl">From a phone photo<br />to a <span className="text-rust">paid invoice.</span></h1>
          <p className="mt-5 max-w-xl text-lg text-muted">Photo-to-Paid gives welders, handymen and small fab shops one simple loop: quote from a picture, track the job, follow up politely, and see where the cash really is.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <button onClick={demo} className="btn-primary px-6 py-3 text-base">1-click Demo Login →</button>
            <Link href={`/s/${DEMO_SLUG}`} className="btn-ghost px-6 py-3 text-base">Try the customer side</Link>
          </div>
          <p className="mt-3 text-xs text-muted">Demo opens a seeded shop — Stockyards Handyman & Fabrication. Nothing to install, no account.</p>
        </div>
        <div className="card relative overflow-hidden p-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/samples/gate.jpg" alt="Customer photo of a sagging iron gate" className="h-56 w-full object-cover sm:h-72" />
          <div className="space-y-3 p-5">
            <div className="flex items-center justify-between"><span className="chip bg-rust/10 text-rust">New lead · 2 min ago</span><span className="text-xs text-muted">Bedrock vision · rate card</span></div>
            <p className="font-display text-xl font-semibold">Sagging driveway gate, broken hinge</p>
            <div className="flex items-end justify-between rounded-xl bg-cream p-3">
              <div><p className="label">Ballpark</p><p className="font-display text-3xl font-semibold">$240 – $725</p></div>
              <span className="btn-navy pointer-events-none">Accept into Job</span>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-paper">
        <div className="mx-auto grid max-w-6xl gap-4 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
          {FLOWS.map((f) => (
            <div key={f.n} className="rounded-2xl border border-line bg-cream/50 p-5">
              <p className="font-display text-sm font-semibold text-rust">{f.n}</p>
              <h3 className="mt-1 text-xl font-semibold">{f.t}</h3>
              <p className="mt-2 text-sm text-muted">{f.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-12">
        <div className="card grid gap-6 bg-navy p-6 text-cream sm:p-8 lg:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-rust">Built on the new AWS Amplify</p>
            <h2 className="mt-2 text-3xl font-semibold">Small-shop simple. AWS solid.</h2>
            <p className="mt-3 text-sm text-cream/75">One Amplify app: hosting, managed Postgres with row-level security, Better Auth sign-in and a PostgREST Data API — plus S3 for photos, Bedrock for vision and an EventBridge-scheduled Lambda for reminders.</p>
          </div>
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {["Amplify Gen 3 hosting + backend", "Postgres + RLS per shop owner", "Better Auth email sign-in", "Amazon S3 presigned photo uploads", "Amazon Bedrock vision sizing", "EventBridge → Lambda reminders"].map((x) => (
              <li key={x} className="rounded-xl border border-cream/15 px-3 py-2">✓ {x}</li>
            ))}
          </ul>
        </div>
      </section>
      <Footer />
    </div>
  );
}
