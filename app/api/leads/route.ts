import { NextResponse } from "next/server";
import { rateLimited, serviceClient } from "@/lib/server/backend";
import { confirmationEmail, newToken, trackUrl } from "@/lib/templates";
import { requestOrigin } from "@/lib/server/origin";
import { classifyIntake } from "@/lib/intake";
import type { IntakeTag } from "@/lib/types";

/** Public lead intake for cloud shops: files the lead under the shop's owner and logs the customer's confirmation email. */
export async function POST(req: Request) {
  if (rateLimited(req, 6)) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const svc = serviceClient();
  if (!svc) return NextResponse.json({ error: "Cloud backend not configured" }, { status: 503 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const name = String(b.customer_name ?? "").trim().slice(0, 80);
  const contact = String(b.customer_contact ?? "").trim().slice(0, 120);
  if (!name || !contact) return NextResponse.json({ error: "Name and contact are required" }, { status: 400 });
  const { data: shopRow } = await svc.from("shops").select("id,owner_id,name,phone").eq("slug", String(b.slug ?? "")).maybeSingle();
  if (!shopRow) return NextResponse.json({ error: "Shop not found" }, { status: 404 });
  const shop = shopRow as { id: string; owner_id: string; name: string; phone: string };
  const est = (b.estimate ?? null) as { low?: number; high?: number } | null;
  const photo = typeof b.photo_url === "string" && (b.photo_url.startsWith("s3:leads/") || b.photo_url.startsWith("/samples/")) ? b.photo_url : null;
  const note = String(b.note ?? "").slice(0, 1000);
  const hinted = (["new_job", "reschedule", "complaint", "spam"] as IntakeTag[]).includes(b.intake_tag as IntakeTag) ? (b.intake_tag as IntakeTag) : null;
  const intake_tag = classifyIntake(note, hinted);
  const tracking_token = newToken();
  const id = crypto.randomUUID();
  const { error } = await svc.from("leads").insert({
    id, owner_id: shop.owner_id, shop_id: shop.id, customer_name: name, customer_contact: contact,
    note, photo_url: photo, estimate: est, estimate_low: Number(est?.low ?? 0), estimate_high: Number(est?.high ?? 0), status: "new", tracking_token,
    intake_tag, intake_source: "customer",
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const tracking_url = trackUrl(tracking_token, requestOrigin(req));
  const email = confirmationEmail({ shop, customerName: name, contact, note, low: Number(est?.low ?? 0), high: Number(est?.high ?? 0), trackingUrl: tracking_url });
  if (intake_tag !== "spam") {
    const { error: mErr } = await svc.from("messages").insert({
      owner_id: shop.owner_id, shop_id: shop.id, lead_id: id, kind: "confirmation", to_name: name, to_contact: contact, subject: email.subject, body: email.body, tracking_token,
    });
    if (mErr) console.error("confirmation log failed", mErr.message);
  }
  return NextResponse.json({ ok: true, tracking_token, tracking_url, email, intake_tag });
}
