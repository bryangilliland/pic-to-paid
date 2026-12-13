import { NextResponse } from "next/server";
import { presignUpload, s3Configured } from "@/lib/server/s3";
import { rateLimited } from "@/lib/server/backend";

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Presigned S3 upload for a customer's job photo; demo mode keeps the photo inline. */
export async function POST(req: Request) {
  if (rateLimited(req, 20)) return NextResponse.json({ error: "Slow down a little." }, { status: 429 });
  const { contentType } = (await req.json().catch(() => ({}))) as { contentType?: string };
  if (!s3Configured()) return NextResponse.json({ mode: "inline" });
  const ext = TYPES[contentType ?? ""];
  if (!ext) return NextResponse.json({ error: "Photos must be JPEG, PNG or WebP." }, { status: 400 });
  const key = `leads/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;
  return NextResponse.json({ mode: "s3", key, uploadUrl: await presignUpload(key, contentType!) });
}
