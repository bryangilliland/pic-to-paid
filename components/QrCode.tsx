"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Modal } from "./ui";

export function QrSvg({ value, className = "w-48" }: { value: string; className?: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    QRCode.toString(value, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#132238", light: "#ffffff" } }).then(setSvg).catch(() => setSvg(""));
  }, [value]);
  return <div className={`${className} aspect-square [&>svg]:h-full [&>svg]:w-full`} aria-label={`QR code for ${value}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function useShopUrl(slug: string) {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  return `${origin}/s/${slug}`;
}

export function QrModal({ open, onClose, slug, shopName }: { open: boolean; onClose: () => void; slug: string; shopName: string }) {
  const url = useShopUrl(slug);
  const [copied, setCopied] = useState(false);
  return (
    <Modal open={open} onClose={onClose} title="Your Pic-to-Quote link">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="rounded-2xl border border-line bg-white p-4"><QrSvg value={url} className="w-52" /></div>
        <p className="text-sm text-muted">Print it on invoices and truck magnets, or text the link. Customers snap a photo and get a ballpark from <b className="text-navy">{shopName}</b>.</p>
        <code className="w-full break-all rounded-lg bg-cream px-3 py-2 text-xs">{url}</code>
        <div className="flex flex-wrap justify-center gap-2">
          <button className="btn-navy" onClick={() => { navigator.clipboard?.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {}); }}>{copied ? "Copied ✓" : "Copy link"}</button>
          <a className="btn-ghost" href={`/s/${slug}`} target="_blank" rel="noreferrer">Open customer page ↗</a>
          <button className="btn-ghost" onClick={() => window.print()}>Print</button>
        </div>
      </div>
    </Modal>
  );
}
