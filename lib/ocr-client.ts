"use client";
import { parseReceiptText, type ReceiptData } from "./receipt";

/** On-device OCR fallback (tesseract.js, self-hosted worker/core/language data under /tesseract). */
export async function ocrInBrowser(image: string, onProgress?: (p: number) => void): Promise<{ data: ReceiptData; text: string }> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, {
    workerPath: "/tesseract/worker.min.js",
    corePath: "/tesseract/core",
    langPath: "/tesseract/lang",
    gzip: true,
    logger: (m: { status: string; progress: number }) => { if (m.status === "recognizing text") onProgress?.(m.progress); },
  });
  try {
    const { data } = await worker.recognize(image);
    return { data: parseReceiptText(data.text), text: data.text };
  } finally { await worker.terminate(); }
}
