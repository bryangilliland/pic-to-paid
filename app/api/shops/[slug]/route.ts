import { NextResponse } from "next/server";
import { serviceClient } from "@/lib/server/backend";
import { presignView, s3Configured } from "@/lib/server/s3";

/** Public shop card (name, branding, rates used for the estimate) for /s/[slug] in cloud mode. */
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const svc = serviceClient();
  if (!svc) return NextResponse.json({ error: "Cloud backend not configured" }, { status: 404 });
  const { data } = await svc.from("shops").select("slug,name,trade,city,phone,tagline,hourly_rate,material_markup,min_job,logo_url,brand_color").eq("slug", slug).maybeSingle();
  if (!data) return NextResponse.json({ error: "Shop not found" }, { status: 404 });
  const shop = data as Record<string, unknown> & { logo_url: string | null };
  const logo = shop.logo_url?.startsWith("s3:") && s3Configured() ? await presignView(shop.logo_url.slice(3)) : null;
  return NextResponse.json({ shop: { ...shop, logo_url: logo } });
}
