import { NextResponse } from "next/server";
import { serviceClient } from "@/lib/server/backend";

/** Public shop card (name, trade, rates used for the estimate) for /s/[slug] in cloud mode. */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const svc = serviceClient();
  if (!svc) return NextResponse.json({ error: "Cloud backend not configured" }, { status: 404 });
  const { data } = await svc.from("shops").select("id,slug,name,trade,city,phone,email,tagline,hourly_rate,material_markup,min_job").eq("slug", slug).maybeSingle();
  if (!data) return NextResponse.json({ error: "Shop not found" }, { status: 404 });
  return NextResponse.json({ shop: data });
}
