"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { Brand } from "@/components/Brand";
import { Footer } from "@/components/Footer";
import { DEMO_SLUG } from "@/lib/seed";

const FLOWS = [
  { n: "01", t: "Pic-to-Quote", d: "Customers scan your QR, snap a photo of the crack, leak or tear and get a ballpark in seconds, sized by Amazon Bedrock and priced by your own rate card." },
  { n: "02", t: "Live Job Tracker", d: "Every request gets an instant confirmation email with a QR code. Customers follow it from Request Received to Paid without calling you." },
  { n: "03", t: "Accept & Track", d: "Lead to job in one tap. Run the timer, scan receipts straight into job costs and watch real profit & margin while you work." },
  { n: "04", t: "Invoice & Follow-Ups", d: "Mark it complete and the invoice is out. Your own 3, 7 and 14-day reminders run until it's paid, then a thank-you goes out." },
  { n: "05", t: "Receipt Scan", d: "Snap the hardware-store receipt. OCR pulls the vendor and total into Materials & Costs with the photo attached." },
  { n: "06", t: "Live Cash View", d: "Cash collected, aging receivables, hours worked and true net margin on one screen. No spreadsheets." },
];
const TRADES = ["Plumbers", "Electricians", "Carpenters", "HVAC techs", "Painters", "Handymen", "Fabricators", "Landscapers", "Auto & body", "Roofers"];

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
          <p className="kicker">For skilled trades & owner-operators</p>
          <h1 className="mt-3 text-4xl font-semibold leading-[1.05] sm:text-6xl">From a photo to invoice <span className="text-rust">in no time.</span></h1>
          <p className="mt-5 max-w-xl text-lg text-muted">You focus on your craft. Pic-to-Paid handles the rest: quoting from a customer's photo, tracking the job, invoicing, follow-ups and cash flow. Built for owner-operators who'd rather be working than doing paperwork.</p>
          <ul className="mt-4 flex max-w-xl flex-wrap gap-1.5">{TRADES.map((t) => <li key={t} className="chip border border-line bg-paper text-navy">{t}</li>)}</ul>
          <div className="mt-7 flex flex-wrap gap-3">
            <button onClick={demo} className="btn-primary px-6 py-3 text-base">1-click Demo Login →</button>
            <Link href={`/s/${DEMO_SLUG}`} className="btn-ghost px-6 py-3 text-base">Try the customer side</Link>
          </div>
          <p className="mt-3 text-xs text-muted">Demo opens a seeded shop, Stockyards Trade & Repair in Fort Worth, TX. Nothing to install, no account.</p>
        </div>
        <div className="card relative overflow-hidden p-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/samples/gate.jpg" alt="Customer photo of a sagging gate" className="h-56 w-full object-cover sm:h-72" />
          <div className="space-y-3 p-5">
            <div className="flex items-center justify-between"><span className="chip bg-rust/10 text-rust">New lead · 2 min ago</span><span className="text-xs text-muted">Bedrock vision · rate card</span></div>
            <p className="font-display text-xl font-semibold">Sagging gate, broken hinge</p>
            <p className="text-xs text-muted">Photo in → ballpark in seconds → confirmation + tracking QR to the customer</p>
            <div className="flex items-end justify-between rounded-xl bg-cream p-3">
              <div><p className="label">Ballpark</p><p className="font-display text-3xl font-semibold">$240 – $725</p></div>
              <span className="btn-navy pointer-events-none">Accept into Job</span>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-paper">
        <div className="mx-auto max-w-6xl px-4 pt-12"><p className="kicker">Your craft. Our paperwork.</p><h2 className="mt-1 text-3xl font-semibold">Everything after "Can you fix this?"</h2></div>
        <div className="mx-auto grid max-w-6xl gap-4 px-4 pb-12 pt-6 sm:grid-cols-2 lg:grid-cols-3">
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
            <h2 className="mt-2 text-3xl font-semibold">Owner-operator simple. AWS solid.</h2>
            <p className="mt-3 text-sm text-cream/75">One Amplify app: hosting, managed Postgres with row-level security, Better Auth sign-in and a PostgREST Data API — plus S3 for photos, Bedrock for vision and an EventBridge-scheduled Lambda for reminders.</p>
          </div>
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {["Amplify Gen 3 hosting + backend", "Postgres + RLS per shop owner", "Better Auth email sign-in", "Amazon S3 photos, logos & receipts", "Bedrock vision quotes + receipt OCR", "EventBridge → Lambda reminders"].map((x) => (
              <li key={x} className="rounded-xl border border-cream/15 px-3 py-2">✓ {x}</li>
            ))}
          </ul>
        </div>
      </section>
      <Footer />
    </div>
  );
}
