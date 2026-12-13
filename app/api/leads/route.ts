import { NextResponse } from "next/server";
import { rateLimited, serviceClient } from "@/lib/server/backend";

/** Public lead intake for cloud shops: looks up the shop by slug and files the lead under its owner. */
export async function POST(req: Request) {
  if (rateLimited(req, 6)) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const svc = serviceClient();
  if (!svc) return NextResponse.json({ error: "Cloud backend not configured" }, { status: 503 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const name = String(b.customer_name ?? "").trim().slice(0, 80);
  const contact = String(b.customer_contact ?? "").trim().slice(0, 120);
  if (!name || !contact) return NextResponse.json({ error: "Name and contact are required" }, { status: 400 });
  const { data: shop } = await svc.from("shops").select("id,owner_id").eq("slug", String(b.slug ?? "")).maybeSingle();
  if (!shop) return NextResponse.json({ error: "Shop not found" }, { status: 404 });
  const est = (b.estimate ?? null) as { low?: number; high?: number } | null;
  const photo = typeof b.photo_url === "string" && (b.photo_url.startsWith("s3:leads/") || b.photo_url.startsWith("/samples/")) ? b.photo_url : null;
  const { error } = await svc.from("leads").insert({
    owner_id: (shop as { owner_id: string }).owner_id, shop_id: (shop as { id: string }).id, customer_name: name, customer_contact: contact,
    note: String(b.note ?? "").slice(0, 1000), photo_url: photo, estimate: est, estimate_low: Number(est?.low ?? 0), estimate_high: Number(est?.high ?? 0), status: "new",
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
