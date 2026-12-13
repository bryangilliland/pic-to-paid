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
    accessToken().then((t) => fetch("/api/photo-url", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${t}` }, body: JSON.stringify({ photo: src }) }))
      .then((r) => r.json()).then((j: { url?: string }) => { if (live && j.url) setUrl(j.url); }).catch(() => {});
    return () => { live = false; };
  }, [src]);
  if (!url) return <div className={`flex items-center justify-center bg-line/60 text-xs text-muted ${className}`}>No photo</div>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} className={`object-cover ${className}`} />;
}
