-- Sandbox booking foundation. Do not schedule payment/notice workers or
-- enable public checkout until contract terms and payment operations are approved.
create table public.event_booking_quotes (
  id uuid primary key default gen_random_uuid(),
  token_hash text unique not null check (length(token_hash)=64),
  event_date date not null,
  quote jsonb not null,
  deposit_cents integer not null check (deposit_cents>0),
  balance_cents integer not null check (balance_cents>=0),
  expires_at timestamptz not null,
  signed_agreement jsonb,
  stripe_session_id text unique,
  paid_at timestamptz,
  state text not null default 'approved' check(state in ('approved','signed','paid','expired')),
  check (state not in ('signed','paid') or signed_agreement is not null),
  check (state<>'paid' or (paid_at is not null and stripe_session_id is not null))
);
-- Conservative one-event-per-date reservation until the owner confirms capacity.
create unique index event_booking_active_date on public.event_booking_quotes(event_date) where state in ('approved','signed','paid');
create table public.event_booking_outbox (
  booking_id uuid not null references public.event_booking_quotes(id),
  purpose text not null check(purpose in ('confirmation','balance_reminder','hold_placed')),
  not_before date not null,
  payload jsonb not null,
  primary key (booking_id,purpose),
  created_at timestamptz not null default clock_timestamp()
);
alter table public.event_booking_quotes enable row level security;
alter table public.event_booking_outbox enable row level security;
revoke all on public.event_booking_quotes,public.event_booking_outbox from public,anon,authenticated;
grant select,insert,update on public.event_booking_quotes to service_role;
grant select,insert on public.event_booking_outbox to service_role;

-- Accept exactly one immutable agreement; retries must read the same record.
create function public.sign_event_booking(p_token_hash text,p_agreement jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare r public.event_booking_quotes%rowtype;
begin
  select * into r from public.event_booking_quotes where token_hash=p_token_hash for update;
  if not found or r.expires_at<=clock_timestamp() then return null; end if;
  if r.state='approved' then
    update public.event_booking_quotes set state='signed',signed_agreement=p_agreement where id=r.id;
  elsif r.state='signed' then
    -- A second submission must not change the archived agreement. Ignore
    -- server-generated timestamp in comparing otherwise identical retries.
    if (r.signed_agreement-'acceptedAt')<>(p_agreement-'acceptedAt') then return null; end if;
  else return null;
  end if;
  return r.id;
end $$;

-- Bind the immutable payment identity once (Stripe create uses idempotency).
create function public.bind_event_booking_session(p_id uuid,p_session text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if p_session is null or p_session not like 'cs_test_%' then return false; end if;
  update public.event_booking_quotes set stripe_session_id=p_session
    where id=p_id and state='signed' and expires_at>clock_timestamp()
      and (stripe_session_id is null or stripe_session_id=p_session);
  return found;
end $$;

-- One transaction records exactly one paid deposit and the two durable
-- notification intents. No email sending here. Hold note is a separate intent
-- only after authorization; never generated merely by the event date.
create function public.record_event_deposit(p_id uuid,p_session text,p_amount integer)
returns boolean language plpgsql security invoker set search_path='' as $$
declare r public.event_booking_quotes%rowtype;
begin
  select * into r from public.event_booking_quotes where id=p_id for update;
  if not found or r.stripe_session_id is distinct from p_session or r.deposit_cents is distinct from p_amount then return false; end if;
  if r.state='paid' then return true; end if;
  if r.state<>'signed' then return false; end if;
  update public.event_booking_quotes set state='paid',paid_at=clock_timestamp() where id=p_id;
  insert into public.event_booking_outbox(booking_id,purpose,not_before,payload)
  values(p_id,'confirmation',(clock_timestamp() at time zone 'America/Los_Angeles')::date,
    jsonb_build_object('quote',r.quote,'agreement',r.signed_agreement))
  on conflict do nothing;
  -- No retroactive reminder on short-notice payments. These require manual review.
  if r.event_date-17 >= (clock_timestamp() at time zone 'America/Los_Angeles')::date then
    insert into public.event_booking_outbox(booking_id,purpose,not_before,payload)
    values(p_id,'balance_reminder',r.event_date-17,jsonb_build_object('balanceCents',r.balance_cents,'chargeDate',r.event_date-14))
    on conflict do nothing;
  end if;
  return true;
end $$;
revoke all on function public.sign_event_booking(text,jsonb),public.bind_event_booking_session(uuid,text),public.record_event_deposit(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.sign_event_booking(text,jsonb),public.bind_event_booking_session(uuid,text),public.record_event_deposit(uuid,text,integer) to service_role;
