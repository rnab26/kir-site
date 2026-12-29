-- Customer follow-up for /pro/ (Supabase project jarvis-assistant, schema "boutique").
-- Applied as migration "boutique_crm" (2026-12-14). Kept here so the next session can read it.
--   clients : one row per customer (contact, notes, tasks in data)
--   docs    : photos / PDF / screenshots of quotes (paper quotes), stored in the row (bytea)
--   agents  : the reader on Raphael's PC (scripts/crm/agent.mjs), identified by a token kept in ~/.secrets
-- Access only through the public.boutique_* functions below (RLS on, no policy, no direct table access).
-- Staff functions: signed-in account listed in boutique.staff. Agent functions: token (sha-256 stored, never the token).

create table if not exists boutique.clients (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  phone_key text generated always as (right(regexp_replace(coalesce(data->>'phone', ''), '\D', '', 'g'), 9)) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index if not exists clients_phone_key_idx on boutique.clients (phone_key);
alter table boutique.clients enable row level security;

create table if not exists boutique.docs (
  id text primary key,
  order_id text,
  client_id text,
  name text not null default '',
  mime text not null,
  size integer not null,
  body bytea not null,
  note text not null default '',
  ai_state text not null default 'none' check (ai_state in ('none', 'pending', 'running', 'done', 'error')),
  ai_note text not null default '',
  ai_tries integer not null default 0,
  ai_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now()
);
create index if not exists docs_order_idx on boutique.docs (order_id);
create index if not exists docs_client_idx on boutique.docs (client_id);
create index if not exists docs_todo_idx on boutique.docs (created_at) where ai_state in ('pending', 'running');
alter table boutique.docs enable row level security;

create table if not exists boutique.agents (
  id text primary key,
  label text not null default '',
  token_hash text not null unique,
  last_seen timestamptz,
  created_at timestamptz not null default now()
);
alter table boutique.agents enable row level security;
revoke all on boutique.clients, boutique.docs, boutique.agents from anon, authenticated;

-- ---------- staff ----------
create or replace function public.boutique_bootstrap() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.boutique_is_staff() then return jsonb_build_object('staff', false); end if;
  return jsonb_build_object(
    'staff', true,
    'me', (select jsonb_build_object('name', s.name, 'role', s.role) from boutique.staff s where s.user_id = auth.uid()),
    'suppliers', coalesce((select jsonb_agg(jsonb_build_object('code', x.code, 'name', x.name, 'wa', x.wa, 'contact', x.contact, 'email', x.email, 'notes', x.notes) order by x.code) from boutique.suppliers x), '[]'::jsonb),
    'agent', (select jsonb_build_object('last_seen', max(a.last_seen), 'n', count(*)) from boutique.agents a));
end $$;

create or replace function public.boutique_clients(p_since timestamptz default null, p_limit integer default 3000) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.boutique_is_staff() then raise exception 'not_staff' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'data', c.data, 'updated_at', c.updated_at) order by c.updated_at desc)
    from (select * from boutique.clients where p_since is null or updated_at > p_since order by updated_at desc limit least(greatest(coalesce(p_limit, 3000), 1), 5000)) c), '[]'::jsonb);
end $$;

create or replace function public.boutique_client_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id text := p->>'id'; v_at timestamptz := now();
begin
  if not public.boutique_is_staff() then raise exception 'not_staff' using errcode = '42501'; end if;
  if v_id is null or v_id !~ '^CL-[0-9A-Z]{8}$' then raise exception 'bad_id' using errcode = '22023'; end if;
  if pg_column_size(p) > 200000 then raise exception 'too_big' using errcode = '22023'; end if;
  insert into boutique.clients as c (id, data, updated_at, updated_by) values (v_id, p, v_at, auth.uid())
  on conflict (id) do update set data = excluded.data, updated_at = v_at, updated_by = auth.uid();
  return jsonb_build_object('id', v_id, 'updated_at', v_at);
end $$;

