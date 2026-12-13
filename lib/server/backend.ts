import "server-only";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";

/** Full-access (service_role) client for server routes. Never reaches the browser. */
export function serviceClient() {
  const url = process.env.AMPLIFY_BACKEND_URL;
  if (!url) return null;
  return createClient(url, { awsCredentialsProvider: fromNodeProviderChain() });
}

/** A client that acts as the signed-in user, so RLS applies. */
export function userClient(token: string) {
  const url = process.env.AMPLIFY_BACKEND_URL;
  const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
  if (!url || !key || !token) return null;
  return createClient(url, key, { webTokenProvider: () => token });
}

const hits = new Map<string, number[]>();
/** Tiny in-memory rate limiter for public routes. */
export function rateLimited(req: Request, limit = 12, windowMs = 60_000): boolean {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(ip, list);
  return list.length > limit;
}
