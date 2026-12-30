-- Replaces the stored wallet. Every rupee now belongs to one parcel: the sender pays per parcel,
-- the carrier pays a refundable deposit per parcel, refunds return to the original payment method,
-- and earnings are paid out to the carrier's bank or UPI after delivery.

do $$ begin
  if exists (select 1 from public.user_profiles where wallet_balance > 0 or locked_amount > 0) then
    raise exception 'Some users still have wallet money. Pay it back before removing the wallet.';
  end if;
end $$;

drop function public.pay_parcel_from_wallet(uuid, uuid);
drop function public.accept_parcel(uuid, uuid, uuid, numeric);
drop function public.deliver_parcel(uuid, uuid, text, numeric);
drop function public.cancel_delivery(uuid, uuid);
drop function public.cancel_parcel(uuid, uuid);
drop function public.apply_captured_payment(text, text, bigint, text);
drop function public.available_parcels(uuid);
drop function public.wallet_credit(uuid, numeric, text, uuid);
drop table public.wallet_transactions;
alter table public.user_profiles drop column wallet_balance, drop column locked_amount;
alter table public.user_profiles add column payout_ready boolean not null default false;

alter table public.payment_records drop constraint payment_records_purpose_check;
alter table public.payment_records add constraint payment_records_purpose_check check (purpose in ('parcel', 'deposit'));
alter table public.payment_records
  add column journey_id uuid references public.train_journeys(id) on delete set null,
  add column kept_at timestamptz, -- deposit kept because the carrier broke the terms
  add constraint payment_records_kept_check check (kept_at is null or purpose = 'deposit');

alter table public.parcel_requests drop column collateral_amount;
alter table public.parcel_requests
  add column deposit_payment_id uuid references public.payment_records(id),
  add column reserved_by uuid references public.user_profiles(id) on delete set null,
  add column reserved_until timestamptz;

-- At most one refund per payment, always for the full amount.
create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references public.payment_records(id) on delete restrict,
  reason text not null,
  status text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'done', 'failed')),
  razorpay_refund_id text unique,
  attempts int not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index refunds_open_idx on public.refunds (created_at) where status in ('queued', 'sending', 'failed');

create table public.payout_accounts (
  user_id uuid primary key references public.user_profiles(id) on delete cascade,
  method text not null check (method in ('upi', 'bank')),
  account_name text not null,
  upi_id text,
  account_number text,
  ifsc text,
  pan text not null check (pan ~ '^[A-Z]{5}\d{4}[A-Z]$'),
  updated_at timestamptz not null default now(),
  check (case method when 'upi' then upi_id is not null else account_number is not null and ifsc is not null end)
);

create table public.carrier_payouts (
  id uuid primary key default gen_random_uuid(),
  parcel_id uuid not null unique references public.parcel_requests(id) on delete restrict,
  carrier_id uuid not null references public.user_profiles(id) on delete restrict,
  amount numeric(10,2) not null check (amount > 0),
  status text not null default 'due' check (status in ('due', 'paid')),
  reference text,
  paid_to text,
  paid_by uuid references public.user_profiles(id) on delete set null,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  check (status = 'due' or (reference is not null and paid_at is not null))
);
create index carrier_payouts_carrier_idx on public.carrier_payouts (carrier_id, created_at desc);

-- Reached only through the API, which masks account details.
alter table public.refunds enable row level security;
alter table public.payout_accounts enable row level security;
alter table public.carrier_payouts enable row level security;

-- ---------------------------------------------------------------- operations

create function public.queue_refund(p_payment uuid, p_reason text) returns void
language sql set search_path = '' as $$
  insert into public.refunds (payment_id, reason) values (p_payment, p_reason) on conflict (payment_id) do nothing;
$$;

-- Hands out refunds that need sending, each to one caller at a time.
create function public.claim_refunds(p_limit int, p_force boolean default false)
returns table (id uuid, razorpay_payment_id text, amount_paise bigint, attempts int)
language sql set search_path = '' as $$
  with due as (
    select r.id from public.refunds r
    where (r.status = 'queued' and (p_force or r.attempts = 0 or r.updated_at < now() - interval '10 minutes'))
       or (r.status = 'failed' and p_force)
       or (r.status = 'sending' and r.updated_at < now() - interval '5 minutes')
    order by r.attempts, r.created_at limit p_limit for update skip locked
  ), taken as (
    update public.refunds r set status = 'sending', attempts = r.attempts + 1, updated_at = now()
    from due where r.id = due.id returning r.id, r.payment_id, r.attempts
  )
  select t.id, p.razorpay_payment_id, p.amount_paise, t.attempts
  from taken t join public.payment_records p on p.id = t.payment_id;
