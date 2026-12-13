export type ISO = string;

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
  created_at: ISO;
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
  created_at: ISO;
}

export type JobStatus = "quoted" | "in_progress" | "complete" | "paid";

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

export interface DB {
  version: 1;
  shop: Shop;
  leads: Lead[];
  jobs: Job[];
  time_entries: TimeEntry[];
  materials: Material[];
  invoices: Invoice[];
  payments: Payment[];
  reminders: Reminder[];
  /** Demo Clock: simulated days added to "now" (demo mode only). */
  clock_offset_days: number;
}

export type ListKey = "leads" | "jobs" | "time_entries" | "materials" | "invoices" | "payments" | "reminders";
export type Table = ListKey | "shops";
