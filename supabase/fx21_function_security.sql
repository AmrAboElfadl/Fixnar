-- fx21: function security review before selling (idempotent)
-- * Re-applies the fx16 lockdown rule: no public function is callable by PUBLIC/anon,
--   except the two QR-page functions (public_asset_scan, is_public_asset_photo).
-- * public_asset_scan returns only what the public QR page needs:
--   no purchase date, no internal spec notes, no work-order titles (free text).
-- * can_see_store: only admins see every store. A user with no stores assigned now sees none
--   (before, "no stores" meant "all stores").
-- * Existing operations users with no stores get every store, so their access doesn't change.
-- * delete_user_account refuses to delete the last admin.

-- 1. Nothing callable by signed-out users except the QR functions
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname
           from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' loop
    if f.proname not in ('public_asset_scan', 'is_public_asset_photo') then
      execute format('revoke execute on function %s from public, anon', f.sig);
    end if;
  end loop;
end $$;
alter default privileges in schema public revoke execute on functions from public, anon;

-- 2. Public QR scan: safe fields only
create or replace function public.public_asset_scan(p_id uuid)
returns jsonb
language sql stable security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id',            a.id,
    'asset_code',    a.asset_code,
    'name',          a.name,
    'category',      a.category,
    'subcategory',   a.subcategory,
    'brand',         a.brand,
    'model',         a.model,
    'serial_number', a.serial_number,
    'status',        coalesce(a.status, 'operational'),
    'location',      a.location,
    'specs',         coalesce(a.specs, '{}'::jsonb) - 'notes' - 'spec_match',
    'photo_path',    a.photo_path,
    'store_name',    s.name,
    'updated_at',    a.updated_at,
    'open_jobs',     (select count(*) from work_orders w
                       where w.asset_id = a.id and w.status not in ('completed','closed')),
    'breakdowns',    (select count(*) from work_orders w
                       where w.asset_id = a.id and coalesce(w.wo_type, 'reactive') <> 'ppm'),
    'last_service',  (select max(coalesce(w.completed_at, w.closed_at)) from work_orders w
                       where w.asset_id = a.id and w.status in ('completed','closed')),
    'next_ppm',      (select min(p.next_due) from ppm_tasks p
                       where p.asset_id = a.id and coalesce(p.is_active, true)),
    'history',       coalesce((
                       select jsonb_agg(h order by h.created_at desc) from (
                         select w.priority, w.status, coalesce(w.wo_type, 'reactive') as wo_type,
                                w.created_at, coalesce(w.completed_at, w.closed_at) as done_at
                         from work_orders w where w.asset_id = a.id
                         order by w.created_at desc limit 10) h), '[]'::jsonb)
  )
  from assets a
  left join stores s on s.id = a.store_id
  where a.id = p_id
$$;
revoke execute on function public.public_asset_scan(uuid) from public;
grant  execute on function public.public_asset_scan(uuid) to anon, authenticated;

-- 3. Keep current operations users' access before closing the "no stores = all stores" fallback
insert into public.user_stores (user_id, store_id)
select p.id, s.id
from public.profiles p cross join public.stores s
where p.role = 'operations'
  and not exists (select 1 from public.user_stores u where u.user_id = p.id)
  and not exists (select 1 from public.store_technician_assignments t where t.technician_id = p.id)
  and p.store_id is null
on conflict (user_id, store_id) do nothing;

create or replace function public.can_see_store(p_store uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select public.is_admin() or p_store = any(public.my_store_ids())
$$;

-- 4. Never delete the last admin
create or replace function public.delete_user_account(p_user uuid)
returns void
language plpgsql security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then raise exception 'Only an admin can delete users'; end if;
  if p_user = auth.uid() then raise exception 'You cannot delete your own account'; end if;
  if (select role from public.profiles where id = p_user) = 'admin'
     and (select count(*) from public.profiles where role = 'admin') <= 1 then
    raise exception 'You cannot delete the last admin';
  end if;
  update public.work_orders set assigned_to = null where assigned_to = p_user;
  update public.work_orders set created_by = null where created_by = p_user;
  update public.ppm_tasks set assigned_to = null where assigned_to = p_user;
  update public.wo_updates set user_id = null where user_id = p_user;
  delete from auth.users where id = p_user;   -- cascades to profiles, user_stores, assignments
end $$;
revoke execute on function public.delete_user_account(uuid) from public, anon;
grant  execute on function public.delete_user_account(uuid) to authenticated;
