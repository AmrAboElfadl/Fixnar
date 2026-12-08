-- FIXNAR fx20 — Store inspections & audits (owner approved 2026-12-08). Idempotent, additive only.
--
--   inspection_templates  — checklists (sections → items). Seeded with "Store HSE & Maintenance Audit" (5 sections, 22 items).
--   inspections           — one per visit: a snapshot of the checklist with each answer
--                           (result pass / fail / na, comment, reading, photos = storage paths), signatures, score.
--   Report number INS-YYYY-NNNN, score / grade / counts are set by the database (cannot be faked from the phone).
--   Photos: private bucket "attachments", path store/<store_id>/inspections/<inspection_id>/… (existing store rules).
--   Work orders are NEVER created automatically (owner): the report offers "Create work order" per failed item;
--   the job keeps work_orders.source_ref = 'inspection:<id>:<section>.<item>'.
--
-- Rollback: drop table inspections, inspection_templates; drop sequence inspections_no_seq; drop the two functions below.

create sequence if not exists public.inspections_no_seq;

create table if not exists public.inspection_templates (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  sections    jsonb not null default '[]'::jsonb,   -- [{ "title": text, "items": [{ "text": text }] }]
  is_active   boolean not null default true,
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.inspections (
  id                  uuid primary key default gen_random_uuid(),
  report_no           text unique,
  store_id            uuid not null references public.stores(id),
  template_id         uuid references public.inspection_templates(id) on delete set null,
  template_name       text,
  sections            jsonb not null default '[]'::jsonb,   -- [{ title, items:[{ text, result, comment, reading, photos:[path] }] }]
  status              text not null default 'draft' check (status in ('draft','completed')),
  pass_count          int not null default 0,
  fail_count          int not null default 0,
  na_count            int not null default 0,
  photo_count         int not null default 0,
  score               numeric,
  grade               text,
  inspector_id        uuid references public.profiles(id),
  inspector_name      text,
  manager_name        text,
  inspector_signature text,   -- PNG data URL drawn on the phone
  manager_signature   text,
  started_at          timestamptz not null default now(),
  completed_at        timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index if not exists inspections_store_time on public.inspections (store_id, created_at desc);
create index if not exists work_orders_source_ref on public.work_orders (source_ref);

-- numbering, owner, counts, score, grade — all decided here
create or replace function public.insp_before_write() returns trigger language plpgsql security definer set search_path = public as $$
declare s jsonb; it jsonb; p int := 0; f int := 0; n int := 0; ph int := 0;
begin
  if tg_op = 'INSERT' then
    new.report_no    := 'INS-' || to_char(now() at time zone 'Asia/Dubai', 'YYYY') || '-' || lpad(nextval('public.inspections_no_seq')::text, 4, '0');
    new.inspector_id := coalesce(auth.uid(), new.inspector_id);
    new.status       := 'draft';
    new.started_at   := now();
  else
    new.report_no := old.report_no; new.inspector_id := old.inspector_id; new.store_id := old.store_id; new.started_at := old.started_at;
    if old.status = 'completed' and new.status = 'draft' and not public.is_admin() then
      raise exception 'A finished inspection cannot be reopened';
    end if;
  end if;
  for s in select * from jsonb_array_elements(coalesce(new.sections, '[]'::jsonb)) loop
    for it in select * from jsonb_array_elements(coalesce(s->'items', '[]'::jsonb)) loop
      case it->>'result' when 'pass' then p := p + 1; when 'fail' then f := f + 1; when 'na' then n := n + 1; else null; end case;
      ph := ph + coalesce(jsonb_array_length(case when jsonb_typeof(it->'photos') = 'array' then it->'photos' end), 0);
    end loop;
  end loop;
  new.pass_count := p; new.fail_count := f; new.na_count := n; new.photo_count := ph;
  new.score := case when p + f > 0 then round(p * 100.0 / (p + f)) end;
  new.grade := case when new.score is null then null when new.score >= 90 then 'A' when new.score >= 80 then 'B' when new.score >= 70 then 'C' else 'D' end;
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status <> 'completed') then
    new.completed_at := now();
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists trg_insp_before_write on public.inspections;
create trigger trg_insp_before_write before insert or update on public.inspections for each row execute function public.insp_before_write();

-- ── access ──────────────────────────────────────────────────────────────────
alter table public.inspection_templates enable row level security;
alter table public.inspections enable row level security;
drop policy if exists fx_it_read  on public.inspection_templates;
drop policy if exists fx_it_write on public.inspection_templates;
drop policy if exists fx_it_upd   on public.inspection_templates;
create policy fx_it_read  on public.inspection_templates for select to authenticated using (public.my_role() in ('admin','operations','technician'));
create policy fx_it_write on public.inspection_templates for insert to authenticated with check (public.is_staff());
create policy fx_it_upd   on public.inspection_templates for update to authenticated using (public.is_staff()) with check (public.is_staff());

drop policy if exists fx_in_read   on public.inspections;
drop policy if exists fx_in_insert on public.inspections;
drop policy if exists fx_in_update on public.inspections;
drop policy if exists fx_in_delete on public.inspections;
create policy fx_in_read on public.inspections for select to authenticated
  using (public.my_role() in ('admin','operations','technician') and public.can_see_store(store_id));
create policy fx_in_insert on public.inspections for insert to authenticated
  with check (public.my_role() in ('admin','operations','technician') and public.can_see_store(store_id));
-- the inspector edits their own draft (and finishes it); staff can always update; a finished report is otherwise locked
create policy fx_in_update on public.inspections for update to authenticated
  using (public.can_see_store(store_id) and (public.is_staff() or (inspector_id = auth.uid() and status = 'draft')))
  with check (public.can_see_store(store_id) and (public.is_staff() or inspector_id = auth.uid()));
create policy fx_in_delete on public.inspections for delete to authenticated using (public.is_admin());

grant select, insert, update, delete on public.inspections, public.inspection_templates to authenticated;
revoke execute on function public.insp_before_write() from public, anon, authenticated;

-- ── default checklist (the one approved in the sample report) ─────────────────
insert into public.inspection_templates (name, sections)
select 'Store HSE & Maintenance Audit', $json$[
 {"title":"Kitchen equipment","items":[
   {"text":"Fryers clean, oil at set temperature"},{"text":"Grill / griddle thermostat works"},
   {"text":"Exhaust hood baffle filters clean"},{"text":"Gas hoses and valves — no leaks (soap test)"},{"text":"Dishwasher rinse ≥ 82 °C"}]},
 {"title":"Refrigeration & cold storage","items":[
   {"text":"Walk-in chiller 0–5 °C"},{"text":"Freezer ≤ −18 °C"},
   {"text":"Door gaskets intact, doors close by themselves"},{"text":"Under-counter chillers 0–5 °C"}]},
 {"title":"Food safety & hygiene","items":[
   {"text":"Hand-wash station: soap, paper, hot water"},{"text":"Food labelled and dated (FIFO)"},
   {"text":"Pest control log up to date"},{"text":"No signs of pest activity"}]},
 {"title":"Fire & safety","items":[
   {"text":"Fire extinguishers tagged and in date"},{"text":"Fire suppression (Ansul) gauge in green"},
   {"text":"Exits clear, exit signs lit"},{"text":"First aid kit complete"}]},
 {"title":"Building & facilities","items":[
   {"text":"AC cooling in dining area"},{"text":"All lights working"},{"text":"Floor drains flow freely"},
   {"text":"Ceiling — no leaks or stains"},{"text":"Toilets clean and working"}]}
]$json$::jsonb
where not exists (select 1 from public.inspection_templates where name = 'Store HSE & Maintenance Audit');
