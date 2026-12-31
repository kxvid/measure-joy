-- Test-only confirmed short-notice policy. No scheduled job or live payment activation.
create or replace function public.record_event_deposit(p_id uuid,p_session text,p_amount integer)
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
  -- Send immediately for D14–16; late payments beyond D14 require reconciliation.
  if r.balance_cents > 0 and r.event_date-14 >= (clock_timestamp() at time zone 'America/Los_Angeles')::date then
    insert into public.event_booking_outbox(booking_id,purpose,not_before,payload)
    values(p_id,'balance_reminder',greatest(r.event_date-17,(clock_timestamp() at time zone 'America/Los_Angeles')::date),jsonb_build_object('balanceCents',r.balance_cents,'chargeDate',r.event_date-14))
    on conflict do nothing;
  end if;
  return true;
end $$;

create or replace function public.claim_event_dispatch(p_id uuid,p_purpose text,p_due date,p_amount integer)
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

