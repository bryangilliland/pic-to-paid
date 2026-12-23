"use client";
import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import type { DB, Invoice, Job } from "./types";
import { balanceOf, paidOn } from "./metrics";
import { longDate, usd } from "./format";
import { trackUrl } from "./templates";
import type { TrackerView } from "./tracker";

export interface InvoiceDoc {
  shop: { name: string; tagline: string; trade: string; city: string; phone: string; email: string; logo_url: string | null; brand_color: string };
  number: string;
  issued_at: string;
  status: "unpaid" | "paid";
  paid_at: string | null;
  amount: number;
  paid: number;
  customerName: string;
  customerContact: string;
  jobTitle: string;
  notes: string;
  lines: { description: string; detail?: string; qty: number; unit: number }[];
  trackingUrl: string;
  paymentLink: string;
}

/** Invoice as the owner sees it (full contact details). */
export function invoiceDocFromDb(db: DB, inv: Invoice, job: Job, origin: string): InvoiceDoc {
  const s = db.shop;
  return {
    shop: { name: s.name, tagline: s.tagline, trade: s.trade, city: s.city, phone: s.phone, email: s.email, logo_url: s.logo_url, brand_color: s.brand_color },
    number: inv.number, issued_at: inv.issued_at, status: inv.status, paid_at: inv.paid_at, amount: Number(inv.amount), paid: paidOn(db, inv),
    customerName: job.customer_name, customerContact: job.customer_contact, jobTitle: job.title, notes: job.notes,
    lines: [{ description: job.title, detail: "Labor, materials & service as quoted", qty: 1, unit: Number(inv.amount) }],
    trackingUrl: trackUrl(job.tracking_token, origin),
    paymentLink: s.payment_link ?? "",
  };
}

/** Invoice as the customer sees it on /track/[token] (no contact details beyond their name). */
export function invoiceDocFromTracker(v: TrackerView, token: string, origin: string): InvoiceDoc | null {
  if (!v.invoice) return null;
  return {
    shop: { name: v.shop.name, tagline: v.shop.tagline, trade: v.shop.trade, city: v.shop.city, phone: v.shop.phone, email: v.shop.email, logo_url: v.shop.logo_url, brand_color: v.shop.brand_color },
    number: v.invoice.number, issued_at: v.invoice.issued_at, status: v.invoice.status, paid_at: v.invoice.paid_at, amount: v.invoice.amount, paid: v.invoice.paid,
    customerName: v.customer_name, customerContact: "", jobTitle: v.title, notes: v.note,
    lines: [{ description: v.title, detail: "Labor, materials & service as quoted", qty: 1, unit: v.invoice.amount }],
    trackingUrl: trackUrl(token, origin),
    paymentLink: v.payment_link ?? "",
  };
}