-- p_with_orders: also delete this customer's quotes and their documents; else the quotes stay, unlinked
create or replace function public.boutique_client_delete(p_id text, p_with_orders boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_n integer := 0;
begin
  if not public.boutique_is_staff() then raise exception 'not_staff' using errcode = '42501'; end if;
  if p_with_orders then
    delete from boutique.docs where order_id in (select o.id from boutique.orders o where o.data->>'client_id' = p_id);
    delete from boutique.orders where data->>'client_id' = p_id;
    get diagnostics v_n = row_count;
  else
    update boutique.orders set data = data - 'client_id', updated_at = now(), updated_by = auth.uid() where data->>'client_id' = p_id;
  end if;
  delete from boutique.docs where client_id = p_id and (order_id is null or p_with_orders);
  update boutique.docs set client_id = null, updated_at = now() where client_id = p_id;
  delete from boutique.clients where id = p_id;
  return jsonb_build_object('id', p_id, 'orders_deleted', v_n);
end $$;

create or replace function public.boutique_order_delete(p_id text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.boutique_is_staff() then raise exception 'not_staff' using errcode = '42501'; end if;
  delete from boutique.docs where order_id = p_id;
  delete from boutique.orders where id = p_id;
  return true;
end $$;

create or replace function public.boutique_docs(p_since timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.boutique_is_staff() then raise exception 'not_staff' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'order_id', d.order_id, 'client_id', d.client_id, 'name', d.name, 'mime', d.mime, 'size', d.size,
      'note', d.note, 'ai_state', d.ai_state, 'ai_note', d.ai_note, 'ai_at', d.ai_at, 'created_at', d.created_at, 'updated_at', d.updated_at) order by d.created_at desc)
    from boutique.docs d where p_since is null or d.updated_at > p_since), '[]'::jsonb);
end $$;

