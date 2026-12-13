"use client";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { DB, Invoice, Job, ListKey, Lead, Message, Shop } from "./types";
import { confirmationEmail, invoiceVars, newToken, reminderTemplate, render, templatesOf, trackUrl } from "./templates";
import type { Mode, Op } from "./store-types";
import { DAY, uid } from "./format";
import { seedDemo } from "./seed";
import { reminderDecision, scheduleReminders } from "./reminders";
import { balanceOf } from "./metrics";
import { cloudConfigured, loadCloud, persistOps, backend } from "./cloud";

const DEMO_KEY = "p2p.demo.v2";
const SESSION_KEY = "p2p.session";

interface Tx {
  d: DB;
  now: number;
  put<K extends ListKey>(k: K, row: DB[K][number]): void;
  del(k: ListKey, id: string): void;
  putShop(s: Shop): void;
}

interface Toast { id: string; text: string; tone: "ok" | "warn" }

interface Store {
  ready: boolean;
  mode: Mode;
  db: DB | null;
  demoDb: DB | null;
  cloudConfigured: boolean;
  nowMs: () => number;
  toasts: Toast[];
  toast: (text: string, tone?: Toast["tone"]) => void;
  loginDemo: () => void;
  enterCloud: () => Promise<boolean>;
  logout: () => Promise<void>;
  resetDemo: () => void;
  updateShop: (patch: Partial<Shop>) => void;
  addDemoLead: (lead: Omit<Lead, "id" | "created_at" | "status" | "shop_id" | "tracking_token">) => Message | null;
  declineLead: (id: string) => void;
  acceptLead: (id: string, title: string, quote: number) => string | null;
  updateJob: (id: string, patch: Partial<Job>) => void;
  startJob: (id: string) => void;
  startTimer: (id: string) => void;
  stopTimer: (id: string) => void;
  addTime: (jobId: string, hours: number, note: string) => void;
  deleteTime: (id: string) => void;
  addMaterial: (jobId: string, description: string, quantity: number, unitCost: number, extra?: { vendor?: string; receipt_url?: string | null }) => void;
  deleteMaterial: (id: string) => void;
  completeJob: (id: string) => string | null;
  recordPayment: (invoiceId: string, amount: number, method: string) => void;
  advanceClock: (days: number) => number;
  /** Resolves when every queued cloud write has finished (await before navigating away). */
  flush: () => Promise<void>;
  resetClock: () => void;
}

const Ctx = createContext<Store | null>(null);

function loadDemo(): DB {
  try {
    const raw = localStorage.getItem(DEMO_KEY);
    if (raw) {
      const db = JSON.parse(raw) as DB;
      if (db && db.version === 2 && db.shop && Array.isArray(db.messages)) return db;
    }
  } catch { /* fall through to a fresh seed */ }
  const fresh = seedDemo();
  saveDemo(fresh);
  return fresh;
}

function saveDemo(db: DB) {
  try { localStorage.setItem(DEMO_KEY, JSON.stringify(db)); } catch { /* storage full: keep in memory */ }
}

