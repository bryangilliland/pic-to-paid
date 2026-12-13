import { NextResponse } from "next/server";
import { userClient } from "@/lib/server/backend";
import { presignView, s3Configured } from "@/lib/server/s3";

/** Signed view URL for a private job photo, only if the signed-in owner can see a lead/job that uses it (RLS). */
export async function POST(req: Request) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  const { photo } = (await req.json().catch(() => ({}))) as { photo?: string };
  const c = userClient(token);
  if (!c || !photo?.startsWith("s3:") || !s3Configured()) return NextResponse.json({ error: "Not available" }, { status: 400 });
  const [l, j] = await Promise.all([c.from("leads").select("id").eq("photo_url", photo).limit(1), c.from("jobs").select("id").eq("photo_url", photo).limit(1)]);
  if (!(l.data?.length || j.data?.length)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return NextResponse.json({ url: await presignView(photo.slice(3)) });
}