const hex = (c: string): [number, number, number] => {
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim());
  const n = parseInt(m ? m[1] : "c85a28", 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** Logo as a data URL (signed S3 URLs are fetched and inlined). Null means "use the monogram". */
async function logoData(src: string | null): Promise<{ data: string; w: number; h: number } | null> {
  if (!src) return null;
  try {
    let url = src;
    if (src.startsWith("s3:")) {
      const { accessToken } = await import("./cloud");
      const r = await fetch("/api/photo-url", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await accessToken()}` }, body: JSON.stringify({ photo: src }) });
      url = ((await r.json()) as { url?: string }).url ?? "";
      if (!url) return null;
    }
    // no-store: never reuse a cached non-CORS copy of the image the page already displayed.
    const res = await fetch(url, { cache: "no-store", mode: url.startsWith("data:") ? undefined : "cors" });
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = rej; fr.readAsDataURL(blob); });
    // Re-encode through a canvas so every format becomes a PNG jsPDF can embed.
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = dataUrl; });
    const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext("2d")!.drawImage(img, 0, 0);
    return { data: c.toDataURL("image/png"), w: img.naturalWidth, h: img.naturalHeight };
  } catch { return null; }
}

/** Build a letter-size, print-ready invoice PDF entirely in the browser. */
export async function buildInvoicePdf(d: InvoiceDoc): Promise<Blob> {
  const doc = new jsPDF({ unit: "pt", format: "letter", compress: false });
  doc.setProperties({ title: `Invoice ${d.number} · ${d.shop.name}`, author: d.shop.name, creator: "Pic-to-Paid" });
  const W = 612, M = 48, R = W - M;
  const [r, g, b] = hex(d.shop.brand_color);
  const NAVY: [number, number, number] = [19, 34, 56], MUTED: [number, number, number] = [93, 102, 118], LINE: [number, number, number] = [227, 221, 208];
  const text = (s: string, x: number, y: number, o: { size?: number; bold?: boolean; color?: [number, number, number]; align?: "left" | "right" | "center"; max?: number } = {}) => {
    doc.setFont("helvetica", o.bold ? "bold" : "normal"); doc.setFontSize(o.size ?? 10); doc.setTextColor(...(o.color ?? NAVY));
    if (o.max) { const lines = doc.splitTextToSize(s, o.max) as string[]; doc.text(lines, x, y, { align: o.align }); return lines.length; }
    doc.text(s, x, y, { align: o.align }); return 1;
  };

  // Header band in the shop's brand color
  doc.setFillColor(r, g, b); doc.rect(0, 0, W, 112, "F");
  const logo = await logoData(d.shop.logo_url);
  doc.setFillColor(255, 255, 255); doc.roundedRect(M, 28, 56, 56, 10, 10, "F");
  if (logo) {
    const k = Math.min(48 / logo.w, 48 / logo.h);
    try { doc.addImage(logo.data, "PNG", M + 28 - (logo.w * k) / 2, 56 - (logo.h * k) / 2, logo.w * k, logo.h * k); } catch { /* monogram below */ }
  }
  if (!logo) {
    const initials = d.shop.name.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w[0] ?? "")).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "P";
    text(initials, M + 28, 63, { size: 22, bold: true, color: [r, g, b], align: "center" });
  }
  text(d.shop.name, M + 70, 52, { size: 19, bold: true, color: [255, 255, 255], max: 300 });
  text(d.shop.tagline || d.shop.trade, M + 70, 68, { size: 8.5, color: [255, 255, 255], max: 300 });
  text([d.shop.trade, d.shop.city].filter(Boolean).join(" · "), M + 70, 90, { size: 8.5, color: [255, 255, 255], max: 300 });
  text("INVOICE", R, 54, { size: 26, bold: true, color: [255, 255, 255], align: "right" });
  text(d.number, R, 74, { size: 12, color: [255, 255, 255], align: "right" });

  // Meta + status
  let y = 148;
  text("FROM", M, y, { size: 8, bold: true, color: MUTED });
  text(d.shop.name, M, y + 15, { size: 11, bold: true });
  let fy = y + 29;
  for (const ln of [d.shop.city, d.shop.phone, d.shop.email]) if (ln) { text(ln, M, fy, { size: 9.5, color: MUTED }); fy += 13; }
  text("BILL TO", 230, y, { size: 8, bold: true, color: MUTED });
  text(d.customerName || "Customer", 230, y + 15, { size: 11, bold: true, max: 170 });
  if (d.customerContact) text(d.customerContact, 230, y + 29, { size: 9.5, color: MUTED, max: 170 });
  const paid = d.status === "paid";
  const sx = R - 150;
  text("ISSUED", sx, y, { size: 8, bold: true, color: MUTED }); text(longDate(d.issued_at), R, y, { size: 9.5, align: "right" });
  text("STATUS", sx, y + 18, { size: 8, bold: true, color: MUTED });
  const label = paid ? "PAID" : "DUE";
  doc.setFillColor(...(paid ? ([47, 107, 79] as const) : ([r, g, b] as const))); doc.roundedRect(R - 52, y + 6, 52, 18, 9, 9, "F");
  text(label, R - 26, y + 18.5, { size: 9.5, bold: true, color: [255, 255, 255], align: "center" });
  if (paid && d.paid_at) { text("PAID ON", sx, y + 38, { size: 8, bold: true, color: MUTED }); text(longDate(d.paid_at), R, y + 38, { size: 9.5, align: "right" }); }

  // Job
  y = Math.max(fy, y + 56) + 20;
  doc.setDrawColor(...LINE); doc.setLineWidth(0.8); doc.line(M, y - 8, R, y - 8);
  text("JOB", M, y + 6, { size: 8, bold: true, color: MUTED });
  text(d.jobTitle, M, y + 22, { size: 12.5, bold: true, max: R - M });
  if (d.notes) { const n = text(`“${d.notes.slice(0, 280)}”`, M, y + 40, { size: 9.5, color: MUTED, max: R - M }); y += (n - 1) * 12; }
  y += 66;

  // Table
  doc.setFillColor(246, 244, 239); doc.rect(M, y, R - M, 24, "F");
  doc.setFillColor(r, g, b); doc.rect(M, y, 3, 24, "F");
  text("DESCRIPTION", M + 12, y + 15.5, { size: 8, bold: true, color: MUTED });
  text("QTY", 372, y + 15.5, { size: 8, bold: true, color: MUTED, align: "right" });
  text("UNIT", 456, y + 15.5, { size: 8, bold: true, color: MUTED, align: "right" });
  text("AMOUNT", R - 8, y + 15.5, { size: 8, bold: true, color: MUTED, align: "right" });
  y += 24;
  for (const l of d.lines) {
    text(l.description, M + 12, y + 20, { size: 10.5, bold: true, max: 290 });
    if (l.detail) text(l.detail, M + 12, y + 34, { size: 8.5, color: MUTED, max: 290 });
    text(String(l.qty), 372, y + 20, { size: 10.5, align: "right" });
    text(usd(l.unit, true), 456, y + 20, { size: 10.5, align: "right" });
    text(usd(l.qty * l.unit, true), R - 8, y + 20, { size: 10.5, bold: true, align: "right" });
    y += 46; doc.setDrawColor(...LINE); doc.line(M, y, R, y);
  }
  // Totals
  y += 22;
  const balance = Math.max(0, Math.round((d.amount - d.paid) * 100) / 100);
  text("Subtotal", 400, y, { size: 10, color: MUTED }); text(usd(d.amount, true), R - 8, y, { size: 10, align: "right" });
  if (d.paid > 0) { y += 17; text("Payments received", 400, y, { size: 10, color: MUTED }); text(`-${usd(d.paid, true)}`, R - 8, y, { size: 10, align: "right" }); }
  y += 14;
  doc.setFillColor(r, g, b); doc.roundedRect(372, y, R - 372, 40, 6, 6, "F");
  text(paid || balance === 0 ? "TOTAL PAID" : "BALANCE DUE", 386, y + 24.5, { size: 9.5, bold: true, color: [255, 255, 255] });
  text(paid || balance === 0 ? `${usd(d.amount, true)}` : usd(balance, true), R - 12, y + 26, { size: 17, bold: true, color: [255, 255, 255], align: "right" });
  y += 56;
  if (paid || balance === 0) text("$0.00 balance. Paid in Full. Thank you!", R, y, { size: 10, bold: true, color: [47, 107, 79], align: "right" });

  // Footer: payment note + tracking link + QR
  const fyTop = 672;
  doc.setDrawColor(...LINE); doc.line(M, fyTop, R, fyTop);
  let qr: string | null = null;
  try { qr = await QRCode.toDataURL(d.trackingUrl, { margin: 1, width: 240, errorCorrectionLevel: "M", color: { dark: "#132238", light: "#ffffff" } }); } catch { qr = null; }
  if (qr) doc.addImage(qr, "PNG", R - 70, fyTop + 12, 70, 70);
  text("PAYMENT", M, fyTop + 24, { size: 8, bold: true, color: MUTED });
  const payLine = paid
    ? "Payment received. Thank you for your business."
    : d.paymentLink
      ? `Pay online: ${d.paymentLink}`
      : "Payment link: ask the shop for a pay link, or pay by card, Zelle, check, or cash.";
  text(payLine, M, fyTop + 38, { size: 9.5, max: R - M - 90 });
  text("TRACK YOUR JOB LIVE", M, fyTop + 60, { size: 8, bold: true, color: MUTED });
  doc.setTextColor(r, g, b); doc.setFont("helvetica", "normal"); doc.setFontSize(8.5);
  doc.textWithLink(d.trackingUrl, M, fyTop + 73, { url: d.trackingUrl, maxWidth: R - M - 90 });
  text(`${d.shop.name} · ${[d.shop.phone, d.shop.email].filter(Boolean).join(" · ")}`, W / 2, 760, { size: 8, color: MUTED, align: "center" });
  return doc.output("blob");
}