create or replace function public.boutique_doc_add(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id text := p->>'id'; v_body bytea; v_mime text := lower(coalesce(p->>'mime', ''));
begin
  if not public.boutique_is_staff() then raise exception 'not_staff' using errcode = '42501'; end if;
  if v_id is null or v_id !~ '^DOC-[0-9A-Z]{10}$' then raise exception 'bad_id' using errcode = '22023'; end if;
  if v_mime not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf') then raise exception 'bad_type' using errcode = '22023'; end if;
  v_body := decode(p->>'b64', 'base64');
  if v_body is null or length(v_body) = 0 or length(v_body) > 10485760 then raise exception 'too_big' using errcode = '22023'; end if;
  insert into boutique.docs (id, order_id, client_id, name, mime, size, body, note, ai_state, created_by)
  values (v_id, nullif(p->>'order_id', ''), nullif(p->>'client_id', ''), left(coalesce(p->>'name', ''), 200), v_mime, length(v_body), v_body,
    left(coalesce(p->>'note', ''), 2000), case when coalesce((p->>'analyze')::boolean, false) then 'pending' else 'none' end, auth.uid());
  return jsonb_build_object('id', v_id, 'size', length(v_body));
end $$;

create or replace function public.boutique_doc_get(p_id text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.boutique_is_staff() then raise exception 'not_staff' using errcode = '42501'; end if;
  return (select jsonb_build_object('id', d.id, 'name', d.name, 'mime', d.mime, 'b64', replace(encode(d.body, 'base64'), E'\n', '')) from boutique.docs d where d.id = p_id);
end $$;

-- p: order_id, client_id, name, note (each optional) ; analyze = true sends it back to Claude
create or replace function public.boutique_doc_update(p_id text, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.boutique_is_staff() then raise exception 'not_staff' using errcode = '42501'; end if;
  update boutique.docs set
    order_id = case when p ? 'order_id' then nullif(p->>'order_id', '') else order_id end,
    client_id = case when p ? 'client_id' then nullif(p->>'client_id', '') else client_id end,
    name = case when p ? 'name' then left(coalesce(p->>'name', ''), 200) else name end,
    note = case when p ? 'note' then left(coalesce(p->>'note', ''), 2000) else note end,
    ai_state = case when coalesce((p->>'analyze')::boolean, false) then 'pending' else ai_state end,
    ai_tries = case when coalesce((p->>'analyze')::boolean, false) then 0 else ai_tries end,
    ai_note = case when coalesce((p->>'analyze')::boolean, false) then '' else ai_note end,
    updated_at = now()
  where id = p_id;
  return jsonb_build_object('id', p_id, 'updated_at', now());
end $$;

create or replace function public.boutique_doc_delete(p_id text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.boutique_is_staff() then raise exception 'not_staff' using errcode = '42501'; end if;
  delete from boutique.docs where id = p_id;
  return true;
end $$;

-- ---------- agent (Raphael's PC) ----------
create or replace function boutique.agent_check(p_token text) returns text
language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  if p_token is null or length(p_token) < 32 then raise exception 'bad_token' using errcode = '42501'; end if;
  update boutique.agents set last_seen = now() where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') returning id into v;
  if v is null then raise exception 'bad_token' using errcode = '42501'; end if;
  return v;
end $$;
revoke all on function boutique.agent_check(text) from public, anon, authenticated;

-- next document to read (claimed for 15 minutes), with its quote and customer
create or replace function public.boutique_agent_next(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d boutique.docs%rowtype;
begin
  perform boutique.agent_check(p_token);
  select * into d from boutique.docs
  where ai_state = 'pending' or (ai_state = 'running' and ai_at < now() - interval '15 minutes')
  order by created_at limit 1 for update skip locked;
  if d.id is null then return jsonb_build_object('doc', null); end if;
  update boutique.docs set ai_state = 'running', ai_at = now(), ai_tries = ai_tries + 1, updated_at = now() where id = d.id;
  return jsonb_build_object(
    'doc', jsonb_build_object('id', d.id, 'name', d.name, 'mime', d.mime, 'note', d.note, 'order_id', d.order_id, 'client_id', d.client_id,
      'tries', d.ai_tries + 1, 'b64', replace(encode(d.body, 'base64'), E'\n', '')),
    'order', (select o.data from boutique.orders o where o.id = d.order_id),
    'client', (select c.data from boutique.clients c where c.id = d.client_id));
end $$;

-- result of a reading. p_client: fields read on the document (the customer is found by phone, else created; fields
-- already filled are kept). p_order: the quote to save (its client_id and contact are set here). p_error: reading failed.
create or replace function public.boutique_agent_finish(p_token text, p_doc text, p_order jsonb, p_client jsonb, p_error text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d boutique.docs%rowtype; v_cid text; v_key text; v_c jsonb; v_oid text; v_at timestamptz := now(); v_new boolean := false;
begin
  perform boutique.agent_check(p_token);
  select * into d from boutique.docs where id = p_doc for update;
  if d.id is null then raise exception 'no_doc' using errcode = '22023'; end if;
  if p_error is not null then
    update boutique.docs set ai_state = case when ai_tries >= 2 then 'error' else 'pending' end, ai_note = left(p_error, 500), ai_at = v_at, updated_at = v_at where id = d.id;
    return jsonb_build_object('doc', d.id, 'state', case when d.ai_tries >= 2 then 'error' else 'pending' end);
  end if;
  v_cid := d.client_id;
  v_c := jsonb_strip_nulls(jsonb_build_object('name', nullif(trim(p_client->>'name'), ''), 'phone', nullif(trim(p_client->>'phone'), ''),
    'email', nullif(trim(p_client->>'email'), ''), 'city', nullif(trim(p_client->>'city'), ''), 'address', nullif(trim(p_client->>'address'), '')));
  v_key := right(regexp_replace(coalesce(v_c->>'phone', ''), '\D', '', 'g'), 9);
  if v_cid is null and length(v_key) >= 9 then select c.id into v_cid from boutique.clients c where c.phone_key = v_key order by c.updated_at desc limit 1; end if;
  if v_cid is not null and exists (select 1 from boutique.clients where id = v_cid) then
    update boutique.clients set data = v_c || data || jsonb_build_object('updated', v_at), updated_at = v_at where id = v_cid;  -- what is already filled wins
  elsif v_c ? 'name' or v_c ? 'phone' then
    v_cid := 'CL-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
    insert into boutique.clients (id, data, updated_at) values (v_cid, v_c || jsonb_build_object('id', v_cid, 'created', v_at, 'updated', v_at,
      'source', 'paper', 'notes', coalesce(p_client->>'notes', ''), 'tasks', '[]'::jsonb), v_at);
    v_new := true;
  else
    v_cid := null;
  end if;
  v_oid := coalesce(nullif(p_order->>'id', ''), d.order_id);
  if p_order is not null then
    if v_oid is null or v_oid !~ '^HI-[0-9]{6}-[A-Z0-9]{4}$' then raise exception 'bad_id' using errcode = '22023'; end if;
    if pg_column_size(p_order) > 300000 then raise exception 'too_big' using errcode = '22023'; end if;
    p_order := p_order || jsonb_build_object('id', v_oid, 'source', coalesce(nullif(p_order->>'source', ''), 'paper'));
    if v_cid is not null then
      p_order := p_order || jsonb_build_object('client_id', v_cid, 'c', coalesce(p_order->'c', '{}'::jsonb) || coalesce(
        (select jsonb_strip_nulls(jsonb_build_object('name', c.data->>'name', 'phone', c.data->>'phone', 'city', c.data->>'city', 'address', c.data->>'address', 'email', c.data->>'email'))
         from boutique.clients c where c.id = v_cid), '{}'::jsonb));
    end if;
    insert into boutique.orders as o (id, source, status, data, total, updated_at, updated_by)
    values (v_oid, p_order->>'source', coalesce(nullif(p_order->>'status', ''), 'quote'), p_order, coalesce((p_order->>'total')::numeric, 0), v_at, null)
    on conflict (id) do update set status = excluded.status, data = excluded.data, total = excluded.total, updated_at = v_at, updated_by = null;
  end if;
  update boutique.docs set ai_state = 'done', ai_note = left(coalesce(p_order #>> '{ai,summary}', ''), 500), ai_at = v_at,
    order_id = coalesce(v_oid, order_id), client_id = coalesce(v_cid, client_id), updated_at = v_at where id = d.id;
  return jsonb_build_object('doc', d.id, 'state', 'done', 'order_id', v_oid, 'client_id', v_cid, 'new_client', v_new);
end $$;

-- a photo / PDF sent from the PC (poste de commande, voice): new paper quote waiting to be read
create or replace function public.boutique_agent_add(p_token text, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_oid text := p->>'order_id'; v_did text := p->>'id'; v_body bytea; v_mime text := lower(coalesce(p->>'mime', '')); v_at timestamptz := now();
begin
  perform boutique.agent_check(p_token);
  if v_oid is null or v_oid !~ '^HI-[0-9]{6}-[A-Z0-9]{4}$' or v_did is null or v_did !~ '^DOC-[0-9A-Z]{10}$' then raise exception 'bad_id' using errcode = '22023'; end if;
  if v_mime not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf') then raise exception 'bad_type' using errcode = '22023'; end if;
  v_body := decode(p->>'b64', 'base64');
  if v_body is null or length(v_body) = 0 or length(v_body) > 10485760 then raise exception 'too_big' using errcode = '22023'; end if;
  insert into boutique.orders (id, source, status, data, total, updated_at)
  values (v_oid, 'paper', 'draft', jsonb_build_object('id', v_oid, 'date', v_at, 'lang', 'he', 'items', '[]'::jsonb, 'c', '{}'::jsonb, 'status', 'draft',
    'source', 'paper', 'saved', true, 'disc', jsonb_build_object('v', 0, 'pct', false), 'deliv', 0, 'po', '{}'::jsonb, 'payments', '[]'::jsonb, 'total', 0), 0, v_at);
  insert into boutique.docs (id, order_id, name, mime, size, body, note, ai_state)
  values (v_did, v_oid, left(coalesce(p->>'name', ''), 200), v_mime, length(v_body), v_body, left(coalesce(p->>'note', ''), 2000), 'pending');
  return jsonb_build_object('order_id', v_oid, 'doc_id', v_did);
end $$;

-- orders.source also accepts paper quotes (migration boutique_crm_paper_source)
alter table boutique.orders drop constraint if exists orders_source_check;
alter table boutique.orders add constraint orders_source_check check (source = any (array['site', 'pro', 'paper']));

-- ---------- purchase costs + photos of free lines (migrations boutique_costs_photos, boutique_agent_snames, 2026-12-14) ----------
-- boutique.costs: per catalogue picture id (img), purchase price excl. VAT (cost_ht, Sheet catalogue column L), incl. VAT (cost,
-- column M) and the model name at the supplier (sname, column O "שם אצל הספק"). Private: read by staff only (boutique_costs),
-- never in the public site. Refresh: a session with the Google Sheets connector reads קטלוג!L2:O and לאתר!A2:A (same row order
-- as data/products.json) and upserts the rows (see README, « Coûts d'achat »).
create table if not exists boutique.costs (
  img text primary key,
  cost numeric,
  cost_ht numeric,
  sname text not null default '',
  updated_at timestamptz not null default now()
);
alter table boutique.costs enable row level security;
revoke all on boutique.costs from anon, authenticated;

create or replace function public.boutique_costs() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.boutique_is_staff() then raise exception 'not_staff' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('img', c.img, 'c', c.cost, 'h', c.cost_ht, 'n', c.sname)) from boutique.costs c), '[]'::jsonb);
end $$;
revoke all on function public.boutique_costs() from public, anon;
grant execute on function public.boutique_costs() to authenticated;

-- the paper-quote reader gets supplier names + model names at the supplier (no cost)
create or replace function public.boutique_agent_snames(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform boutique.agent_check(p_token);
  return jsonb_build_object(
    'names', coalesce((select jsonb_object_agg(c.img, c.sname) from boutique.costs c where c.sname <> ''), '{}'::jsonb),
    'sups', coalesce((select jsonb_object_agg(s.code, s.name) from boutique.suppliers s where coalesce(s.name, '') <> ''), '{}'::jsonb));
end $$;

-- photos of products that are not in the catalogue (free quote lines): public bucket (the customer's quote shows them),
-- unguessable file names, written / replaced / deleted by staff only
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('boutique-photos', 'boutique-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];
create policy "boutique photos staff insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'boutique-photos' and public.boutique_is_staff());
create policy "boutique photos staff select" on storage.objects for select to authenticated using (bucket_id = 'boutique-photos' and public.boutique_is_staff());
create policy "boutique photos staff update" on storage.objects for update to authenticated
  using (bucket_id = 'boutique-photos' and public.boutique_is_staff()) with check (bucket_id = 'boutique-photos' and public.boutique_is_staff());
create policy "boutique photos staff delete" on storage.objects for delete to authenticated
  using (bucket_id = 'boutique-photos' and public.boutique_is_staff());

-- ---------- supplier accounts (migration boutique_ledger, 2026-12-29) ----------
-- boutique.ledger: supplier invoices (kind 'bill': no, date, ht, vat, ttc, doc, orders[], note) and payments to suppliers
-- (kind 'pay': date, amount, method, doc, bill, note), one row each, details in data. Staff only (/pro/, onglet Fournisseurs > Comptes).
-- The invoice file and the payment proof are boutique.docs rows (order_id / client_id empty, ai_state 'none').
create table if not exists boutique.ledger (
  id text primary key,
  kind text not null check (kind in ('bill', 'pay')),
  sup text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index if not exists ledger_sup_idx on boutique.ledger (sup);
alter table boutique.ledger enable row level security;
revoke all on boutique.ledger from anon, authenticated;

create or replace function public.boutique_ledger() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.boutique_is_staff() then raise exception 'not_staff' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'kind', l.kind, 'sup', l.sup, 'data', l.data, 'updated_at', l.updated_at) order by l.created_at)
    from boutique.ledger l), '[]'::jsonb);
end $$;

create or replace function public.boutique_ledger_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id text := p->>'id'; v_kind text := p->>'kind'; v_sup text := upper(coalesce(p->>'sup', '')); v_at timestamptz := now();
begin
  if not public.boutique_is_staff() then raise exception 'not_staff' using errcode = '42501'; end if;
  if v_id is null or v_id !~ '^(BIL|SPY)-[0-9A-Z]{10}$' then raise exception 'bad_id' using errcode = '22023'; end if;
  if v_kind is null or v_kind not in ('bill', 'pay') or ((v_kind = 'bill') <> (v_id like 'BIL-%')) then raise exception 'bad_kind' using errcode = '22023'; end if;
  if v_sup !~ '^[0-9A-Z_-]{1,20}$' then raise exception 'bad_sup' using errcode = '22023'; end if;
  if pg_column_size(p) > 50000 then raise exception 'too_big' using errcode = '22023'; end if;
  insert into boutique.ledger as l (id, kind, sup, data, updated_at, updated_by) values (v_id, v_kind, v_sup, p, v_at, auth.uid())
  on conflict (id) do update set sup = excluded.sup, data = excluded.data, updated_at = v_at, updated_by = auth.uid();
  return jsonb_build_object('id', v_id, 'updated_at', v_at);
end $$;

create or replace function public.boutique_ledger_delete(p_id text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.boutique_is_staff() then raise exception 'not_staff' using errcode = '42501'; end if;
  delete from boutique.ledger where id = p_id;
  return true;
end $$;

revoke all on function public.boutique_ledger() from public, anon;
revoke all on function public.boutique_ledger_save(jsonb) from public, anon;
revoke all on function public.boutique_ledger_delete(text) from public, anon;
grant execute on function public.boutique_ledger() to authenticated;
grant execute on function public.boutique_ledger_save(jsonb) to authenticated;
grant execute on function public.boutique_ledger_delete(text) to authenticated;
-- ---------- supplier invoices read by Claude (migration boutique_ledger_ai, 2026-12-29) ----------
-- boutique.docs.kind: 'quote' (paper quote, as before) or 'bill' (supplier invoice of boutique.ledger, data->>'doc' = docs.id).
-- The reader asks for the kinds it knows (p_kinds); an older reader (no p_kinds) only ever gets paper quotes.
-- boutique_agent_bill writes what was read on the invoice into its ledger row, only into the fields listed in data.aiFill
-- (those Raphael left empty), and marks the row ai = 'check' (to be checked by Raphael) or 'error' after two failed tries.
alter table boutique.docs add column if not exists kind text not null default 'quote';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'docs_kind_check') then
    alter table boutique.docs add constraint docs_kind_check check (kind in ('quote', 'bill'));
  end if;
end $$;

create or replace function public.boutique_doc_add(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id text := p->>'id'; v_body bytea; v_mime text := lower(coalesce(p->>'mime', ''));
begin
  if not public.boutique_is_staff() then raise exception 'not_staff' using errcode = '42501'; end if;
  if v_id is null or v_id !~ '^DOC-[0-9A-Z]{10}$' then raise exception 'bad_id' using errcode = '22023'; end if;
  if v_mime not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf') then raise exception 'bad_type' using errcode = '22023'; end if;
  v_body := decode(p->>'b64', 'base64');
  if v_body is null or length(v_body) = 0 or length(v_body) > 10485760 then raise exception 'too_big' using errcode = '22023'; end if;
  insert into boutique.docs (id, order_id, client_id, name, mime, size, body, note, ai_state, kind, created_by)
  values (v_id, nullif(p->>'order_id', ''), nullif(p->>'client_id', ''), left(coalesce(p->>'name', ''), 200), v_mime, length(v_body), v_body,
    left(coalesce(p->>'note', ''), 2000), case when coalesce((p->>'analyze')::boolean, false) then 'pending' else 'none' end,
    case when p->>'kind' = 'bill' then 'bill' else 'quote' end, auth.uid());
  return jsonb_build_object('id', v_id, 'size', length(v_body));
end $$;

create or replace function public.boutique_docs(p_since timestamptz default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.boutique_is_staff() then raise exception 'not_staff' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'order_id', d.order_id, 'client_id', d.client_id, 'name', d.name, 'mime', d.mime, 'size', d.size,
      'note', d.note, 'ai_state', d.ai_state, 'ai_note', d.ai_note, 'ai_at', d.ai_at, 'kind', d.kind, 'created_at', d.created_at, 'updated_at', d.updated_at) order by d.created_at desc)
    from boutique.docs d where p_since is null or d.updated_at > p_since), '[]'::jsonb);
end $$;

drop function if exists public.boutique_agent_next(text);
create or replace function public.boutique_agent_next(p_token text, p_kinds text[] default array['quote']) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d boutique.docs%rowtype; v_l boutique.ledger%rowtype;
begin
  perform boutique.agent_check(p_token);
  select * into d from boutique.docs
  where (ai_state = 'pending' or (ai_state = 'running' and ai_at < now() - interval '15 minutes')) and kind = any(coalesce(p_kinds, array['quote']))
  order by created_at limit 1 for update skip locked;
  if d.id is null then return jsonb_build_object('doc', null); end if;
  update boutique.docs set ai_state = 'running', ai_at = now(), ai_tries = ai_tries + 1, updated_at = now() where id = d.id;
  if d.kind = 'bill' then select * into v_l from boutique.ledger where kind = 'bill' and data->>'doc' = d.id limit 1; end if;
  return jsonb_build_object(
    'doc', jsonb_build_object('id', d.id, 'name', d.name, 'mime', d.mime, 'note', d.note, 'order_id', d.order_id, 'client_id', d.client_id, 'kind', d.kind,
      'tries', d.ai_tries + 1, 'b64', replace(encode(d.body, 'base64'), E'\n', '')),
    'order', (select o.data from boutique.orders o where o.id = d.order_id),
    'client', (select c.data from boutique.clients c where c.id = d.client_id),
    'bill', v_l.id,
    'sup', (select s.name from boutique.suppliers s where s.code = v_l.sup));
end $$;
grant execute on function public.boutique_agent_next(text, text[]) to anon, authenticated;

create or replace function public.boutique_agent_bill(p_token text, p_doc text, p_bill jsonb, p_error text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d boutique.docs%rowtype; v_l boutique.ledger%rowtype; v_at timestamptz := now(); v_ai jsonb; v_add jsonb; v_state text;
begin
  perform boutique.agent_check(p_token);
  select * into d from boutique.docs where id = p_doc and kind = 'bill' for update;
  if d.id is null then raise exception 'no_doc' using errcode = '22023'; end if;
  select * into v_l from boutique.ledger where kind = 'bill' and data->>'doc' = d.id limit 1 for update;
  if p_error is not null or p_bill is null then
    v_state := case when d.ai_tries >= 2 then 'error' else 'pending' end;
    update boutique.docs set ai_state = v_state, ai_note = left(coalesce(p_error, 'no result'), 500), ai_at = v_at, updated_at = v_at where id = d.id;
    if v_l.id is not null and v_state = 'error' then
      update boutique.ledger set data = data || jsonb_build_object('ai', 'error', 'ai_note', left(coalesce(p_error, ''), 300)), updated_at = v_at where id = v_l.id;
    end if;
    return jsonb_build_object('doc', d.id, 'state', v_state, 'bill', v_l.id);
  end if;
  v_ai := jsonb_strip_nulls(jsonb_build_object(
    'no', nullif(left(trim(coalesce(p_bill->>'no', '')), 60), ''),
    'date', case when coalesce(p_bill->>'date', '') ~ '^\d{4}-\d{2}-\d{2}$' then p_bill->>'date' end,
    'ht', case when jsonb_typeof(p_bill->'ht') = 'number' and (p_bill->>'ht')::numeric >= 0 then round((p_bill->>'ht')::numeric, 2) end,
    'vat', case when jsonb_typeof(p_bill->'vat') = 'number' and (p_bill->>'vat')::numeric >= 0 then round((p_bill->>'vat')::numeric, 2) end,
    'ttc', case when jsonb_typeof(p_bill->'ttc') = 'number' and (p_bill->>'ttc')::numeric >= 0 then round((p_bill->>'ttc')::numeric, 2) end));
  if v_l.id is not null then
    select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into v_add from jsonb_each(v_ai) e
      where e.key in (select jsonb_array_elements_text(case when jsonb_typeof(v_l.data->'aiFill') = 'array' then v_l.data->'aiFill' else '[]'::jsonb end));
    update boutique.ledger set data = (data - 'aiFill') || v_add || jsonb_build_object('ai', 'check', 'ai_note', left(coalesce(p_bill->>'summary', ''), 300),
      'ai_sup', left(coalesce(p_bill->>'supplier', ''), 120)), updated_at = v_at where id = v_l.id;
  end if;
  update boutique.docs set ai_state = 'done', ai_note = left(coalesce(p_bill->>'summary', ''), 500), ai_at = v_at, updated_at = v_at where id = d.id;
  return jsonb_build_object('doc', d.id, 'state', 'done', 'bill', v_l.id);
end $$;
grant execute on function public.boutique_agent_bill(text, text, jsonb, text) to anon, authenticated;
