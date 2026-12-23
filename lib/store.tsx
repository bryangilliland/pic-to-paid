"use client";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { DB, Draft, IntakeTag, Invoice, Job, ListKey, Lead, Message, PartsLine, Shop } from "./types";
import { confirmationEmail, dayBeforeEmail, invoiceDraftEmail, invoiceVars, newToken, quoteDraftEmail, reminderTemplate, render, reviewAskEmail, templatesOf, trackUrl } from "./templates";
import type { Mode, Op } from "./store-types";
import { DAY, uid } from "./format";
import { seedDemo } from "./seed";
import { reminderDecision, scheduleReminders } from "./reminders";
import { balanceOf } from "./metrics";
import { cloudConfigured, loadCloud, persistOps, backend } from "./cloud";
import { classifyIntake } from "./intake";
import { draftPartsList } from "./parts";
import { DEFAULT_DURATION_MIN, formatWhen, visitDayLabel } from "./schedule";
import { hydrateDb } from "./hydrate";
import { rateCardEstimate } from "./estimator";

const DEMO_KEY = "p2p.demo.v3";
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
  addDemoLead: (lead: Omit<Lead, "id" | "created_at" | "status" | "shop_id" | "tracking_token" | "intake_tag" | "intake_source"> & { intake_tag?: IntakeTag }) => { tracking_token: string; message: Message | null } | null;
  addOwnerLead: (lead: { customer_name: string; customer_contact: string; note: string; intake_tag?: IntakeTag }) => string | null;
  tagLead: (id: string, tag: IntakeTag) => void;
  declineLead: (id: string) => void;
  acceptLead: (id: string, title: string, quote: number) => string | null;
  updateJob: (id: string, patch: Partial<Job>) => void;
  scheduleJob: (id: string, scheduledAt: string | null, durationMinutes?: number) => void;
  draftJobParts: (id: string) => PartsLine[] | null;
  updatePartsLine: (jobId: string, lineId: string, patch: Partial<PartsLine>) => void;
  startJob: (id: string) => void;
  startTimer: (id: string) => void;
  stopTimer: (id: string) => void;
  addTime: (jobId: string, hours: number, note: string) => void;
  deleteTime: (id: string) => void;
  addMaterial: (jobId: string, description: string, quantity: number, unitCost: number, extra?: { vendor?: string; receipt_url?: string | null }) => void;
  deleteMaterial: (id: string) => void;
  completeJob: (id: string) => string | null;
  recordPayment: (invoiceId: string, amount: number, method: string) => void;
  approveDraft: (id: string) => void;
  discardDraft: (id: string) => void;
  updateDraft: (id: string, patch: Partial<Pick<Draft, "subject" | "body">>) => void;
  advanceClock: (days: number) => number;
  /** Resolves when every queued cloud write has finished (await before navigating away). */
  flush: () => Promise<void>;
  resetClock: () => void;
}

const Ctx = createContext<Store | null>(null);

function loadDemo(): DB {
  try {
    const raw = localStorage.getItem(DEMO_KEY) ?? localStorage.getItem("p2p.demo.v2");
    if (raw) {
      const db = JSON.parse(raw) as DB;
      if (db && db.shop && Array.isArray(db.messages) && db.version === 3 && Array.isArray(db.drafts)) return hydrateDb(db);
    }
  } catch { /* fall through to a fresh seed */ }
  const fresh = seedDemo();
  saveDemo(fresh);
  return fresh;
}

function saveDemo(db: DB) {
  try { localStorage.setItem(DEMO_KEY, JSON.stringify(db)); } catch { /* storage full: keep in memory */ }
}

/** Keep pending visit reminders aligned with today / tomorrow / the named date. */
function refreshDayBeforeDrafts(tx: Tx) {
  for (const d of tx.d.drafts) {
    if (d.kind !== "day_before" || d.status !== "pending" || !d.job_id) continue;
    const job = tx.d.jobs.find((j) => j.id === d.job_id);
    if (!job?.scheduled_at) continue;
    const em = dayBeforeEmail({ shop: tx.d.shop, customerName: job.customer_name, jobTitle: job.title, when: formatWhen(job.scheduled_at), dayLabel: visitDayLabel(job.scheduled_at, tx.now), trackingUrl: trackUrl(job.tracking_token) });
    if (em.subject !== d.subject || em.body !== d.body) tx.put("drafts", { ...d, ...em });
  }
}

