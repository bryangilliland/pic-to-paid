import { NextResponse } from "next/server";
export async function GET() {
  return NextResponse.json({
    ok: true,
    backend: Boolean(process.env.AMPLIFY_BACKEND_URL),
    bedrock: Boolean(process.env.BEDROCK_REGION),
    s3: Boolean(process.env.BUCKET_NAME),
  });
}
