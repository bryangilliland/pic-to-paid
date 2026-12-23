-- Photo In → Paid workflow: intake tags, schedule, parts lists, payment/review links, approval drafts.
-- Incremental: earlier migrations are already applied and are not edited.

alter table public.shops
  add column payment_link text not null default '',
  add column review_url text not null default '',
  add column parts_catalog jsonb not null default '[]'::jsonb check (jsonb_typeof(parts_catalog) = 'array');

alter table public.leads
  add column intake_tag text not null default 'new_job' check (intake_tag in ('new_job','reschedule','complaint','spam')),
  add column intake_source text not null default 'customer' check (intake_source in ('customer','owner'));

alter table public.jobs
  add column scheduled_at timestamptz,
  add column duration_minutes integer not null default 120 check (duration_minutes > 0 and duration_minutes <= 1440),
  add column parts_list jsonb check (parts_list is null or jsonb_typeof(parts_list) = 'array');

create index jobs_scheduled_idx on public.jobs (shop_id, scheduled_at);

do $$
declare c text;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.messages'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%kind%'
  loop
    execute format('alter table public.messages drop constraint %I', c);
  end loop;
end $$;
alter table public.messages add constraint messages_kind_check check (kind in ('confirmation','thank_you','quote','invoice','review_ask','day_before'));

create table public.drafts (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null,
  job_id uuid references public.jobs(id) on delete set null,
  invoice_id uuid references public.invoices(id) on delete set null,
  kind text not null check (kind in ('quote','invoice','review_ask','day_before')),
  to_name text not null default '',
  to_contact text not null default '',
  subject text not null,
  body text not null,
  tracking_token text,
  status text not null default 'pending' check (status in ('pending','approved','discarded')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index drafts_owner_idx on public.drafts (owner_id);
create index drafts_shop_status_idx on public.drafts (shop_id, status, created_at desc);
alter table public.drafts enable row level security;
create policy "drafts_select_own" on public.drafts for select to authenticated using ((select auth.uid()) = owner_id);
create policy "drafts_insert_own" on public.drafts for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "drafts_update_own" on public.drafts for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "drafts_delete_own" on public.drafts for delete to authenticated using ((select auth.uid()) = owner_id);
grant select, insert, update, delete on public.drafts to authenticated;
