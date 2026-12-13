import { NextResponse } from "next/server";
import { presignUpload, s3Configured } from "@/lib/server/s3";
import { rateLimited, userClient } from "@/lib/server/backend";

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/**
 * Presigned S3 uploads. kind "lead" (default) is the public customer photo.
 * kind "logo" / "receipt" are owner uploads: the bearer token must belong to a shop owner (RLS lookup),
 * and the key is scoped to that shop. Demo mode keeps images inline.
 */
export async function POST(req: Request) {
  if (rateLimited(req, 20)) return NextResponse.json({ error: "Slow down a little." }, { status: 429 });
  const { contentType, kind = "lead" } = (await req.json().catch(() => ({}))) as { contentType?: string; kind?: string };
  if (!s3Configured()) return NextResponse.json({ mode: "inline" });
  const ext = TYPES[contentType ?? ""];
  if (!ext) return NextResponse.json({ error: "Images must be JPEG, PNG or WebP." }, { status: 400 });
  let key: string;
  if (kind === "logo" || kind === "receipt") {
    const c = userClient((req.headers.get("authorization") ?? "").replace(/^Bearer /, ""));
    const { data } = c ? await c.from("shops").select("id").limit(1) : { data: null };
    const shopId = (data as { id: string }[] | null)?.[0]?.id;
    if (!shopId) return NextResponse.json({ error: "Sign in to upload." }, { status: 401 });
    key = `owners/${shopId}/${kind}s/${crypto.randomUUID()}.${ext}`;
  } else {
    key = `leads/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;
  }
  return NextResponse.json({ mode: "s3", key, uploadUrl: await presignUpload(key, contentType!) });
}
