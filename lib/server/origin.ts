import "server-only";
/** The public origin the customer used (Amplify sits behind a proxy, so prefer forwarded headers). */
export function requestOrigin(req: Request): string {
  const h = req.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  if (host) return `${proto.split(",")[0]}://${host.split(",")[0]}`;
  return new URL(req.url).origin;
}
