-- Pic-to-Paid v2: shop branding + editable follow-up templates, customer job tracking, receipt capture, customer messages.
-- Incremental: the initial schema migration is already applied and is not edited.

-- Shop branding + templates (covered by the existing owner-only shop policies).
alter table public.shops
  add column logo_url text check (logo_url is null or logo_url ~ '^s3:owners/'),
  add column brand_color text not null default '#c85a28' check (brand_color ~ '^#[0-9a-fA-F]{6}$'),
  add column templates jsonb check (templates is null or jsonb_typeof(templates) = 'object');
alter table public.shops alter column tagline set default 'Cracks, holes, rips, tears. All the broken, squeaky things.';

-- Unguessable public tracking tokens. Existing rows get their own token (volatile default runs per row).
-- /track/[token] reads through a server route as service_role, so anonymous users still have no table access.
alter table public.leads add column tracking_token text not null default replace(gen_random_uuid()::text, '-', '') check (length(tracking_token) >= 16);
create unique index leads_tracking_token_idx on public.leads (tracking_token);
alter table public.jobs add column tracking_token text not null default replace(gen_random_uuid()::text, '-', '') check (length(tracking_token) >= 16);
create unique index jobs_tracking_token_idx on public.jobs (tracking_token);

-- Receipt capture on materials.
alter table public.materials
  add column vendor text not null default '',
  add column receipt_url text check (receipt_url is null or receipt_url ~ '^s3:owners/');

-- Customer messages: request confirmations + paid thank-yous (logged email previews).
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null default auth.uid() references auth."user"(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null,
  job_id uuid references public.jobs(id) on delete set null,
  invoice_id uuid references public.invoices(id) on delete set null,
  kind text not null check (kind in ('confirmation','thank_you')),
  to_name text not null default '',
  to_contact text not null default '',
  subject text not null,
  body text not null,
  tracking_token text,
  status text not null default 'sent' check (status in ('sent')),
  channel text not null default 'email-preview' check (channel in ('email-preview','email')),
  sent_at timestamptz not null default now()
);
create index messages_owner_idx on public.messages (owner_id);
create index messages_shop_idx on public.messages (shop_id, sent_at desc);
alter table public.messages enable row level security;
create policy "messages_select_own" on public.messages for select to authenticated using ((select auth.uid()) = owner_id);
create policy "messages_insert_own" on public.messages for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "messages_update_own" on public.messages for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "messages_delete_own" on public.messages for delete to authenticated using ((select auth.uid()) = owner_id);
grant select, insert, update, delete on public.messages to authenticated;
