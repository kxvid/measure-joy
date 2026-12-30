-- Preserve the existing UUID, password hash, publication and QR state. In
-- ordinary mode the original 30-day bound continues to apply to every row.
alter table public.event_galleries
  add column sample_confirmed_at timestamptz;
-- The original expiry constraint was unnamed; identify its expression, not an assumed name.
do $$
declare existing text;
begin
  select conname into strict existing from pg_constraint
    where conrelid='public.event_galleries'::regclass and contype='c'
      and pg_get_constraintdef(oid) like '%expires_at%created_at%';
  execute format('alter table public.event_galleries drop constraint %I',existing);
end $$;
alter table public.event_galleries
  add constraint event_galleries_retention check (
    (sample_confirmed_at is null and expires_at <= created_at + interval '720 hours')
    or (sample_confirmed_at is not null and expires_at <= sample_confirmed_at + interval '180 days')
  );

-- A renewal takes a row lock and uses the actual clock after acquiring it.
-- Never renew an expired row: cleanup may already be deleting its objects.
create function public.change_sample_gallery(p_id uuid, p_keep boolean)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare current_row public.event_galleries%rowtype; t timestamptz;
begin
  select * into current_row from public.event_galleries where id=p_id for update;
  if not found then return false; end if;
  t := clock_timestamp();
  if current_row.expires_at <= t then return false; end if;
  if p_keep then
    if not current_row.published or not exists(
      select from public.event_photos where gallery_id=p_id and state='ready'
    ) or exists(select from public.event_photos where gallery_id=p_id and state='pending') then
      return false;
    end if;
    update public.event_galleries set sample_confirmed_at=t,
      expires_at=greatest(expires_at,t+interval '180 days') where id=p_id;
  else
    if current_row.sample_confirmed_at is null then return false; end if;
    update public.event_galleries set expires_at=t, featured=false where id=p_id;
  end if;
  return true;
end $$;

-- A retained sample is a reviewed set, so block new reservations. Delete
-- individual photos normally; an administrator can create a new sample.
create or replace function public.reserve_event_photo(p_id uuid) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare photo uuid;
begin
  perform 1 from public.event_galleries where id=p_id
    and sample_confirmed_at is null and expires_at > clock_timestamp() + interval '3 minutes' for update;
  if not found or (select count(*) from public.event_photos where gallery_id=p_id and state <> 'removing') >= 500 then
    return null;
  end if;
  insert into public.event_photos(gallery_id) values(p_id) returning id into photo;
  return photo;
end $$;
revoke all on function public.change_sample_gallery(uuid,boolean) from public,anon,authenticated;
grant execute on function public.change_sample_gallery(uuid,boolean) to service_role;
