export type ISO = string;

export type IntakeTag = "new_job" | "reschedule" | "complaint" | "spam";

export interface PartsCatalogItem {
  name: string;
  unit_price: number;
  unit: string;
}

export interface Shop {
  id: string;
  slug: string;
  name: string;
  trade: string;
  city: string;
  phone: string;
  email: string;
  tagline: string;
  /** What the shop bills customers per labor hour (drives estimates). */
  hourly_rate: number;
  /** What an hour of labor actually costs the shop (drives profit + margin). */
  labor_cost_rate: number;
  /** Multiplier applied to raw material cost in estimates (1.25 = 25% handling). */
  material_markup: number;
  /** Minimum charge for any job. */
  min_job: number;
  /** Shop logo: data: URL (demo) or "s3:owners/<shop>/logos/<id>.png" (cloud). Null = monogram. */
  logo_url: string | null;
  /** Accent color for the customer-facing pages and emails, e.g. "#c85a28". */
  brand_color: string;
  /** Owner-edited follow-up templates. Null = defaults. */
  templates: ShopTemplates | null;
  /** Shop-entered payment URL shown on invoices. Empty = placeholder copy only. */
  payment_link: string;
  /** Shop-entered review URL used in the review-ask draft. */
  review_url: string;
  /** Owner-maintained part prices. Combined with past materials and receipts. */
  parts_catalog: PartsCatalogItem[];
  created_at: ISO;
}

export interface EmailTemplate {
  subject: string;
  body: string;
}

export interface ShopTemplates {
  d3: EmailTemplate;
  d7: EmailTemplate;
  d14: EmailTemplate;
  thanks: EmailTemplate & { enabled: boolean };
}

export interface EstimateLine {
  label: string;
  low: number;
  high: number;
}

export interface EstimateResult {
  low: number;
  high: number;
  category: string;
  summary: string;
  explanation: string;
  labor_hours_low: number;
  labor_hours_high: number;
  materials_low: number;
  materials_high: number;
  line_items: EstimateLine[];
  confidence: "low" | "medium" | "high";
  flags: string[];
  source: "bedrock" | "rate-card";
  model?: string;
  created_at: ISO;
}

export type LeadStatus = "new" | "accepted" | "declined";

export interface Lead {
  id: string;
  shop_id: string;
  customer_name: string;
  customer_contact: string;
  note: string;
  /** "/samples/x.jpg", a data: URL (demo mode) or "s3:<key>" (cloud mode). */
  photo_url: string | null;
  estimate_low: number;
  estimate_high: number;
  estimate: EstimateResult | null;
  status: LeadStatus;
  /** Public, unguessable token for /track/[token]. Carried over to the job. */
  tracking_token: string;
  /** Intake sort: new job, reschedule, complaint, or spam. */
  intake_tag: IntakeTag;
  /** Where the request came from. */
  intake_source: "customer" | "owner";
  created_at: ISO;
}

export type JobStatus = "quoted" | "in_progress" | "complete" | "paid";

export type PartsPriceSource = "past_materials" | "receipt" | "rate_card" | "unpriced" | "owner";

export interface PartsLine {
  id: string;
  description: string;
  quantity: number;
  /** Null when the shop has no price on file. Never invented. */
  unit_price: number | null;
  source: PartsPriceSource;
  source_note: string;
}

export interface Job {
  id: string;
  shop_id: string;
  lead_id: string | null;
  title: string;
  customer_name: string;
  customer_contact: string;
  photo_url: string | null;
  notes: string;
  quote_amount: number;
  status: JobStatus;
  /** Real wall-clock start of a running timer, or null. */
  timer_started_at: ISO | null;
  started_at: ISO | null;
  completed_at: ISO | null;
  /** Same token as the lead it came from, so the customer's QR keeps working. */
  tracking_token: string;
  /** Scheduled visit start, or null if not on the calendar yet. */
  scheduled_at: ISO | null;
  /** Visit length used for double-booking checks. */
  duration_minutes: number;
  /** Drafted materials list for the quote. */
  parts_list: PartsLine[] | null;
  created_at: ISO;
}

export interface TimeEntry {
  id: string;
  job_id: string;
  hours: number;
  note: string;
  source: "timer" | "manual";
  created_at: ISO;
}

export interface Material {
  id: string;
  job_id: string;
  description: string;
  quantity: number;
  unit_cost: number;
  /** Store / supplier name read from a scanned receipt. */
  vendor: string;
  /** Receipt image: data: URL (demo) or "s3:owners/<shop>/receipts/<id>.jpg" (cloud). */
  receipt_url: string | null;
  created_at: ISO;
}

export interface Invoice {
  id: string;
  job_id: string;
  number: string;
  amount: number;
  issued_at: ISO;
  due_at: ISO;
  status: "unpaid" | "paid";
  paid_at: ISO | null;
}

export interface Payment {
  id: string;
  invoice_id: string;
  amount: number;
  method: string;
  received_at: ISO;
}

export type ReminderStage = 3 | 7 | 14;

export interface Reminder {
  id: string;
  invoice_id: string;
  stage: ReminderStage;
  scheduled_for: ISO;
  status: "scheduled" | "sent" | "canceled";
  sent_at: ISO | null;
  subject: string;
  body: string;
  channel: "email-preview" | "email";
}

export type MessageKind = "confirmation" | "thank_you" | "quote" | "invoice" | "review_ask" | "day_before";

/** Customer emails: confirmations, thank-yous, and owner-approved drafts. */
export interface Message {
  id: string;
  shop_id: string;
  lead_id: string | null;
  job_id: string | null;
  invoice_id: string | null;
  kind: MessageKind;
  to_name: string;
  to_contact: string;
  subject: string;
  body: string;
  tracking_token: string | null;
  status: "sent";
  channel: "email-preview" | "email";
  sent_at: ISO;
}

export type DraftKind = "quote" | "invoice" | "review_ask" | "day_before";
export type DraftStatus = "pending" | "approved" | "discarded";

/** Outbound customer copy that waits for the owner. Nothing here is sent until approved. */
export interface Draft {
  id: string;
  shop_id: string;
  lead_id: string | null;
  job_id: string | null;
  invoice_id: string | null;
  kind: DraftKind;
  to_name: string;
  to_contact: string;
  subject: string;
  body: string;
  tracking_token: string | null;
  status: DraftStatus;
  created_at: ISO;
  decided_at: ISO | null;
}

export interface DB {
  version: 3;
  shop: Shop;
  leads: Lead[];
  jobs: Job[];
  time_entries: TimeEntry[];
  materials: Material[];
  invoices: Invoice[];
  payments: Payment[];
  reminders: Reminder[];
  messages: Message[];
  drafts: Draft[];
  /** Demo Clock: simulated days added to "now" (demo mode only). */
  clock_offset_days: number;
}

export type ListKey = "leads" | "jobs" | "time_entries" | "materials" | "invoices" | "payments" | "reminders" | "messages" | "drafts";
export type Table = ListKey | "shops";
