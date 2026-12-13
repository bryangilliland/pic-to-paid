import "server-only";
import { BedrockRuntimeClient, ConverseCommand, type ContentBlock, type ImageFormat } from "@aws-sdk/client-bedrock-runtime";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import type { Scope, ShopRates } from "../estimator";

export const bedrockConfigured = () => Boolean(process.env.BEDROCK_REGION);
export const bedrockModel = () => process.env.BEDROCK_MODEL_ID || process.env.AI_MODEL_ID || "us.amazon.nova-lite-v1:0";

/** Ask a Bedrock vision model to SIZE the job (hours + raw materials). Prices come from the shop's rates. */
export async function bedrockScope(rates: ShopRates, note: string, image: { bytes: Uint8Array; format: ImageFormat } | null): Promise<Scope> {
  const client = new BedrockRuntimeClient({ region: process.env.BEDROCK_REGION, credentials: fromNodeProviderChain() });
  const prompt = `You help a small ${rates.trade} shop ("${rates.name}") in Fort Worth, Texas size up repair jobs from a customer's photo and note.
Customer note: """${note.slice(0, 800)}"""
Estimate the scope only. Do NOT give prices for labor. Reply with ONLY a JSON object:
{"category": short job type, "summary": one sentence describing what you see and what needs doing,
 "hours_low": number, "hours_high": number (skilled labor hours, realistic for one tradesperson),
 "materials_low": number, "materials_high": number (raw material + consumable cost in USD before markup),
 "explanation": 2-3 plain-English sentences a homeowner understands, mentioning what in the photo drove the estimate,
 "confidence": "low"|"medium"|"high", "flags": array of short strings (safety issues, things to confirm on site)}`;
  const content: ContentBlock[] = [];
  if (image) content.push({ image: { format: image.format, source: { bytes: image.bytes } } });
  content.push({ text: prompt });
  const out = await client.send(new ConverseCommand({
    modelId: bedrockModel(),
    messages: [{ role: "user", content }],
    inferenceConfig: { maxTokens: 600, temperature: 0.2 },
  }));
  const text = out.output?.message?.content?.map((c) => c.text ?? "").join("") ?? "";
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  const p = JSON.parse(json) as Partial<Scope>;
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 10_000 ? v : d);
  return {
    category: String(p.category || "Repair").slice(0, 60),
    summary: String(p.summary || note).slice(0, 220),
    hours_low: num(p.hours_low, 2),
    hours_high: num(p.hours_high, 5),
    materials_low: num(p.materials_low, 50),
    materials_high: num(p.materials_high, 200),
    explanation: String(p.explanation || "").slice(0, 600),
    confidence: p.confidence === "high" || p.confidence === "low" ? p.confidence : "medium",
    flags: Array.isArray(p.flags) ? p.flags.map(String).slice(0, 4) : [],
  };
}
