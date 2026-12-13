import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { BedrockRuntimeClient, ConverseCommand, type ImageFormat } from "@aws-sdk/client-bedrock-runtime";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { bedrockConfigured, bedrockModel } from "@/lib/server/bedrock";
import { rateLimited } from "@/lib/server/backend";
import { SAMPLE_RECEIPT_SRC, cleanReceipt, type ReceiptData } from "@/lib/receipt";

export const runtime = "nodejs";
const fmt = (ct: string): ImageFormat => (ct.includes("png") ? "png" : ct.includes("webp") ? "webp" : "jpeg");

/**
 * Receipt OCR with Amazon Bedrock Nova Lite vision. Returns { source: "unavailable" } when Bedrock
 * isn't configured or the call fails, and the browser falls back to on-device OCR (tesseract.js).
 */
export async function POST(req: Request) {
  if (rateLimited(req, 15)) return NextResponse.json({ error: "Too many scans, try again in a minute." }, { status: 429 });
  const { image } = (await req.json().catch(() => ({}))) as { image?: string };
  let bytes: Uint8Array | null = null, format: ImageFormat = "jpeg";
  if (image === SAMPLE_RECEIPT_SRC) {
    try { bytes = new Uint8Array(await readFile(path.join(process.cwd(), "public", SAMPLE_RECEIPT_SRC))); }
    catch { const r = await fetch(new URL(SAMPLE_RECEIPT_SRC, req.url)); bytes = r.ok ? new Uint8Array(await r.arrayBuffer()) : null; }
    format = "png";
  } else {
    const m = /^data:(image\/[a-z]+);base64,(.+)$/.exec(image ?? "");
    if (m) { bytes = Uint8Array.from(Buffer.from(m[2], "base64")); format = fmt(m[1]); }
  }
  if (!bytes || bytes.length > 3_750_000) return NextResponse.json({ error: "Send a JPEG/PNG receipt under 3.5 MB." }, { status: 400 });
  if (!bedrockConfigured()) return NextResponse.json({ source: "unavailable", reason: "Bedrock not configured" });
  try {
    const client = new BedrockRuntimeClient({ region: process.env.BEDROCK_REGION, credentials: fromNodeProviderChain() });
    const out = await client.send(new ConverseCommand({
      modelId: bedrockModel(),
      messages: [{ role: "user", content: [
        { image: { format, source: { bytes } } },
        { text: 'Read this store receipt. Reply with ONLY JSON: {"vendor": store name, "date": "MM/DD/YYYY", "summary": short plain list of what was bought, "total": grand total paid as a number, "line_items": [{"description": string, "amount": number}]}' },
      ] }],
      inferenceConfig: { maxTokens: 700, temperature: 0 },
    }));
    const text = out.output?.message?.content?.map((c) => c.text ?? "").join("") ?? "";
    const receipt: ReceiptData = cleanReceipt(JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)));
    return NextResponse.json({ source: "bedrock", model: bedrockModel(), receipt });
  } catch (e) {
    console.error("bedrock receipt failed", (e as Error).message);
    return NextResponse.json({ source: "unavailable", reason: (e as Error).name || "Bedrock error" });
  }
}
