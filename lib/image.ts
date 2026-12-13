"use client";
import { accessToken } from "./cloud";

/** Downscale an image file in the browser (JPEG data URL) so uploads and OCR stay fast. */
export async function downscale(file: Blob, max = 1280, type = "image/jpeg", quality = 0.82): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext("2d")!;
    if (type === "image/jpeg") { g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); }
    g.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL(type, quality);
  } finally { URL.revokeObjectURL(url); }
}

/** Owner upload (logo / receipt) to S3 through a presigned URL. Returns "s3:<key>", or null when S3 isn't configured. */
export async function uploadOwnerImage(dataUrl: string, kind: "logo" | "receipt"): Promise<string | null> {
  const contentType = dataUrl.slice(5, dataUrl.indexOf(";"));
  const r = await fetch("/api/upload", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await accessToken()}` }, body: JSON.stringify({ contentType, kind }) });
  const j = (await r.json()) as { mode?: string; key?: string; uploadUrl?: string; error?: string };
  if (!r.ok) throw new Error(j.error || "Upload failed");
  if (j.mode !== "s3" || !j.uploadUrl) return null;
  const put = await fetch(j.uploadUrl, { method: "PUT", headers: { "content-type": contentType }, body: await (await fetch(dataUrl)).blob() });
  if (!put.ok) throw new Error(`Upload failed (${put.status})`);
  return `s3:${j.key}`;
}
