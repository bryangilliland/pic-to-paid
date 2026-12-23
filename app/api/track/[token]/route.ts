import { NextResponse } from "next/server";
import { rateLimited, serviceClient } from "@/lib/server/backend";
import { presignView, s3Configured } from "@/lib/server/s3";
import { trackerView, type TrackerView } from "@/lib/tracker";
import type { Invoice, Job, Lead, Payment, Shop } from "@/lib/types";

/** Public job tracker. Looks up exactly one job/lead by its unguessable token as service_role and returns a customer-safe view. */
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  if (rateLimited(req, 30)) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const { token } = await ctx.params;
  if (!/^[a-f0-9]{16,64}$/.test(token)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const svc = serviceClient();
  if (!svc) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const [{ data: job }, { data: lead }] = await Promise.all([
    svc.from("jobs").select("*").eq("tracking_token", token).maybeSingle(),
    svc.from("leads").select("*").eq("tracking_token", token).maybeSingle(),
  ]);
  if (!job && !lead) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const shopId = ((job ?? lead) as { shop_id: string }).shop_id;
  const { data: shop } = await svc.from("shops").select("name,city,phone,email,tagline,logo_url,brand_color,trade,payment_link").eq("id", shopId).maybeSingle();
  let invoice: Invoice | null = null, payments: Payment[] = [];
  if (job) {
    const { data: inv } = await svc.from("invoices").select("*").eq("job_id", (job as Job).id).maybeSingle();
    invoice = (inv as Invoice) ?? null;
    if (invoice) payments = (((await svc.from("payments").select("*").eq("invoice_id", invoice.id)).data ?? []) as Payment[]);
  }
  const sign = async (u: string | null | undefined) => (u?.startsWith("s3:") && s3Configured() ? presignView(u.slice(3)) : u ?? null);
  const view: TrackerView = trackerView(shop as Shop, (job as Job) ?? null, (lead as Lead) ?? null, invoice, payments);
  view.photo = await sign(view.photo);
  view.shop.logo_url = await sign(view.shop.logo_url);
  return NextResponse.json({ view });
}