$$;

create function public.available_parcels(p_carrier uuid) returns table (
  parcel_id uuid, journey_id uuid, days_apart int, same_coach boolean,
  pickup_station text, drop_station text, weight numeric, length numeric, width numeric, height numeric,
  parcel_type text, description text, preferred_date date, estimated_fare numeric, created_at timestamptz,
  journey_date date, train_number text, train_name text
) language sql stable set search_path = '' as $$
  select distinct on (p.id)
    p.id, j.id, abs(j.journey_date - p.preferred_date), coalesce(j.coach_type = p.coach_type, false),
    p.pickup_station, p.drop_station, p.weight, p.length, p.width, p.height,
    p.parcel_type, p.description, p.preferred_date, p.estimated_fare, p.created_at,
    j.journey_date, j.train_number, j.train_name
  from public.parcel_requests p
  join public.train_journeys j on j.carrier_id = p_carrier and j.is_active
    and j.journey_date >= public.ist_today() and abs(j.journey_date - p.preferred_date) <= 7
  where p.status = 'SEARCHING_CARRIER' and p.sender_id <> p_carrier
    and (p.reserved_until is null or p.reserved_until < now() or p.reserved_by = p_carrier)
    and public.journey_covers(j.train_number, j.source_station_code, j.destination_station_code,
                              p.pickup_station_code, p.drop_station_code)
  order by p.id, abs(j.journey_date - p.preferred_date), j.journey_date;
$$;

-- Why this carrier cannot take this parcel, or null. Locks the carrier, then the parcel, so that
-- "one parcel at a time" and "one carrier per parcel" hold when requests arrive together.
create function public.accept_problem(p_carrier uuid, p_parcel uuid, p_journey uuid) returns text
language plpgsql set search_path = '' as $$
declare carrier public.user_profiles; parcel public.parcel_requests; j public.train_journeys;
begin
  select * into carrier from public.user_profiles where id = p_carrier for update;
  if not found or carrier.role is distinct from 'carrier' then return 'not_a_carrier'; end if;
  if exists (select 1 from public.parcel_requests where carrier_id = p_carrier and status in ('ACCEPTED', 'IN_TRANSIT')) then
    return 'already_carrying';
  end if;
  select * into parcel from public.parcel_requests where id = p_parcel for update;
  if not found or parcel.status <> 'SEARCHING_CARRIER' then return 'parcel_unavailable'; end if;
  if parcel.sender_id = p_carrier then return 'own_parcel'; end if;
  if parcel.reserved_until > now() and parcel.reserved_by <> p_carrier then return 'parcel_reserved'; end if;
  select * into j from public.train_journeys where id = p_journey and carrier_id = p_carrier and is_active for update;
  if not found or j.journey_date < public.ist_today() or abs(j.journey_date - parcel.preferred_date) > 7
     or not public.journey_covers(j.train_number, j.source_station_code, j.destination_station_code,
                                  parcel.pickup_station_code, parcel.drop_station_code) then
    return 'journey_mismatch';
  end if;
  return null;
end $$;

