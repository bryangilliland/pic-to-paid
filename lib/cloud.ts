"use client";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import type { DB, Op } from "./store-types";
import type { Shop } from "./types";
import { slugify, uid } from "./format";

const URL_ = process.env.NEXT_PUBLIC_AMPLIFY_BACKEND_URL || "";
const KEY = process.env.NEXT_PUBLIC_AMPLIFY_BACKEND_PUBLISHABLE_KEY || "";

export const cloudConfigured = Boolean(URL_ && KEY);

let client: ReturnType<typeof createClient> | null = null;
export function backend() {
  if (!cloudConfigured) throw new Error("Amplify backend is not configured for this deployment yet.");
  if (!client) client = createClient(URL_, KEY);
  return client;
}

export async function accessToken(): Promise<string> {
  const { data } = await backend().auth.getSession();
  return (data?.session as { access_token?: string } | null)?.access_token ?? "";
}

async function all<T>(table: string): Promise<T[]> {
  const { data, error } = await backend().from(table).select("*");
  if (error) throw new Error(`${table}: ${error.message}`);
  return (data ?? []) as T[];
}

/** Load the signed-in owner's data. RLS returns only their rows. */
export async function loadCloud(): Promise<DB | null> {
  const shops = await all<Shop>("shops");
  if (!shops.length) return null;
  const [leads, jobs, time_entries, materials, invoices, payments, reminders] = await Promise.all([
    all<DB["leads"][number]>("leads"), all<DB["jobs"][number]>("jobs"), all<DB["time_entries"][number]>("time_entries"),
    all<DB["materials"][number]>("materials"), all<DB["invoices"][number]>("invoices"), all<DB["payments"][number]>("payments"),
    all<DB["reminders"][number]>("reminders"),
  ]);
  return { version: 1, shop: shops[0], leads, jobs, time_entries, materials, invoices, payments, reminders, clock_offset_days: 0 };
}

export async function createCloudShop(name: string): Promise<void> {
  const shop: Omit<Shop, "created_at"> = {
    id: uid(), slug: `${slugify(name)}-${Math.random().toString(36).slice(2, 6)}`, name, trade: "Home & shop repairs", city: "Fort Worth, TX",
    phone: "", email: "", tagline: "", hourly_rate: 95, labor_cost_rate: 38, material_markup: 1.25, min_job: 150,
  };
  const { error } = await backend().from("shops").insert(shop);
  if (error) throw new Error(error.message);
}

/** Write each change in order (parents before children). */
export async function persistOps(ops: Op[]): Promise<void> {
  for (const op of ops) {
    const q = backend().from(op.table);
    const { error } = op.t === "upsert" ? await q.upsert(op.row) : await q.delete().eq("id", op.id);
    if (error) throw new Error(`${op.table}: ${error.message}`);
  }
}
