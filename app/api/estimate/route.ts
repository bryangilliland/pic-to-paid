import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { ImageFormat } from "@aws-sdk/client-bedrock-runtime";
import { priceScope, rateCardEstimate, type ShopRates } from "@/lib/estimator";
import { bedrockConfigured, bedrockModel, bedrockScope } from "@/lib/server/bedrock";
import { readObject, s3Configured } from "@/lib/server/s3";
import { rateLimited, serviceClient } from "@/lib/server/backend";

export const runtime = "nodejs";

const clamp = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const fmt = (ct: string): ImageFormat => (ct.includes("png") ? "png" : ct.includes("webp") ? "webp" : ct.includes("gif") ? "gif" : "jpeg");

async function loadImage(photo: string, req: Request): Promise<{ bytes: Uint8Array; format: ImageFormat } | null> {
  if (photo.startsWith("data:")) {
    const m = /^data:([^;]+);base64,(.+)$/.exec(photo);
    if (!m) return null;
    const bytes = Uint8Array.from(Buffer.from(m[2], "base64"));
    return bytes.length <= 3_750_000 ? { bytes, format: fmt(m[1]) } : null;
  }
  if (photo.startsWith("s3:") && s3Configured()) {
    const o = await readObject(photo.slice(3));
    return { bytes: o.bytes, format: fmt(o.contentType) };
  }
  if (/^\/samples\/[a-z-]+\.jpg$/.test(photo)) {
    try { return { bytes: new Uint8Array(await readFile(path.join(process.cwd(), "public", photo))), format: "jpeg" }; }
    catch { const r = await fetch(new URL(photo, req.url)); return r.ok ? { bytes: new Uint8Array(await r.arrayBuffer()), format: "jpeg" } : null; }
  }
  return null;
}

export async function POST(req: Request) {
  if (rateLimited(req)) return NextResponse.json({ error: "Too many estimates — try again in a minute." }, { status: 429 });
  let body: { slug?: string; note?: string; photo?: string | null; shop?: Partial<ShopRates> };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad request" }, { status: 400 }); }
  const note = String(body.note ?? "").slice(0, 1000);

  let rates: ShopRates = {
    name: String(body.shop?.name ?? "Our shop").slice(0, 80),
    trade: String(body.shop?.trade ?? "repair").slice(0, 80),
    hourly_rate: clamp(body.shop?.hourly_rate, 20, 500, 95),
    material_markup: clamp(body.shop?.material_markup, 1, 3, 1.25),
    min_job: clamp(body.shop?.min_job, 0, 5000, 150),
  };
  // Cloud shops: rates come from the database, never from the browser.
  const svc = body.slug ? serviceClient() : null;
  if (svc && body.slug) {
    const { data } = await svc.from("shops").select("name,trade,hourly_rate,material_markup,min_job").eq("slug", body.slug).maybeSingle();
    if (data) rates = data as ShopRates;
  }

  const photo = body.photo ? String(body.photo) : null;
  if (bedrockConfigured()) {
    try {
      const image = photo ? await loadImage(photo, req) : null;
      const scope = await bedrockScope(rates, note, image);
      return NextResponse.json({ estimate: priceScope(rates, scope, "bedrock", bedrockModel()) });
    } catch (e) {
      const est = rateCardEstimate(rates, note, Boolean(photo));
      est.flags.push("Photo review was unavailable, so this used the shop rate card");
      console.error("bedrock estimate failed", (e as Error).message);
      return NextResponse.json({ estimate: est });
    }
  }
  return NextResponse.json({ estimate: rateCardEstimate(rates, note, Boolean(photo)) });
}