-- Keeps the parcel for one carrier while they pay the deposit.
create function public.reserve_parcel(p_carrier uuid, p_parcel uuid, p_journey uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare problem text := public.accept_problem(p_carrier, p_parcel, p_journey);
begin
  if problem is not null then return jsonb_build_object('ok', false, 'error', problem); end if;
  update public.parcel_requests set reserved_by = null, reserved_until = null where reserved_by = p_carrier and id <> p_parcel;
  update public.parcel_requests set reserved_by = p_carrier, reserved_until = now() + interval '10 minutes' where id = p_parcel;
  return jsonb_build_object('ok', true);
end $$;

-- Idempotent: checkout verification and the webhook may both call this. Money that can no longer
-- buy what it was meant for is queued for refund, never kept silently.
create function public.apply_captured_payment(p_order_id text, p_payment_id text, p_amount_paise bigint, p_method text)
returns jsonb language plpgsql set search_path = '' as $$
declare rec public.payment_records; parcel public.parcel_requests; carrier public.user_profiles; j public.train_journeys; problem text;
begin
  select * into rec from public.payment_records where razorpay_order_id = p_order_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'payment_not_found'); end if;
  if rec.status = 'captured' then
    return jsonb_build_object('ok', true, 'already_applied', true,
      'refunded', exists (select 1 from public.refunds where payment_id = rec.id));
  end if;
  if rec.amount_paise <> p_amount_paise then return jsonb_build_object('ok', false, 'error', 'amount_mismatch'); end if;
  update public.payment_records
    set status = 'captured', razorpay_payment_id = p_payment_id, payment_method = p_method, updated_at = now()
    where id = rec.id;

  if rec.purpose = 'parcel' then
    select * into parcel from public.parcel_requests where id = rec.parcel_request_id for update;
    if parcel.id is not null and parcel.status = 'PENDING_PAYMENT' then
      perform public.open_parcel(parcel.id);
      return jsonb_build_object('ok', true, 'refunded', false);
    end if;
    perform public.queue_refund(rec.id, 'This parcel was already paid for or closed');
    return jsonb_build_object('ok', true, 'refunded', true);
  end if;

  problem := public.accept_problem(rec.user_id, rec.parcel_request_id, rec.journey_id);
  if problem is not null then
    perform public.queue_refund(rec.id, 'The parcel was no longer available');
    perform public.notify_user(rec.user_id, 'deposit_refund', 'Deposit being refunded',
      'The parcel was no longer available, so your deposit is going back to your original payment method.', rec.parcel_request_id);
    return jsonb_build_object('ok', true, 'refunded', true);
  end if;

  select * into carrier from public.user_profiles where id = rec.user_id;
  select * into parcel from public.parcel_requests where id = rec.parcel_request_id;
  select * into j from public.train_journeys where id = rec.journey_id;
  update public.parcel_requests
    set status = 'ACCEPTED', carrier_id = carrier.id, matched_journey_id = j.id, deposit_payment_id = rec.id,
        reserved_by = null, reserved_until = null, accepted_at = now(), updated_at = now()
    where id = parcel.id;
  insert into public.parcel_secrets (parcel_id, delivery_otp)
  values (parcel.id, lpad(((('x' || substr(md5(gen_random_uuid()::text), 1, 8))::bit(32)::bigint) % 1000000)::text, 6, '0'))
  on conflict (parcel_id) do update set delivery_otp = excluded.delivery_otp, failed_attempts = 0, locked_until = null;
  perform public.log_parcel(parcel.id, 'ACCEPTED', 'Accepted by ' || trim(carrier.first_name || ' ' || carrier.last_name), 'CARRIER');
  perform public.notify_user(parcel.sender_id, 'parcel_accepted', 'Your parcel has a carrier',
    trim(carrier.first_name || ' ' || carrier.last_name) || ' will carry it on train ' || j.train_number || ' on '
    || to_char(j.journey_date, 'DD Mon YYYY') || '. Share the delivery code only with your receiver.', parcel.id);
  return jsonb_build_object('ok', true, 'refunded', false);
end $$;

-- Settles the carrier's deposit: refunded, or kept when they broke the terms.
create function public.settle_deposit(p_payment uuid, p_keep boolean, p_reason text) returns void
language plpgsql set search_path = '' as $$
begin
  if p_payment is null then return; end if;
  if p_keep then
    update public.payment_records set kept_at = now(), updated_at = now() where id = p_payment;
  else
    perform public.queue_refund(p_payment, p_reason);
  end if;
end $$;

