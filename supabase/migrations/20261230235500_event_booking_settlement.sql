-- Isolated test-only settlement ledger. An ambiguous operation fences every
-- later settlement on the same booking until a human reconciles the provider.
create table public.event_booking_settlements (
  booking_id uuid not null references public.event_booking_quotes(id),
  operation_key text not null check(length(operation_key)<=100),
  kind text not null check(kind in ('fallback','camera','gallery','cancel','release')),
  plan jsonb not null,
  outcome text not null default 'started' check(outcome in ('started','confirmed','indeterminate')),
  receipts jsonb not null default '[]',
  created_at timestamptz not null default clock_timestamp(),
  finished_at timestamptz,
  primary key(booking_id,operation_key)
);
alter table public.event_booking_settlements enable row level security;
revoke all on public.event_booking_settlements from public,anon,authenticated;
grant select,insert,update on public.event_booking_settlements to service_role;
create function public.claim_event_settlement(p_id uuid,p_key text,p_kind text,p_plan jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare r public.event_booking_quotes%rowtype;
begin
  select * into r from public.event_booking_quotes where id=p_id for update;
  if not found or r.state<>'paid' or (p_plan->>'ledgerCount')::integer is distinct from (select count(*)::integer from public.event_booking_settlements where booking_id=p_id) or p_kind not in ('fallback','camera','gallery','cancel','release') or
    exists(select from public.event_booking_settlements where booking_id=p_id and outcome<>'confirmed') or
    exists(select from public.event_booking_dispatches where booking_id=p_id and outcome='started') then return false; end if;
  if p_kind in ('fallback','camera','cancel','release') and exists(
    select from public.event_booking_settlements where booking_id=p_id and kind=p_kind
  ) then return false; end if;
  insert into public.event_booking_settlements(booking_id,operation_key,kind,plan)
    values(p_id,p_key,p_kind,p_plan) on conflict do nothing;
  if not found then return false; end if;
  if p_kind='cancel' then update public.event_booking_quotes set state='cancelled' where id=p_id; end if;
  return true;
end $$;
create function public.finish_event_settlement(p_id uuid,p_key text,p_outcome text,p_receipts jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if p_outcome not in ('confirmed','indeterminate') then return false; end if;
  update public.event_booking_settlements set outcome=p_outcome,receipts=p_receipts,finished_at=clock_timestamp()
    where booking_id=p_id and operation_key=p_key and outcome='started';
  return found;
end $$;
revoke all on function public.claim_event_settlement(uuid,text,text,jsonb),public.finish_event_settlement(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.claim_event_settlement(uuid,text,text,jsonb),public.finish_event_settlement(uuid,text,text,jsonb) to service_role;

create or replace function public.claim_event_dispatch(p_id uuid,p_purpose text,p_due date,p_amount integer)
returns boolean language plpgsql security invoker set search_path='' as $$
declare r public.event_booking_quotes%rowtype; today date; paid_day date;
begin
  select * into r from public.event_booking_quotes where id=p_id for update;
  if not found or r.state<>'paid' or exists(select from public.event_booking_settlements where booking_id=p_id and outcome<>'confirmed') then return false; end if;
  today:=(clock_timestamp() at time zone 'America/Los_Angeles')::date;
  paid_day:=(r.paid_at at time zone 'America/Los_Angeles')::date;
  if p_purpose='confirmation' then
    if p_due is distinct from paid_day or today<paid_day then return false; end if;
  elsif p_purpose='hold_placed' then
    if p_due is distinct from today or today<>r.event_date-1 or not exists(
      select from public.event_booking_dispatches where booking_id=p_id and purpose='camera_hold' and outcome='confirmed'
    ) then return false; end if;
  else
    if (r.balance_cents>0 and paid_day>r.event_date-14) or p_due is distinct from today then return false; end if;
    if p_purpose='balance_reminder' then
      if today<>greatest(r.event_date-17,paid_day) or r.balance_cents=0 then return false; end if;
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

