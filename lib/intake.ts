import type { IntakeTag } from "./types";

export const INTAKE_LABELS: Record<IntakeTag, string> = {
  new_job: "New job",
  reschedule: "Reschedule",
  complaint: "Complaint",
  spam: "Spam",
};

const SPAM = [
  "unsubscribe", "seo package", "crypto", "bitcoin", "winner", "you won", "click here",
  "nigerian", "free money", "viagra", "loan offer", "work from home", "make $", "casino",
  "pharmacy", "weight loss", "guest post", "backlink", "search engine", "rank higher",
  "first page of google", "buy followers",
];
const RESCHEDULE = [
  "reschedule", "re-schedule", "move the appointment", "move my appointment", "move our appointment",
  "move the visit", "move my visit", "change the date", "change the time", "change the appointment",
  "can't make it", "cannot make it", "different day", "different time", "push it back",
  "another day", "another time", "can we move",
];
const COMPLAINT = [
  "complaint", "unhappy", "not happy", "poor work", "didn't fix", "did not fix",
  "still leaking", "still broken", "refund", "disappointed", "not satisfied", "came back",
  "worse than", "you left",
];

const DAYS = "monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|next week";

function hasAny(text: string, words: string[]): boolean {
  return words.some((w) => text.includes(w));
}

function looksLikeSpam(text: string): boolean {
  if (hasAny(text, SPAM)) return true;
  return /\bseo\b/.test(text) || /\bbacklinks?\b/.test(text);
}

function looksLikeReschedule(text: string): boolean {
  if (hasAny(text, RESCHEDULE)) return true;
  if (/\bmove\b.{0,40}\b(appointment|visit|booking)\b/.test(text)) return true;
  if (new RegExp(`\\b(appointment|visit|booking)\\b.{0,30}\\b(to|for)\\b.{0,20}\\b(?:${DAYS})\\b`).test(text)) return true;
  return false;
}

/** Sort an incoming request from its note. Owner can retag after this. */
export function classifyIntake(note: string, hinted?: IntakeTag | null): IntakeTag {
  if (hinted && hinted !== "new_job") return hinted;
  const text = ` ${(note || "").toLowerCase()} `;
  if (looksLikeSpam(text)) return "spam";
  if (hasAny(text, COMPLAINT)) return "complaint";
  if (looksLikeReschedule(text)) return "reschedule";
  return hinted ?? "new_job";
}