create function public.deliver_parcel(p_carrier uuid, p_parcel uuid, p_otp text, p_carrier_share numeric)
returns jsonb language plpgsql set search_path = '' as $$
declare parcel public.parcel_requests; secret public.parcel_secrets; earned numeric;
begin
  select * into parcel from public.parcel_requests where id = p_parcel and carrier_id = p_carrier for update;
  if not found or parcel.status <> 'IN_TRANSIT' then return jsonb_build_object('ok', false, 'error', 'wrong_status'); end if;
  select * into secret from public.parcel_secrets where parcel_id = p_parcel for update;
  if secret.locked_until > now() then return jsonb_build_object('ok', false, 'error', 'otp_locked'); end if;
  if secret.delivery_otp is distinct from p_otp then
    update public.parcel_secrets set
      failed_attempts = case when failed_attempts >= 4 then 0 else failed_attempts + 1 end,
      locked_until = case when failed_attempts >= 4 then now() + interval '15 minutes' end
      where parcel_id = p_parcel;
    return jsonb_build_object('ok', false, 'error', 'wrong_otp');
  end if;

  earned := round(parcel.estimated_fare * p_carrier_share, 2);
  update public.parcel_requests set status = 'DELIVERED', delivered_at = now(), updated_at = now() where id = p_parcel;
  insert into public.carrier_payouts (parcel_id, carrier_id, amount) values (p_parcel, p_carrier, earned);
  perform public.settle_deposit(parcel.deposit_payment_id, false, 'Parcel delivered');
  perform public.log_parcel(p_parcel, 'DELIVERED', 'Delivered at ' || parcel.drop_station, 'CARRIER');
  perform public.notify_user(parcel.sender_id, 'parcel_delivered', 'Parcel delivered', 'Your parcel reached ' || parcel.receiver_name || '.', p_parcel);
  return jsonb_build_object('ok', true, 'payout', earned);
end $$;

-- Puts an accepted parcel back on the market.
create function public.reopen_parcel(p_parcel uuid, p_keep_deposit boolean, p_message text, p_by text) returns void
language plpgsql set search_path = '' as $$
declare parcel public.parcel_requests;
begin
  select * into parcel from public.parcel_requests where id = p_parcel;
  perform public.settle_deposit(parcel.deposit_payment_id, p_keep_deposit, 'Delivery cancelled in time');
  delete from public.parcel_secrets where parcel_id = p_parcel;
  update public.parcel_requests
    set status = 'SEARCHING_CARRIER', carrier_id = null, matched_journey_id = null, deposit_payment_id = null, accepted_at = null, updated_at = now()
    where id = p_parcel;
  perform public.log_parcel(p_parcel, 'SEARCHING_CARRIER', p_message || ' Looking for another carrier.', p_by);
  perform public.notify_user(parcel.sender_id, 'carrier_cancelled', 'Your parcel needs a new carrier',
    p_message || ' We are looking for another one. You can also cancel for a full refund.', p_parcel);
end $$;

-- Carrier backs out before pickup. The deposit is kept within 24 hours of departure.
create function public.cancel_delivery(p_carrier uuid, p_parcel uuid)
returns jsonb language plpgsql set search_path = '' as $$
declare parcel public.parcel_requests; j public.train_journeys; late boolean;
begin
  select * into parcel from public.parcel_requests where id = p_parcel and carrier_id = p_carrier for update;
  if not found or parcel.status <> 'ACCEPTED' then return jsonb_build_object('ok', false, 'error', 'wrong_status'); end if;
  select * into j from public.train_journeys where id = parcel.matched_journey_id;
  late := coalesce((j.journey_date + coalesce(j.departure_time, time '00:00')) at time zone 'Asia/Kolkata' < now() + interval '24 hours', false);
  perform public.reopen_parcel(p_parcel, late, 'The carrier cancelled.', 'CARRIER');
  return jsonb_build_object('ok', true, 'deposit_kept', late);
end $$;

create function public.refund_sender(p_parcel uuid, p_reason text) returns void
language sql set search_path = '' as $$
  select public.queue_refund(p.id, p_reason) from public.payment_records p
  where p.parcel_request_id = p_parcel and p.purpose = 'parcel' and p.status = 'captured';
  update public.parcel_requests set status = 'CANCELLED', payment_status = 'REFUNDED', updated_at = now() where id = p_parcel;
$$;

-- Sender cancels before anyone has accepted.
create function public.cancel_parcel(p_sender uuid, p_parcel uuid)
returns jsonb language plpgsql set search_path = '' as $$
declare parcel public.parcel_requests;
begin
  select * into parcel from public.parcel_requests where id = p_parcel and sender_id = p_sender for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'parcel_not_found'); end if;
  if parcel.status = 'PENDING_PAYMENT' then
    delete from public.parcel_requests where id = p_parcel;
    return jsonb_build_object('ok', true, 'refunded', 0);
  elsif parcel.status = 'SEARCHING_CARRIER' then
    if parcel.reserved_until > now() then return jsonb_build_object('ok', false, 'error', 'being_accepted'); end if;
    perform public.refund_sender(p_parcel, 'Cancelled by sender');
    perform public.log_parcel(p_parcel, 'CANCELLED', 'Cancelled by sender. The fee is being refunded.', 'SENDER');
    return jsonb_build_object('ok', true, 'refunded', parcel.estimated_fare);
  end if;
  return jsonb_build_object('ok', false, 'error', 'not_cancellable');
