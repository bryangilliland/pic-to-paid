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
  "pharmacy", "weight loss", "guest post", "backlink",
];
const RESCHEDULE = [
  "reschedule", "re-schedule", "move the appointment", "change the date", "change the time",
  "can't make it", "cannot make it", "different day", "different time", "push it back",
  "another day", "another time",
];
const COMPLAINT = [
  "complaint", "unhappy", "not happy", "poor work", "didn't fix", "did not fix",
  "still leaking", "still broken", "refund", "disappointed", "not satisfied", "came back",
  "worse than", "you left",
];

function hasAny(text: string, words: string[]): boolean {
  return words.some((w) => text.includes(w));
}

/** Sort an incoming request from its note. Owner can retag after this. */
export function classifyIntake(note: string, hinted?: IntakeTag | null): IntakeTag {
  if (hinted && hinted !== "new_job") return hinted;
  const text = ` ${(note || "").toLowerCase()} `;
  if (hasAny(text, SPAM)) return "spam";
  if (hasAny(text, COMPLAINT)) return "complaint";
  if (hasAny(text, RESCHEDULE)) return "reschedule";
  return hinted ?? "new_job";
}
