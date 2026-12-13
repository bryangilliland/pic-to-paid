"use client";
import { useEffect, useState } from "react";
import { accessToken } from "@/lib/cloud";

/** Shows a job photo: sample/inline URLs directly, private S3 photos through a short-lived signed URL. */
export function Photo({ src, alt, className = "" }: { src: string | null; alt: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(src && !src.startsWith("s3:") ? src : null);
  useEffect(() => {
    if (!src) { setUrl(null); return; }
    if (!src.startsWith("s3:")) { setUrl(src); return; }
    let live = true;
    // A just-saved row may still be on its way to the database, so retry a few times on 403.
    const get = async (attempt: number): Promise<void> => {
      const t = await accessToken();
      const r = await fetch("/api/photo-url", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${t}` }, body: JSON.stringify({ photo: src }) });
      if (r.status === 403 && attempt < 4 && live) { await new Promise((ok) => setTimeout(ok, 1200 * (attempt + 1))); return get(attempt + 1); }
      const j = (await r.json()) as { url?: string };
      if (live && j.url) setUrl(j.url);
    };
    get(0).catch(() => {});
    return () => { live = false; };
  }, [src]);
  if (!url) return <div className={`flex items-center justify-center bg-line/60 text-xs text-muted ${className}`}>No photo</div>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} crossOrigin={/^https:\/\/[^/]+\.amazonaws\.com\//.test(url) ? "anonymous" : undefined} className={`object-cover ${className}`} />;
}
