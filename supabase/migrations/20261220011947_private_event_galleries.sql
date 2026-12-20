-- Only the application service role can read even the album names.
create table public.event_galleries (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 80),
  password_hash text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '720 hours'),
  published boolean not null default false,
  featured boolean not null default false check (not featured or published),
  check (expires_at <= created_at + interval '720 hours')
);
create unique index event_galleries_featured on public.event_galleries(featured) where featured;
create index event_galleries_expiry on public.event_galleries(expires_at);

-- A durable reservation precedes each Storage write. Even a crashed upload
-- can be reclaimed without listing the bucket or deleting unrelated files.
create table public.event_photos (
  id uuid primary key default gen_random_uuid(),
  gallery_id uuid not null references public.event_galleries(id) on delete restrict,
  created_at timestamptz not null default now(),
  state text not null default 'pending' check (state in ('pending','ready','removing'))
);
create index event_photos_album on public.event_photos(gallery_id,created_at);
alter table public.event_photos enable row level security;
alter table public.event_galleries enable row level security;
revoke all on public.event_galleries, public.event_photos from public, anon, authenticated;
grant select,insert,update,delete on public.event_galleries, public.event_photos to service_role;

-- Serialize concurrent swaps of the single QR destination. Previously
-- published albums remain available to invited guests until their own expiry.
create function public.feature_event_gallery(p_id uuid) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(92360112);
  perform 1 from public.event_galleries where id=p_id and expires_at > now() for update;
  if not found or not exists(select from public.event_photos where gallery_id=p_id and state='ready') then
    return false;
  end if;
  update public.event_galleries set featured=false where featured;
  update public.event_galleries set featured=true, published=true where id=p_id;
  return true;
end $$;

create function public.reserve_event_photo(p_id uuid) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare photo uuid;
begin
  perform 1 from public.event_galleries where id=p_id and expires_at > now() + interval '3 minutes' for update;
  if not found or (select count(*) from public.event_photos where gallery_id=p_id and state <> 'removing') >= 500 then
    return null;
  end if;
  insert into public.event_photos(gallery_id) values(p_id) returning id into photo;
  return photo;
end $$;

-- Only return rows that can safely be removed. A missed or interrupted
-- cleanup run leaves the reservations intact for the next run.
create function public.expired_event_photos() returns table(gallery_id uuid, id uuid)
language sql stable security invoker set search_path = '' as $$
  select p.gallery_id,p.id from public.event_photos p
  join public.event_galleries g on g.id=p.gallery_id
  where p.state='removing' or g.expires_at <= now()
    or (p.state='pending' and p.created_at < now()-interval '1 hour')
  order by g.expires_at,p.created_at limit 100;
$$;

create function public.prune_event_galleries() returns void
language sql security invoker set search_path = '' as $$
  delete from public.event_galleries g where expires_at <= now()
    and not exists(select from public.event_photos p where p.gallery_id=g.id);
$$;

revoke all on function public.feature_event_gallery(uuid), public.reserve_event_photo(uuid),
  public.expired_event_photos(), public.prune_event_galleries() from public,anon,authenticated;
grant execute on function public.feature_event_gallery(uuid), public.reserve_event_photo(uuid),
  public.expired_event_photos(), public.prune_event_galleries() to service_role;
