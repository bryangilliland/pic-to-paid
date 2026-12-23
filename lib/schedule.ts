import type { Job } from "./types";

export const DEFAULT_DURATION_MIN = 120;

export function jobWindow(job: Pick<Job, "scheduled_at" | "duration_minutes">): { start: number; end: number } | null {
  if (!job.scheduled_at) return null;
  const start = Date.parse(job.scheduled_at);
  if (!Number.isFinite(start)) return null;
  const mins = job.duration_minutes > 0 ? job.duration_minutes : DEFAULT_DURATION_MIN;
  return { start, end: start + mins * 60_000 };
}

export function overlaps(a: Pick<Job, "scheduled_at" | "duration_minutes">, b: Pick<Job, "scheduled_at" | "duration_minutes">): boolean {
  const wa = jobWindow(a), wb = jobWindow(b);
  if (!wa || !wb) return false;
  return wa.start < wb.end && wb.start < wa.end;
}

/** Jobs that share time with at least one other scheduled job. */
export function doubleBookedIds(jobs: Job[]): Set<string> {
  const scheduled = jobs.filter((j) => j.scheduled_at && j.status !== "paid");
  const ids = new Set<string>();
  for (let i = 0; i < scheduled.length; i++) {
    for (let k = i + 1; k < scheduled.length; k++) {
      if (overlaps(scheduled[i], scheduled[k])) {
        ids.add(scheduled[i].id);
        ids.add(scheduled[k].id);
      }
    }
  }
  return ids;
}

export function sameDay(iso: string, nowMs: number): boolean {
  const a = new Date(iso), b = new Date(nowMs);
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function dayBeforeIso(scheduledAt: string): string {
  return new Date(Date.parse(scheduledAt) - 86_400_000).toISOString();
}

export function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function startOfDay(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** today, tomorrow, or the named date when the visit is further out. */
export function visitDayLabel(scheduledAt: string, nowMs: number): string {
  const visit = Date.parse(scheduledAt);
  if (!Number.isFinite(visit)) return formatWhen(scheduledAt);
  const days = Math.round((startOfDay(visit) - startOfDay(nowMs)) / 86_400_000);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return new Date(visit).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

export function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}