/** Run the reminder scheduler over a draft (same rules as the EventBridge Lambda). Day-before notes stay drafts. */
function runScheduler(tx: Tx): number {
  refreshDayBeforeDrafts(tx);
  let sent = 0;
  for (const r of tx.d.reminders) {
    const inv = tx.d.invoices.find((i) => i.id === r.invoice_id);
    const dec = reminderDecision(r, inv, tx.now);
    if (dec === "send") {
      const job = tx.d.jobs.find((j) => j.id === inv?.job_id);
      const copy = inv && job ? render(reminderTemplate(r.stage, tx.d.shop), invoiceVars(inv, job.customer_name, job.title, tx.d.shop, trackUrl(job.tracking_token))) : { subject: r.subject, body: r.body };
      tx.put("reminders", { ...r, ...copy, status: "sent", sent_at: r.scheduled_for }); sent++;
    }
    if (dec === "cancel") tx.put("reminders", { ...r, status: "canceled" });
  }
  return sent;
}

function putDraft(tx: Tx, draft: Draft) {
  const existing = tx.d.drafts.find((d) => d.kind === draft.kind && d.status === "pending" && d.job_id === draft.job_id && d.invoice_id === draft.invoice_id);
  if (existing) tx.put("drafts", { ...existing, subject: draft.subject, body: draft.body, to_name: draft.to_name, to_contact: draft.to_contact });
  else tx.put("drafts", draft);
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
          const intake_tag = lead.intake_tag ?? classifyIntake(lead.note);
          const id = uid(), tracking_token = newToken(), at = new Date(tx.now).toISOString();
          tx.put("leads", { ...lead, id, shop_id: tx.d.shop.id, status: "new", tracking_token, intake_tag, intake_source: "customer", created_at: at });
          if (intake_tag === "spam") return { tracking_token, message: null };
          const em = confirmationEmail({ shop: tx.d.shop, customerName: lead.customer_name, contact: lead.customer_contact, note: lead.note, low: lead.estimate_low, high: lead.estimate_high, trackingUrl: trackUrl(tracking_token) });
          const msg: Message = { id: uid(), shop_id: tx.d.shop.id, lead_id: id, job_id: null, invoice_id: null, kind: "confirmation", to_name: lead.customer_name, to_contact: lead.customer_contact, ...em, tracking_token, status: "sent", channel: "email-preview", sent_at: at };
          tx.put("messages", msg);
          return { tracking_token, message: msg };
        }, "demo");
      },
      addOwnerLead(lead) {
        return commit((tx) => {
          const intake_tag = lead.intake_tag ?? classifyIntake(lead.note);
          const est = intake_tag === "spam" ? null : rateCardEstimate(tx.d.shop, lead.note, false);
          const id = uid(), tracking_token = newToken(), at = new Date(tx.now).toISOString();
          tx.put("leads", {
            id, shop_id: tx.d.shop.id, customer_name: lead.customer_name, customer_contact: lead.customer_contact, note: lead.note,
            photo_url: null, estimate_low: est?.low ?? 0, estimate_high: est?.high ?? 0, estimate: est, status: "new", tracking_token,
            intake_tag, intake_source: "owner", created_at: at,
          });
          return id;
        });
      },
      tagLead(id, tag) { commit((tx) => { const l = tx.d.leads.find((x) => x.id === id); if (l) tx.put("leads", { ...l, intake_tag: tag }); }); },
      declineLead(id) { commit((tx) => { const l = tx.d.leads.find((x) => x.id === id); if (l) tx.put("leads", { ...l, status: "declined" }); }); },
      acceptLead(id, title, quote) {
        return commit((tx) => {
          const l = tx.d.leads.find((x) => x.id === id);
          if (!l) return null;
          const job: Job = {
            id: uid(), shop_id: tx.d.shop.id, lead_id: l.id, title, customer_name: l.customer_name, customer_contact: l.customer_contact,
            photo_url: l.photo_url, notes: l.note, quote_amount: quote, status: "quoted", timer_started_at: null, started_at: null, completed_at: null,
            tracking_token: l.tracking_token || newToken(), scheduled_at: null, duration_minutes: DEFAULT_DURATION_MIN, parts_list: null,
            created_at: new Date(tx.now).toISOString(),
          };
          job.parts_list = draftPartsList(tx.d, job, l);
          tx.put("leads", { ...l, status: "accepted" });
          tx.put("jobs", job);
          const em = quoteDraftEmail({ shop: tx.d.shop, customerName: job.customer_name, jobTitle: job.title, amount: job.quote_amount, trackingUrl: trackUrl(job.tracking_token) });
          putDraft(tx, { id: uid(), shop_id: tx.d.shop.id, lead_id: l.id, job_id: job.id, invoice_id: null, kind: "quote", to_name: job.customer_name, to_contact: job.customer_contact, ...em, tracking_token: job.tracking_token, status: "pending", created_at: job.created_at, decided_at: null });
          return job.id;
        });
      },
      updateJob(id, patch) { commit((tx) => { const j = tx.d.jobs.find((x) => x.id === id); if (j) tx.put("jobs", { ...j, ...patch }); }); },
      scheduleJob(id, scheduledAt, durationMinutes) {
        commit((tx) => {
          const j = tx.d.jobs.find((x) => x.id === id);
          if (!j) return;
          const next = { ...j, scheduled_at: scheduledAt, duration_minutes: durationMinutes && durationMinutes > 0 ? durationMinutes : (j.duration_minutes || DEFAULT_DURATION_MIN) };
          tx.put("jobs", next);
          if (scheduledAt) {
            const em = dayBeforeEmail({ shop: tx.d.shop, customerName: next.customer_name, jobTitle: next.title, when: formatWhen(scheduledAt), dayLabel: visitDayLabel(scheduledAt, tx.now), trackingUrl: trackUrl(next.tracking_token) });
            putDraft(tx, { id: uid(), shop_id: tx.d.shop.id, lead_id: next.lead_id, job_id: next.id, invoice_id: null, kind: "day_before", to_name: next.customer_name, to_contact: next.customer_contact, ...em, tracking_token: next.tracking_token, status: "pending", created_at: new Date(tx.now).toISOString(), decided_at: null });
          }
        });
        toast(scheduledAt ? "Visit scheduled · day-before reminder saved as a draft" : "Visit removed from the schedule");
      },
      draftJobParts(id) {
        return commit((tx) => {
          const j = tx.d.jobs.find((x) => x.id === id);
          if (!j) return null;
          const lead = j.lead_id ? tx.d.leads.find((l) => l.id === j.lead_id) : null;
          const parts = draftPartsList(tx.d, j, lead);
          tx.put("jobs", { ...j, parts_list: parts });
          return parts;
        });
      },
      updatePartsLine(jobId, lineId, patch) {
        commit((tx) => {
          const j = tx.d.jobs.find((x) => x.id === jobId);
          if (!j?.parts_list) return;
          tx.put("jobs", { ...j, parts_list: j.parts_list.map((l) => l.id === lineId ? { ...l, ...patch, source: patch.unit_price != null ? "owner" : l.source, source_note: patch.unit_price != null ? "Owner-entered price" : l.source_note } : l) });
        });
      },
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
          const em = invoiceDraftEmail({ shop: tx.d.shop, customerName: j.customer_name, jobTitle: j.title, amount: inv.amount, invoiceNumber: inv.number, trackingUrl: trackUrl(j.tracking_token) });
          putDraft(tx, { id: uid(), shop_id: tx.d.shop.id, lead_id: j.lead_id, job_id: j.id, invoice_id: inv.id, kind: "invoice", to_name: j.customer_name, to_contact: j.customer_contact, ...em, tracking_token: j.tracking_token, status: "pending", created_at: nowIso, decided_at: null });
          return inv.id;
        });
        if (invId) toast("Invoice created · send waits for your approval · 3/7/14-day reminders scheduled");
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
            if (j) {
              const em = reviewAskEmail({ shop: tx.d.shop, customerName: j.customer_name, jobTitle: j.title });
              putDraft(tx, { id: uid(), shop_id: tx.d.shop.id, lead_id: j.lead_id, job_id: j.id, invoice_id: inv.id, kind: "review_ask", to_name: j.customer_name, to_contact: j.customer_contact, ...em, tracking_token: j.tracking_token, status: "pending", created_at: nowIso, decided_at: null });
            }
          }
        });
        toast(thanked ? "Payment recorded · Thank-you email sent · review ask waiting for approval" : "Payment recorded");
      },
      approveDraft(id) {
        commit((tx) => {
          const d = tx.d.drafts.find((x) => x.id === id);
          if (!d || d.status !== "pending") return;
          const nowIso = new Date(tx.now).toISOString();
          tx.put("drafts", { ...d, status: "approved", decided_at: nowIso });
          tx.put("messages", { id: uid(), shop_id: d.shop_id, lead_id: d.lead_id, job_id: d.job_id, invoice_id: d.invoice_id, kind: d.kind, to_name: d.to_name, to_contact: d.to_contact, subject: d.subject, body: d.body, tracking_token: d.tracking_token, status: "sent", channel: "email-preview", sent_at: nowIso });
        });
        toast("Approved · logged as a preview. Nothing was emailed.");
      },
      discardDraft(id) {
        commit((tx) => {
          const d = tx.d.drafts.find((x) => x.id === id);
          if (d) tx.put("drafts", { ...d, status: "discarded", decided_at: new Date(tx.now).toISOString() });
        });
        toast("Draft discarded");
      },
      updateDraft(id, patch) {
        commit((tx) => { const d = tx.d.drafts.find((x) => x.id === id); if (d && d.status === "pending") tx.put("drafts", { ...d, ...patch }); });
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
