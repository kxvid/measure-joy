-- Test-only operations. No scheduled job is installed. A started claim is
-- never reset automatically: a provider timeout can have moved money.
alter table public.event_booking_quotes drop constraint event_booking_quotes_state_check;
alter table public.event_booking_quotes add constraint event_booking_quotes_state_check
  check(state in ('approved','signed','paid','expired','cancelled','reschedule_review'));
create table public.event_booking_dispatches (
  booking_id uuid not null references public.event_booking_quotes(id),
  purpose text not null check(purpose in ('confirmation','balance_reminder','balance_charge','camera_hold','hold_placed')),
  outcome text not null default 'started' check(outcome in ('started','confirmed','declined','indeterminate')),
  provider_id text,
  claimed_at timestamptz not null default clock_timestamp(),
  finished_at timestamptz,
  primary key(booking_id,purpose)
);
alter table public.event_booking_dispatches enable row level security;
revoke all on public.event_booking_dispatches from public,anon,authenticated;
grant select,insert,update on public.event_booking_dispatches to service_role;

create function public.claim_event_dispatch(p_id uuid,p_purpose text,p_due date,p_amount integer)
returns boolean language plpgsql security invoker set search_path='' as $$
declare r public.event_booking_quotes%rowtype; today date; paid_day date;
begin
  select * into r from public.event_booking_quotes where id=p_id for update;
  if not found or r.state<>'paid' then return false; end if;
  today:=(clock_timestamp() at time zone 'America/Los_Angeles')::date;
  paid_day:=(r.paid_at at time zone 'America/Los_Angeles')::date;
  if p_purpose='confirmation' then
    if p_due is distinct from paid_day or today<paid_day then return false; end if;
  elsif p_purpose='hold_placed' then
    if p_due is distinct from today or today<>r.event_date-1 or not exists(
      select from public.event_booking_dispatches where booking_id=p_id and purpose='camera_hold' and outcome='confirmed'
    ) then return false; end if;
  else
    if paid_day>r.event_date-17 or p_due is distinct from today then return false; end if;
    if p_purpose='balance_reminder' then
      if today<>r.event_date-17 or r.balance_cents=0 then return false; end if;
    elsif p_purpose='balance_charge' then
      if today<>r.event_date-14 or p_amount is distinct from r.balance_cents or r.balance_cents=0 or not exists(
        select from public.event_booking_dispatches where booking_id=p_id and purpose='balance_reminder' and outcome='confirmed'
      ) then return false; end if;
    elsif p_purpose='camera_hold' then
      if today<>r.event_date-1 or p_amount is distinct from 25000 or (r.balance_cents>0 and not exists(
        select from public.event_booking_dispatches where booking_id=p_id and purpose='balance_charge' and outcome='confirmed'
      )) then return false; end if;
    else return false;
    end if;
  end if;
  if p_purpose in ('confirmation','balance_reminder','hold_placed') and not exists(
    select from public.event_booking_outbox where booking_id=p_id and purpose=p_purpose and not_before<=today
  ) then return false; end if;
  insert into public.event_booking_dispatches(booking_id,purpose) values(p_id,p_purpose) on conflict do nothing;
  return found;
end $$;

create function public.finish_event_dispatch(p_id uuid,p_purpose text,p_outcome text,p_provider_id text,p_hold_notice boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
declare r public.event_booking_quotes%rowtype;
begin
  if p_outcome is null or p_outcome not in ('confirmed','declined','indeterminate') or
    (p_outcome='confirmed' and coalesce(length(p_provider_id),0)=0) or
    (p_hold_notice and (p_purpose<>'camera_hold' or p_outcome<>'confirmed')) then return false; end if;
  select * into r from public.event_booking_quotes where id=p_id for update;
  if not found then return false; end if;
  update public.event_booking_dispatches set outcome=p_outcome,provider_id=p_provider_id,finished_at=clock_timestamp()
    where booking_id=p_id and purpose=p_purpose and outcome='started';
  if not found then return false; end if;
  if p_hold_notice and r.state='paid' then
    insert into public.event_booking_outbox(booking_id,purpose,not_before,payload) values(p_id,'hold_placed',
      (clock_timestamp() at time zone 'America/Los_Angeles')::date,jsonb_build_object('holdCents',25000,'providerId',p_provider_id))
      on conflict do nothing;
  end if;
  return true;
end $$;
revoke all on function public.claim_event_dispatch(uuid,text,date,integer),public.finish_event_dispatch(uuid,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.claim_event_dispatch(uuid,text,date,integer),public.finish_event_dispatch(uuid,text,text,text,boolean) to service_role;
