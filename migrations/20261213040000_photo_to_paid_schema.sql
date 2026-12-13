-- Photo-to-Paid schema: every table is owned by one shop owner (Better Auth user).
-- Each table: owner column (text, default auth.uid()), RLS on, owner-only policies, grant to authenticated.
-- Public customers never touch the Data API: lead intake runs in a server route as service_role.

create table public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,59}$'),
  name text not null,
  trade text not null default '',
  city text not null default '',
  phone text not null default '',
  email text not null default '',
  tagline text not null default '',
  hourly_rate numeric(10,2) not null default 95 check (hourly_rate >= 0),
  labor_cost_rate numeric(10,2) not null default 38 check (labor_cost_rate >= 0),
  material_markup numeric(5,2) not null default 1.25 check (material_markup >= 1),
  min_job numeric(10,2) not null default 150 check (min_job >= 0),
  created_at timestamptz not null default now()
);

create index shops_owner_idx on public.shops (owner_id);
alter table public.shops enable row level security;
create policy "shops_select_own" on public.shops for select to authenticated using ((select auth.uid()) = owner_id);
create policy "shops_insert_own" on public.shops for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "shops_update_own" on public.shops for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "shops_delete_own" on public.shops for delete to authenticated using ((select auth.uid()) = owner_id);
grant select, insert, update, delete on public.shops to authenticated;

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade,
  customer_name text not null,
  customer_contact text not null,
  note text not null default '',
  photo_url text,
  estimate_low numeric(12,2) not null default 0,
  estimate_high numeric(12,2) not null default 0,
  estimate jsonb,
  status text not null default 'new' check (status in ('new','accepted','declined')),
  created_at timestamptz not null default now()
);
create index leads_shop_idx on public.leads (shop_id, status);

create index leads_owner_idx on public.leads (owner_id);
alter table public.leads enable row level security;
create policy "leads_select_own" on public.leads for select to authenticated using ((select auth.uid()) = owner_id);
create policy "leads_insert_own" on public.leads for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "leads_update_own" on public.leads for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "leads_delete_own" on public.leads for delete to authenticated using ((select auth.uid()) = owner_id);
grant select, insert, update, delete on public.leads to authenticated;

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null,
  title text not null,
  customer_name text not null default '',
  customer_contact text not null default '',
  photo_url text,
  notes text not null default '',
  quote_amount numeric(12,2) not null default 0 check (quote_amount >= 0),
  status text not null default 'quoted' check (status in ('quoted','in_progress','complete','paid')),
  timer_started_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create index jobs_shop_status_idx on public.jobs (shop_id, status);

create index jobs_owner_idx on public.jobs (owner_id);
alter table public.jobs enable row level security;
create policy "jobs_select_own" on public.jobs for select to authenticated using ((select auth.uid()) = owner_id);
create policy "jobs_insert_own" on public.jobs for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "jobs_update_own" on public.jobs for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "jobs_delete_own" on public.jobs for delete to authenticated using ((select auth.uid()) = owner_id);
grant select, insert, update, delete on public.jobs to authenticated;

create table public.time_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  hours numeric(8,2) not null check (hours > 0 and hours < 1000),
  note text not null default '',
  source text not null default 'manual' check (source in ('timer','manual')),
  created_at timestamptz not null default now()
);
create index time_entries_job_idx on public.time_entries (job_id);

create index time_entries_owner_idx on public.time_entries (owner_id);
alter table public.time_entries enable row level security;
create policy "time_entries_select_own" on public.time_entries for select to authenticated using ((select auth.uid()) = owner_id);
create policy "time_entries_insert_own" on public.time_entries for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "time_entries_update_own" on public.time_entries for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "time_entries_delete_own" on public.time_entries for delete to authenticated using ((select auth.uid()) = owner_id);
grant select, insert, update, delete on public.time_entries to authenticated;

create table public.materials (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  description text not null,
  quantity numeric(10,2) not null default 1 check (quantity > 0),
  unit_cost numeric(12,2) not null default 0 check (unit_cost >= 0),
  created_at timestamptz not null default now()
);
create index materials_job_idx on public.materials (job_id);

create index materials_owner_idx on public.materials (owner_id);
alter table public.materials enable row level security;
create policy "materials_select_own" on public.materials for select to authenticated using ((select auth.uid()) = owner_id);
create policy "materials_insert_own" on public.materials for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "materials_update_own" on public.materials for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "materials_delete_own" on public.materials for delete to authenticated using ((select auth.uid()) = owner_id);
grant select, insert, update, delete on public.materials to authenticated;

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  number text not null,
  amount numeric(12,2) not null check (amount >= 0),
  issued_at timestamptz not null default now(),
  due_at timestamptz not null default now(),
  status text not null default 'unpaid' check (status in ('unpaid','paid')),
  paid_at timestamptz,
  unique (owner_id, number)
);
create index invoices_status_idx on public.invoices (status, issued_at);

create index invoices_owner_idx on public.invoices (owner_id);
alter table public.invoices enable row level security;
create policy "invoices_select_own" on public.invoices for select to authenticated using ((select auth.uid()) = owner_id);
create policy "invoices_insert_own" on public.invoices for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "invoices_update_own" on public.invoices for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "invoices_delete_own" on public.invoices for delete to authenticated using ((select auth.uid()) = owner_id);
grant select, insert, update, delete on public.invoices to authenticated;

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  method text not null default 'Other',
  received_at timestamptz not null default now()
);
create index payments_invoice_idx on public.payments (invoice_id);

create index payments_owner_idx on public.payments (owner_id);
alter table public.payments enable row level security;
create policy "payments_select_own" on public.payments for select to authenticated using ((select auth.uid()) = owner_id);
create policy "payments_insert_own" on public.payments for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "payments_update_own" on public.payments for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "payments_delete_own" on public.payments for delete to authenticated using ((select auth.uid()) = owner_id);
grant select, insert, update, delete on public.payments to authenticated;

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  stage smallint not null check (stage in (3,7,14)),
  scheduled_for timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled','sent','canceled')),
  sent_at timestamptz,
  subject text not null,
  body text not null,
  channel text not null default 'email-preview' check (channel in ('email-preview','email')),
  unique (invoice_id, stage)
);
create index reminders_due_idx on public.reminders (status, scheduled_for);

create index reminders_owner_idx on public.reminders (owner_id);
alter table public.reminders enable row level security;
create policy "reminders_select_own" on public.reminders for select to authenticated using ((select auth.uid()) = owner_id);
create policy "reminders_insert_own" on public.reminders for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "reminders_update_own" on public.reminders for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "reminders_delete_own" on public.reminders for delete to authenticated using ((select auth.uid()) = owner_id);
grant select, insert, update, delete on public.reminders to authenticated;

create table public.files (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  shop_id uuid references public.shops(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null,
  s3_key text not null unique,
  name text not null default '',
  content_type text not null,
  created_at timestamptz not null default now()
);

create index files_owner_idx on public.files (owner_id);
alter table public.files enable row level security;
create policy "files_select_own" on public.files for select to authenticated using ((select auth.uid()) = owner_id);
create policy "files_insert_own" on public.files for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "files_update_own" on public.files for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "files_delete_own" on public.files for delete to authenticated using ((select auth.uid()) = owner_id);
grant select, insert, update, delete on public.files to authenticated;