end $$;

-- An admin closes a delivery that went wrong: the carrier never came, or the parcel was lost.
create function public.resolve_parcel(p_parcel uuid, p_outcome text, p_keep_deposit boolean)
returns jsonb language plpgsql set search_path = '' as $$
declare parcel public.parcel_requests;
begin
  select * into parcel from public.parcel_requests where id = p_parcel for update;
  if p_outcome = 'reopen' and parcel.status = 'ACCEPTED' then
    perform public.reopen_parcel(p_parcel, p_keep_deposit, 'The carrier did not collect the parcel.', 'SYSTEM');
  elsif p_outcome = 'refund' and parcel.status in ('ACCEPTED', 'IN_TRANSIT') then
    perform public.settle_deposit(parcel.deposit_payment_id, p_keep_deposit, 'Delivery closed by support');
    perform public.refund_sender(p_parcel, 'Delivery failed');
    perform public.log_parcel(p_parcel, 'CANCELLED', 'Delivery failed. The fee is being refunded.', 'SYSTEM');
    perform public.notify_user(parcel.sender_id, 'parcel_failed', 'Delivery failed',
      'We could not complete this delivery. Your fee is going back to your original payment method.', p_parcel);
  else
    return jsonb_build_object('ok', false, 'error', 'wrong_status');
  end if;
  perform public.notify_user(parcel.carrier_id, 'delivery_closed', 'Delivery closed by support',
    case when p_keep_deposit then 'Your deposit was kept because the delivery was not completed.'
         else 'Your deposit is going back to your original payment method.' end, p_parcel);
  return jsonb_build_object('ok', true);
end $$;

create function public.save_payout_account(p_user uuid, p_method text, p_name text, p_upi text, p_account text, p_ifsc text, p_pan text)
returns void language plpgsql set search_path = '' as $$
begin
  insert into public.payout_accounts as a (user_id, method, account_name, upi_id, account_number, ifsc, pan)
  values (p_user, p_method, p_name, p_upi, p_account, p_ifsc, p_pan)
  on conflict (user_id) do update set method = excluded.method, account_name = excluded.account_name, upi_id = excluded.upi_id,
    account_number = excluded.account_number, ifsc = excluded.ifsc, pan = excluded.pan, updated_at = now();
  update public.user_profiles set payout_ready = true, updated_at = now() where id = p_user;
  perform public.notify_user(p_user, 'payout_details', 'Payout details updated',
    'If you did not change where your earnings are paid, contact support straight away.', null);
end $$;

create function public.mark_payout_paid(p_admin uuid, p_payout uuid, p_reference text)
returns jsonb language plpgsql set search_path = '' as $$
declare payout public.carrier_payouts; account public.payout_accounts;
begin
  select * into payout from public.carrier_payouts where id = p_payout for update;
  if not found or payout.status <> 'due' then return jsonb_build_object('ok', false, 'error', 'payout_closed'); end if;
  select * into account from public.payout_accounts where user_id = payout.carrier_id;
  update public.carrier_payouts
    set status = 'paid', reference = p_reference, paid_by = p_admin, paid_at = now(),
        paid_to = coalesce(account.upi_id, account.ifsc || ' ' || account.account_number)
    where id = p_payout;
  perform public.notify_user(payout.carrier_id, 'payout_paid', 'You have been paid',
    'We sent ₹' || payout.amount || ' to your account. Reference: ' || p_reference || '.', payout.parcel_id);
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- permissions
-- New objects start with Supabase's default grants, so close everything and reopen what is public.
revoke all on public.refunds, public.payout_accounts, public.carrier_payouts from anon, authenticated;
grant all on public.refunds, public.payout_accounts, public.carrier_payouts to service_role;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
grant execute on function public.search_stations(text), public.station_distance(text, text) to anon, authenticated;
grant execute on function public.ensure_profile() to authenticated;