/** Run the reminder scheduler over a draft (same rules as the EventBridge Lambda). */
function runScheduler(tx: Tx): number {
  let sent = 0;
  for (const r of tx.d.reminders) {
    const inv = tx.d.invoices.find((i) => i.id === r.invoice_id);
    const dec = reminderDecision(r, inv, tx.now);
    if (dec === "send") {
      // Render with the shop's current templates at send time.
      const job = tx.d.jobs.find((j) => j.id === inv?.job_id);
      const copy = inv && job ? render(reminderTemplate(r.stage, tx.d.shop), invoiceVars(inv, job.customer_name, job.title, tx.d.shop, trackUrl(job.tracking_token))) : { subject: r.subject, body: r.body };
      tx.put("reminders", { ...r, ...copy, status: "sent", sent_at: r.scheduled_for }); sent++;
    }
    if (dec === "cancel") tx.put("reminders", { ...r, status: "canceled" });
  }
  return sent;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<Mode>(null);
  const [demoDb, setDemoDb] = useState<DB | null>(null);
  const [cloudDb, setCloudDb] = useState<DB | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const demoRef = useRef<DB | null>(null);
  const cloudRef = useRef<DB | null>(null);
  const modeRef = useRef<Mode>(null);
  const queueRef = useRef<Promise<void>>(Promise.resolve());

  const toast = useCallback((text: string, tone: Toast["tone"] = "ok") => {
    const id = uid();
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800);
  }, []);

  const setModeBoth = (m: Mode) => { modeRef.current = m; setMode(m); };

  const commit = useCallback(<T,>(recipe: (tx: Tx) => T, which: "active" | "demo" = "active"): T | null => {
    const cloud = which === "active" && modeRef.current === "cloud";
    const base = cloud ? cloudRef.current : demoRef.current;
    if (!base) return null;
    const d = structuredClone(base);
    const ops: Op[] = [];
    const tx: Tx = {
      d,
      now: Date.now() + d.clock_offset_days * DAY,
      put(k, row) {
        const list = d[k] as { id: string }[];
        const i = list.findIndex((x) => x.id === (row as { id: string }).id);
        if (i >= 0) list[i] = row as { id: string }; else list.push(row as { id: string });
        ops.push({ t: "upsert", table: k, row: row as unknown as Record<string, unknown> });
      },
      del(k, id) {
        (d[k] as { id: string }[]).splice((d[k] as { id: string }[]).findIndex((x) => x.id === id) >>> 0, 1);
        ops.push({ t: "delete", table: k, id });
      },
      putShop(s) { d.shop = s; ops.push({ t: "upsert", table: "shops", row: s as unknown as Record<string, unknown> }); },
    };
    const out = recipe(tx);
    if (cloud) {
      cloudRef.current = d; setCloudDb(d);
      // Serialize writes across commits so parents always land before children.
      queueRef.current = queueRef.current.then(() => persistOps(ops)).catch((e: Error) => toast(`Couldn't save to the cloud: ${e.message}`, "warn"));
    } else {
      demoRef.current = d; setDemoDb(d); saveDemo(d);
    }
    return out;
  }, [toast]);

  useEffect(() => {
    const demo = loadDemo();
    demoRef.current = demo; setDemoDb(demo);
    commit((tx) => runScheduler(tx), "demo");
    const s = localStorage.getItem(SESSION_KEY) as Mode;
    if (s === "demo") { setModeBoth("demo"); setReady(true); return; }
    if (s === "cloud" && cloudConfigured) {
      loadCloud().then((db) => { if (db) { cloudRef.current = db; setCloudDb(db); setModeBoth("cloud"); } }).catch(() => {}).finally(() => setReady(true));
      return;
    }
    setReady(true);
  }, [commit]);

  const db = mode === "cloud" ? cloudDb : mode === "demo" ? demoDb : null;

  const store = useMemo<Store>(() => {
    const ctxFor = (d: DB, job: Job) => ({ customerName: job.customer_name, jobTitle: job.title, shop: d.shop, trackingUrl: trackUrl(job.tracking_token) });
    return {
      ready, mode, db, demoDb, cloudConfigured, toasts, toast,
      nowMs: () => Date.now() + ((mode === "demo" ? demoRef.current?.clock_offset_days : 0) ?? 0) * DAY,
      loginDemo() { localStorage.setItem(SESSION_KEY, "demo"); setModeBoth("demo"); },
      async enterCloud() {
        const loaded = await loadCloud();
        if (!loaded) return false;
        cloudRef.current = loaded; setCloudDb(loaded);
        localStorage.setItem(SESSION_KEY, "cloud"); setModeBoth("cloud");
        return true;
      },
      async logout() {
        if (modeRef.current === "cloud") { try { await backend().auth.signOut(); } catch { /* ignore */ } }
        localStorage.removeItem(SESSION_KEY); setModeBoth(null);
      },
      resetDemo() {
        const fresh = seedDemo(); demoRef.current = fresh; setDemoDb(fresh); saveDemo(fresh); toast("Demo data reset");
      },
      updateShop(patch) { commit((tx) => tx.putShop({ ...tx.d.shop, ...patch })); },
      addDemoLead(lead) {
        return commit((tx) => {
          const id = uid(), tracking_token = newToken(), at = new Date(tx.now).toISOString();
          tx.put("leads", { ...lead, id, shop_id: tx.d.shop.id, status: "new", tracking_token, created_at: at });
          const em = confirmationEmail({ shop: tx.d.shop, customerName: lead.customer_name, contact: lead.customer_contact, note: lead.note, low: lead.estimate_low, high: lead.estimate_high, trackingUrl: trackUrl(tracking_token) });
          const msg: Message = { id: uid(), shop_id: tx.d.shop.id, lead_id: id, job_id: null, invoice_id: null, kind: "confirmation", to_name: lead.customer_name, to_contact: lead.customer_contact, ...em, tracking_token, status: "sent", channel: "email-preview", sent_at: at };
          tx.put("messages", msg);
          return msg;
        }, "demo");
      },
      declineLead(id) { commit((tx) => { const l = tx.d.leads.find((x) => x.id === id); if (l) tx.put("leads", { ...l, status: "declined" }); }); },
      acceptLead(id, title, quote) {
        return commit((tx) => {
          const l = tx.d.leads.find((x) => x.id === id);
          if (!l) return null;
          const job: Job = { id: uid(), shop_id: tx.d.shop.id, lead_id: l.id, title, customer_name: l.customer_name, customer_contact: l.customer_contact, photo_url: l.photo_url, notes: l.note, quote_amount: quote, status: "quoted", timer_started_at: null, started_at: null, completed_at: null, tracking_token: l.tracking_token || newToken(), created_at: new Date(tx.now).toISOString() };
          tx.put("leads", { ...l, status: "accepted" });
          tx.put("jobs", job);
          return job.id;
        });
      },
      updateJob(id, patch) { commit((tx) => { const j = tx.d.jobs.find((x) => x.id === id); if (j) tx.put("jobs", { ...j, ...patch }); }); },
      startJob(id) {
        commit((tx) => { const j = tx.d.jobs.find((x) => x.id === id); if (j) tx.put("jobs", { ...j, status: "in_progress", started_at: new Date(tx.now).toISOString(), timer_started_at: new Date().toISOString() }); });
        toast("Work started — timer running");
      },
      startTimer(id) { commit((tx) => { const j = tx.d.jobs.find((x) => x.id === id); if (j && !j.timer_started_at) tx.put("jobs", { ...j, status: j.status === "quoted" ? "in_progress" : j.status, started_at: j.started_at ?? new Date(tx.now).toISOString(), timer_started_at: new Date().toISOString() }); }); },
      stopTimer(id) {
        commit((tx) => {
          const j = tx.d.jobs.find((x) => x.id === id);
          if (!j || !j.timer_started_at) return;
          const h = Math.max(0.01, (Date.now() - Date.parse(j.timer_started_at)) / 3_600_000);
          tx.put("jobs", { ...j, timer_started_at: null });
          tx.put("time_entries", { id: uid(), job_id: id, hours: Math.round(h * 100) / 100, note: "Timer session", source: "timer", created_at: new Date(tx.now).toISOString() });
        });
      },
      addTime(jobId, hours, note) { commit((tx) => tx.put("time_entries", { id: uid(), job_id: jobId, hours, note: note || "Logged hours", source: "manual", created_at: new Date(tx.now).toISOString() })); },
      deleteTime(id) { commit((tx) => tx.del("time_entries", id)); },
      addMaterial(jobId, description, quantity, unitCost, extra) { commit((tx) => tx.put("materials", { id: uid(), job_id: jobId, description, quantity, unit_cost: unitCost, vendor: extra?.vendor ?? "", receipt_url: extra?.receipt_url ?? null, created_at: new Date(tx.now).toISOString() })); },
      deleteMaterial(id) { commit((tx) => tx.del("materials", id)); },
      completeJob(id) {
        const invId = commit((tx) => {
          const j = tx.d.jobs.find((x) => x.id === id);
          if (!j) return null;
          if (j.timer_started_at) {
            const h = Math.max(0.01, (Date.now() - Date.parse(j.timer_started_at)) / 3_600_000);
            tx.put("time_entries", { id: uid(), job_id: id, hours: Math.round(h * 100) / 100, note: "Timer session", source: "timer", created_at: new Date(tx.now).toISOString() });
          }
          const nowIso = new Date(tx.now).toISOString();
          tx.put("jobs", { ...j, status: "complete", completed_at: nowIso, timer_started_at: null });
          const next = 1041 + tx.d.invoices.length + Math.floor(Math.random() * 3);
          const inv: Invoice = { id: uid(), job_id: id, number: `INV-${next}`, amount: j.quote_amount, issued_at: nowIso, due_at: nowIso, status: "unpaid", paid_at: null };
          tx.put("invoices", inv);
          for (const r of scheduleReminders(inv, ctxFor(tx.d, j))) tx.put("reminders", r);
          return inv.id;
        });
        if (invId) toast("Invoice created · 3/7/14-day reminders scheduled");
        return invId;
      },
      recordPayment(invoiceId, amount, method) {
        let thanked = false;
        commit((tx) => {
          const inv = tx.d.invoices.find((i) => i.id === invoiceId);
          if (!inv || amount <= 0) return;
          const nowIso = new Date(tx.now).toISOString();
          tx.put("payments", { id: uid(), invoice_id: inv.id, amount, method, received_at: nowIso });
          if (balanceOf(tx.d, inv) <= 0.009) {
            tx.put("invoices", { ...inv, status: "paid", paid_at: nowIso });
            const j = tx.d.jobs.find((x) => x.id === inv.job_id);
            if (j) tx.put("jobs", { ...j, status: "paid" });
            for (const r of tx.d.reminders.filter((r) => r.invoice_id === inv.id && r.status === "scheduled")) tx.put("reminders", { ...r, status: "canceled" });
            const tpl = templatesOf(tx.d.shop).thanks;
            if (j && tpl.enabled) {
              const ty = render(tpl, invoiceVars(inv, j.customer_name, j.title, tx.d.shop, trackUrl(j.tracking_token)));
              tx.put("messages", { id: uid(), shop_id: tx.d.shop.id, lead_id: j.lead_id, job_id: j.id, invoice_id: inv.id, kind: "thank_you", to_name: j.customer_name, to_contact: j.customer_contact, ...ty, tracking_token: j.tracking_token, status: "sent", channel: "email-preview", sent_at: nowIso });
              thanked = true;
            }
          }
        });
        toast(thanked ? "Payment recorded · Thank-you email sent" : "Payment recorded");
      },
      advanceClock(days) {
        const sent = commit((tx) => { tx.d.clock_offset_days += days; tx.now += days * DAY; return runScheduler(tx); }, "demo") ?? 0;
        toast(sent ? `Demo Clock +${days}d · ${sent} reminder${sent > 1 ? "s" : ""} sent` : `Demo Clock +${days}d · no reminders due`);
        return sent;
      },
      flush: () => queueRef.current,
      resetClock() { commit((tx) => { tx.d.clock_offset_days = 0; }, "demo"); toast("Demo Clock reset to today"); },
    };
  }, [ready, mode, db, demoDb, toasts, toast, commit]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore must be used inside <StoreProvider>");
  return s;
}

/** Re-render on an interval (for running timers). */
export function useTick(ms = 1000): number {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => { const i = setInterval(() => setT(Date.now()), ms); return () => clearInterval(i); }, [ms]);
  return t;
}
