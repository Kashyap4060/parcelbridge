-- Parcel Bridge baseline schema. Run once on an empty Supabase project.
--
-- Security model
--   * Browsers may read their own rows and edit a few harmless profile columns.
--   * Everything touching money, parcel status or another user goes through the
--     service-role functions below, called by the Next.js API after it has
--     verified the caller's access token.

-- ---------------------------------------------------------------- tables

create table public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  first_name text not null default '',
  last_name text not null default '',
  phone_number text,
  role text check (role in ('sender', 'carrier')),
  is_admin boolean not null default false,
  is_email_verified boolean not null default false,
  is_phone_verified boolean not null default false,
  is_aadhaar_verified boolean not null default false,
  aadhaar_last4 text check (aadhaar_last4 ~ '^\d{4}$'),
  aadhaar_name text,
  aadhaar_verified_at timestamptz,
  date_of_birth date,
  address text,
  wallet_balance numeric(12,2) not null default 0 check (wallet_balance >= 0),
  locked_amount numeric(12,2) not null default 0 check (locked_amount >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.railway_stations (
  code text primary key,
  name text not null
);

create table public.train_stops (
  train_no text not null,
  sequence int not null,
  station_code text not null,
  distance_km numeric(8,2) not null,
  arrival_time time,
  departure_time time,
  primary key (train_no, sequence)
);
create index train_stops_station_idx on public.train_stops (station_code, train_no);

create table public.train_journeys (
  id uuid primary key default gen_random_uuid(),
  carrier_id uuid not null references public.user_profiles(id) on delete cascade,
  pnr text not null check (pnr ~ '^\d{10}$'),
  pnr_verified boolean not null default false,
  train_number text not null,
  train_name text,
  source_station text not null,
  source_station_code text not null,
  destination_station text not null,
  destination_station_code text not null,
  journey_date date not null,
  departure_time time,
  arrival_date date,
  arrival_time time,
  coach_type text,
  coach_number text,
  seat_number text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (source_station_code <> destination_station_code)
);
create index train_journeys_carrier_idx on public.train_journeys (carrier_id, journey_date);
create unique index train_journeys_active_pnr_idx on public.train_journeys (pnr) where is_active;

create table public.parcel_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.user_profiles(id) on delete restrict,
  carrier_id uuid references public.user_profiles(id) on delete restrict,
  matched_journey_id uuid references public.train_journeys(id) on delete set null,
  pickup_station text not null,
  pickup_station_code text not null,
  drop_station text not null,
  drop_station_code text not null,
  weight numeric(6,2) not null check (weight > 0),
  length numeric(6,2) not null check (length > 0),
  width numeric(6,2) not null check (width > 0),
  height numeric(6,2) not null check (height > 0),
  parcel_type text not null,
  description text,
  receiver_name text not null,
  receiver_phone text not null,
  preferred_date date not null,
  coach_type text,
  estimated_fare numeric(10,2) not null check (estimated_fare > 0),
  fee_breakdown jsonb,
  collateral_amount numeric(10,2) not null default 0,
  status text not null default 'PENDING_PAYMENT' check (status in
    ('PENDING_PAYMENT', 'SEARCHING_CARRIER', 'ACCEPTED', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED')),
  payment_status text not null default 'PENDING' check (payment_status in
    ('PENDING', 'SUCCESSFUL', 'FAILED', 'REFUNDED')),
  accepted_at timestamptz,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (pickup_station_code <> drop_station_code)
);
create index parcel_requests_sender_idx on public.parcel_requests (sender_id, created_at desc);
create index parcel_requests_carrier_idx on public.parcel_requests (carrier_id, status);
create index parcel_requests_searching_idx on public.parcel_requests (preferred_date) where status = 'SEARCHING_CARRIER';

-- Delivery codes live apart from parcel_requests so a carrier can never read them.
create table public.parcel_secrets (
  parcel_id uuid primary key references public.parcel_requests(id) on delete cascade,
  delivery_otp text not null,
  failed_attempts int not null default 0,
  locked_until timestamptz
);

create table public.parcel_status_history (
  id uuid primary key default gen_random_uuid(),
  parcel_id uuid not null references public.parcel_requests(id) on delete cascade,
  status text not null,
  message text not null,
  updated_by text not null check (updated_by in ('SENDER', 'CARRIER', 'SYSTEM')),
  timestamp timestamptz not null default clock_timestamp()
);
create index parcel_status_history_idx on public.parcel_status_history (parcel_id, timestamp);

create table public.payment_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete restrict,
  parcel_request_id uuid references public.parcel_requests(id) on delete set null,
  purpose text not null check (purpose in ('parcel', 'wallet_topup')),
  razorpay_order_id text not null unique,
  razorpay_payment_id text unique,
  amount_paise bigint not null check (amount_paise > 0),
  currency text not null default 'INR',
  status text not null default 'created' check (status in ('created', 'captured', 'failed')),
  payment_method text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payment_records_user_idx on public.payment_records (user_id, created_at desc);

create table public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete restrict,
  type text not null check (type in ('CREDIT', 'DEBIT', 'LOCK', 'UNLOCK', 'FORFEIT')),
  amount numeric(12,2) not null check (amount > 0),
  description text not null,
  status text not null default 'SUCCESS',
  related_parcel_id uuid references public.parcel_requests(id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);
create index wallet_transactions_user_idx on public.wallet_transactions (user_id, created_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  type text not null,
  title text not null,
  message text not null,
  data jsonb not null default '{}',
  is_read boolean not null default false,
  created_at timestamptz not null default clock_timestamp()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.aadhaar_otp_requests (
  request_id text primary key,
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  aadhaar_last4 text not null,
  created_at timestamptz not null default now()
);

create table public.api_usage (
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  kind text not null,
  window_start timestamptz not null,
  used int not null,
  primary key (user_id, kind)
);

-- ---------------------------------------------------------------- profiles

create function public.create_profile_for(u auth.users) returns void
language sql security definer set search_path = '' as $$
  insert into public.user_profiles (id, email, first_name, last_name, phone_number, role, is_email_verified)
  values (
    u.id, u.email,
    coalesce(u.raw_user_meta_data->>'first_name', ''),
    coalesce(u.raw_user_meta_data->>'last_name', ''),
    nullif(u.raw_user_meta_data->>'phone', ''),
    case when u.raw_user_meta_data->>'role' in ('sender', 'carrier') then u.raw_user_meta_data->>'role' end,
    u.email_confirmed_at is not null
  )
  on conflict (id) do update
    set email = excluded.email, is_email_verified = excluded.is_email_verified, updated_at = now();
$$;

create function public.handle_auth_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.create_profile_for(new);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_auth_user();
create trigger on_auth_user_updated after update of email, email_confirmed_at on auth.users
  for each row execute function public.handle_auth_user();

-- Self-heal: a signed-in user without a profile gets one instead of being locked out.
create function public.ensure_profile() returns public.user_profiles
language plpgsql security definer set search_path = '' as $$
declare p public.user_profiles; u auth.users;
begin
  select * into p from public.user_profiles where id = auth.uid();
  if not found then
    select * into u from auth.users where id = auth.uid();
    if not found then return null; end if;
    perform public.create_profile_for(u);
    select * into p from public.user_profiles where id = auth.uid();
  end if;
  return p;
end $$;

-- ---------------------------------------------------------------- stations

create function public.search_stations(q text) returns setof public.railway_stations
language sql stable set search_path = '' as $$
  select s.* from public.railway_stations s
  where length(trim(q)) >= 2
    and (strpos(s.code, upper(trim(q))) = 1 or strpos(upper(s.name), upper(trim(q))) > 0)
  order by (s.code = upper(trim(q))) desc,
           (select count(*) from public.train_stops t where t.station_code = s.code) desc,
           s.name
  limit 20;
$$;

-- Shortest distance on any direct train; null when no direct train is known.
create function public.station_distance(a text, b text) returns numeric
language sql stable set search_path = '' as $$
  select min(abs(x.distance_km - y.distance_km))
  from public.train_stops x join public.train_stops y on y.train_no = x.train_no
  where x.station_code = upper(a) and y.station_code = upper(b)
    and x.distance_km <> y.distance_km;
$$;

-- Can someone travelling src -> dst on this train carry a parcel pickup -> drop?
create function public.journey_covers(train text, src text, dst text, pickup text, dropoff text) returns boolean
language sql stable set search_path = '' as $$
  select (src = pickup and dst = dropoff) or exists (
    select 1
    from public.train_stops s
    join public.train_stops p on p.train_no = s.train_no and p.station_code = pickup and p.sequence >= s.sequence
    join public.train_stops d on d.train_no = s.train_no and d.station_code = dropoff and d.sequence > p.sequence
    join public.train_stops t on t.train_no = s.train_no and t.station_code = dst and t.sequence >= d.sequence
    where s.train_no = ltrim(train, '0') and s.station_code = src
  );
$$;

-- ---------------------------------------------------------------- service-role operations
-- Each returns {"ok": true, ...} or {"ok": false, "error": "<code>"}.

create function public.ist_today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create function public.wallet_credit(p_user uuid, p_amount numeric, p_description text, p_parcel uuid) returns void
language sql set search_path = '' as $$
  update public.user_profiles set wallet_balance = wallet_balance + p_amount, updated_at = now() where id = p_user;
  insert into public.wallet_transactions (user_id, type, amount, description, related_parcel_id)
  values (p_user, 'CREDIT', p_amount, p_description, p_parcel);
$$;

create function public.notify_user(p_user uuid, p_type text, p_title text, p_message text, p_parcel uuid) returns void
language sql set search_path = '' as $$
  insert into public.notifications (user_id, type, title, message, data)
  values (p_user, p_type, p_title, p_message, jsonb_build_object('parcelId', p_parcel));
$$;

create function public.log_parcel(p_parcel uuid, p_status text, p_message text, p_by text) returns void
language sql set search_path = '' as $$
  insert into public.parcel_status_history (parcel_id, status, message, updated_by)
  values (p_parcel, p_status, p_message, p_by);
$$;

-- A paid parcel starts looking for a carrier; carriers already on the route are told.
create function public.open_parcel(p_parcel uuid) returns void
language plpgsql set search_path = '' as $$
declare r record;
begin
  update public.parcel_requests
    set status = 'SEARCHING_CARRIER', payment_status = 'SUCCESSFUL', updated_at = now()
    where id = p_parcel;
  perform public.log_parcel(p_parcel, 'SEARCHING_CARRIER', 'Payment received. Looking for a carrier.', 'SYSTEM');
  for r in
    select distinct j.carrier_id, p.pickup_station, p.drop_station
    from public.parcel_requests p
    join public.train_journeys j on j.is_active and j.journey_date >= public.ist_today()
      and abs(j.journey_date - p.preferred_date) <= 7 and j.carrier_id <> p.sender_id
    where p.id = p_parcel
      and public.journey_covers(j.train_number, j.source_station_code, j.destination_station_code,
                                p.pickup_station_code, p.drop_station_code)
  loop
    perform public.notify_user(r.carrier_id, 'parcel_available', 'New parcel on your route',
      r.pickup_station || ' to ' || r.drop_station || ' is waiting for a carrier.', p_parcel);
  end loop;
end $$;

-- Idempotent: checkout verification and the webhook may both call this.
create function public.apply_captured_payment(p_order_id text, p_payment_id text, p_amount_paise bigint, p_method text)
returns jsonb language plpgsql set search_path = '' as $$
declare rec public.payment_records; parcel public.parcel_requests;
begin
  select * into rec from public.payment_records where razorpay_order_id = p_order_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'payment_not_found'); end if;
  if rec.status = 'captured' then return jsonb_build_object('ok', true, 'already_applied', true); end if;
  if rec.amount_paise <> p_amount_paise then return jsonb_build_object('ok', false, 'error', 'amount_mismatch'); end if;

  update public.payment_records
    set status = 'captured', razorpay_payment_id = p_payment_id, payment_method = p_method, updated_at = now()
    where id = rec.id;

  if rec.purpose = 'wallet_topup' then
    perform public.wallet_credit(rec.user_id, rec.amount_paise / 100.0, 'Wallet top-up', null);
    return jsonb_build_object('ok', true);
  end if;

  select * into parcel from public.parcel_requests where id = rec.parcel_request_id for update;
  if parcel.id is not null and parcel.status = 'PENDING_PAYMENT' then
    perform public.open_parcel(parcel.id);
  else
    -- Deleted, cancelled or already paid: never keep the money silently.
    perform public.wallet_credit(rec.user_id, rec.amount_paise / 100.0,
      'Refund: payment received for a closed or already-paid parcel', parcel.id);
  end if;
  return jsonb_build_object('ok', true);
end $$;

create function public.pay_parcel_from_wallet(p_user uuid, p_parcel uuid)
returns jsonb language plpgsql set search_path = '' as $$
declare parcel public.parcel_requests; bal numeric;
begin
  select wallet_balance into bal from public.user_profiles where id = p_user for update;
  select * into parcel from public.parcel_requests where id = p_parcel and sender_id = p_user for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'parcel_not_found'); end if;
  if parcel.status <> 'PENDING_PAYMENT' then return jsonb_build_object('ok', false, 'error', 'not_payable'); end if;
  if bal < parcel.estimated_fare then return jsonb_build_object('ok', false, 'error', 'insufficient_balance'); end if;
  update public.user_profiles set wallet_balance = wallet_balance - parcel.estimated_fare, updated_at = now() where id = p_user;
  insert into public.wallet_transactions (user_id, type, amount, description, related_parcel_id)
  values (p_user, 'DEBIT', parcel.estimated_fare, 'Parcel delivery fee', p_parcel);
  perform public.open_parcel(p_parcel);
  return jsonb_build_object('ok', true);
end $$;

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
    and public.journey_covers(j.train_number, j.source_station_code, j.destination_station_code,
                              p.pickup_station_code, p.drop_station_code)
  order by p.id, abs(j.journey_date - p.preferred_date), j.journey_date;
$$;

create function public.accept_parcel(p_carrier uuid, p_parcel uuid, p_journey uuid, p_collateral numeric)
returns jsonb language plpgsql set search_path = '' as $$
declare carrier public.user_profiles; parcel public.parcel_requests; j public.train_journeys;
begin
  -- Locking the carrier first serialises their accepts, so "one active parcel" holds.
  select * into carrier from public.user_profiles where id = p_carrier for update;
  if not found or carrier.role is distinct from 'carrier' then return jsonb_build_object('ok', false, 'error', 'not_a_carrier'); end if;
  if exists (select 1 from public.parcel_requests where carrier_id = p_carrier and status in ('ACCEPTED', 'IN_TRANSIT')) then
    return jsonb_build_object('ok', false, 'error', 'already_carrying');
  end if;
  if carrier.wallet_balance < p_collateral then return jsonb_build_object('ok', false, 'error', 'insufficient_collateral'); end if;

  select * into parcel from public.parcel_requests where id = p_parcel for update;
  if not found or parcel.status <> 'SEARCHING_CARRIER' then return jsonb_build_object('ok', false, 'error', 'parcel_unavailable'); end if;
  if parcel.sender_id = p_carrier then return jsonb_build_object('ok', false, 'error', 'own_parcel'); end if;

  select * into j from public.train_journeys where id = p_journey and carrier_id = p_carrier and is_active for update;
  if not found or j.journey_date < public.ist_today() or abs(j.journey_date - parcel.preferred_date) > 7
     or not public.journey_covers(j.train_number, j.source_station_code, j.destination_station_code,
                                  parcel.pickup_station_code, parcel.drop_station_code) then
    return jsonb_build_object('ok', false, 'error', 'journey_mismatch');
  end if;

  update public.user_profiles
    set wallet_balance = wallet_balance - p_collateral, locked_amount = locked_amount + p_collateral, updated_at = now()
    where id = p_carrier;
  if p_collateral > 0 then
    insert into public.wallet_transactions (user_id, type, amount, description, related_parcel_id)
    values (p_carrier, 'LOCK', p_collateral, 'Collateral locked for delivery', p_parcel);
  end if;
  update public.parcel_requests
    set status = 'ACCEPTED', carrier_id = p_carrier, matched_journey_id = p_journey,
        collateral_amount = p_collateral, accepted_at = now(), updated_at = now()
    where id = p_parcel;
  insert into public.parcel_secrets (parcel_id, delivery_otp)
  values (p_parcel, lpad(((('x' || substr(md5(gen_random_uuid()::text), 1, 8))::bit(32)::bigint) % 1000000)::text, 6, '0'))
  on conflict (parcel_id) do update set delivery_otp = excluded.delivery_otp, failed_attempts = 0, locked_until = null;
  perform public.log_parcel(p_parcel, 'ACCEPTED', 'Accepted by ' || trim(carrier.first_name || ' ' || carrier.last_name), 'CARRIER');
  perform public.notify_user(parcel.sender_id, 'parcel_accepted', 'Your parcel has a carrier',
    trim(carrier.first_name || ' ' || carrier.last_name) || ' will carry it on train ' || j.train_number || ' on '
    || to_char(j.journey_date, 'DD Mon YYYY') || '. Share the delivery code only with your receiver.', p_parcel);
  return jsonb_build_object('ok', true);
end $$;

create function public.pickup_parcel(p_carrier uuid, p_parcel uuid)
returns jsonb language plpgsql set search_path = '' as $$
declare parcel public.parcel_requests;
begin
  select * into parcel from public.parcel_requests where id = p_parcel and carrier_id = p_carrier for update;
  if not found or parcel.status <> 'ACCEPTED' then return jsonb_build_object('ok', false, 'error', 'wrong_status'); end if;
  update public.parcel_requests set status = 'IN_TRANSIT', picked_up_at = now(), updated_at = now() where id = p_parcel;
  perform public.log_parcel(p_parcel, 'IN_TRANSIT', 'Picked up at ' || parcel.pickup_station, 'CARRIER');
  perform public.notify_user(parcel.sender_id, 'parcel_picked_up', 'Parcel picked up', 'Your parcel is on its way to ' || parcel.drop_station || '.', p_parcel);
  return jsonb_build_object('ok', true);
end $$;

create function public.deliver_parcel(p_carrier uuid, p_parcel uuid, p_otp text, p_carrier_share numeric)
returns jsonb language plpgsql set search_path = '' as $$
declare parcel public.parcel_requests; secret public.parcel_secrets; payout numeric;
begin
  perform 1 from public.user_profiles where id = p_carrier for update;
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

  payout := round(parcel.estimated_fare * p_carrier_share, 2);
  update public.parcel_requests set status = 'DELIVERED', delivered_at = now(), updated_at = now() where id = p_parcel;
  update public.user_profiles
    set locked_amount = locked_amount - parcel.collateral_amount, wallet_balance = wallet_balance + parcel.collateral_amount
    where id = p_carrier;
  if parcel.collateral_amount > 0 then
    insert into public.wallet_transactions (user_id, type, amount, description, related_parcel_id)
    values (p_carrier, 'UNLOCK', parcel.collateral_amount, 'Collateral released', p_parcel);
  end if;
  perform public.wallet_credit(p_carrier, payout, 'Delivery earnings', p_parcel);
  perform public.log_parcel(p_parcel, 'DELIVERED', 'Delivered at ' || parcel.drop_station, 'CARRIER');
  perform public.notify_user(parcel.sender_id, 'parcel_delivered', 'Parcel delivered', 'Your parcel reached ' || parcel.receiver_name || '.', p_parcel);
  return jsonb_build_object('ok', true, 'payout', payout);
end $$;

-- Carrier backs out before pickup. Collateral is forfeited within 24h of departure.
create function public.cancel_delivery(p_carrier uuid, p_parcel uuid)
returns jsonb language plpgsql set search_path = '' as $$
declare parcel public.parcel_requests; j public.train_journeys; forfeited boolean;
begin
  perform 1 from public.user_profiles where id = p_carrier for update;
  select * into parcel from public.parcel_requests where id = p_parcel and carrier_id = p_carrier for update;
  if not found or parcel.status <> 'ACCEPTED' then return jsonb_build_object('ok', false, 'error', 'wrong_status'); end if;
  select * into j from public.train_journeys where id = parcel.matched_journey_id;
  forfeited := coalesce((j.journey_date + coalesce(j.departure_time, time '00:00')) at time zone 'Asia/Kolkata'
                        < now() + interval '24 hours', false);
  update public.user_profiles
    set locked_amount = locked_amount - parcel.collateral_amount,
        wallet_balance = wallet_balance + case when forfeited then 0 else parcel.collateral_amount end
    where id = p_carrier;
  if parcel.collateral_amount > 0 then
    insert into public.wallet_transactions (user_id, type, amount, description, related_parcel_id)
    values (p_carrier, case when forfeited then 'FORFEIT' else 'UNLOCK' end, parcel.collateral_amount,
      case when forfeited then 'Collateral forfeited: cancelled within 24 hours of departure' else 'Collateral released' end, p_parcel);
  end if;
  delete from public.parcel_secrets where parcel_id = p_parcel;
  update public.parcel_requests
    set carrier_id = null, matched_journey_id = null, collateral_amount = 0, accepted_at = null where id = p_parcel;
  perform public.log_parcel(p_parcel, 'SEARCHING_CARRIER', 'The carrier cancelled. Looking for another one.', 'CARRIER');
  update public.parcel_requests set status = 'SEARCHING_CARRIER', updated_at = now() where id = p_parcel;
  perform public.notify_user(parcel.sender_id, 'carrier_cancelled', 'Your carrier cancelled', 'We are looking for another carrier.', p_parcel);
  return jsonb_build_object('ok', true, 'forfeited', forfeited);
end $$;

-- Sender cancels before anyone has accepted: full refund to the wallet.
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
    update public.parcel_requests set status = 'CANCELLED', payment_status = 'REFUNDED', updated_at = now() where id = p_parcel;
    perform public.wallet_credit(p_sender, parcel.estimated_fare, 'Refund for cancelled parcel', p_parcel);
    perform public.log_parcel(p_parcel, 'CANCELLED', 'Cancelled by sender. Fee refunded to wallet.', 'SENDER');
    return jsonb_build_object('ok', true, 'refunded', parcel.estimated_fare);
  end if;
  return jsonb_build_object('ok', false, 'error', 'not_cancellable');
end $$;

create function public.consume_quota(p_user uuid, p_kind text, p_limit int, p_window interval) returns boolean
language plpgsql set search_path = '' as $$
declare n int;
begin
  insert into public.api_usage as a (user_id, kind, window_start, used) values (p_user, p_kind, now(), 1)
  on conflict (user_id, kind) do update set
    used = case when a.window_start < now() - p_window then 1 else a.used + 1 end,
    window_start = case when a.window_start < now() - p_window then now() else a.window_start end
  returning used into n;
  return n <= p_limit;
end $$;

-- ---------------------------------------------------------------- permissions

alter table public.user_profiles enable row level security;
alter table public.railway_stations enable row level security;
alter table public.train_stops enable row level security;
alter table public.train_journeys enable row level security;
alter table public.parcel_requests enable row level security;
alter table public.parcel_secrets enable row level security;
alter table public.parcel_status_history enable row level security;
alter table public.payment_records enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.notifications enable row level security;
alter table public.aadhaar_otp_requests enable row level security;
alter table public.api_usage enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;

grant select on public.railway_stations, public.train_stops to anon, authenticated;
grant execute on function public.search_stations(text), public.station_distance(text, text) to anon, authenticated;
grant execute on function public.ensure_profile() to authenticated;
grant select on public.user_profiles, public.train_journeys, public.parcel_requests, public.parcel_status_history,
  public.wallet_transactions, public.notifications to authenticated;
grant update (first_name, last_name, phone_number, role, date_of_birth, address) on public.user_profiles to authenticated;
grant update (is_read) on public.notifications to authenticated;
grant delete on public.train_journeys to authenticated;

create policy "stations are public" on public.railway_stations for select using (true);
create policy "timetable is public" on public.train_stops for select using (true);
create policy "read own profile" on public.user_profiles for select using (id = (select auth.uid()));
create policy "edit own profile" on public.user_profiles for update using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "read own journeys" on public.train_journeys for select using (carrier_id = (select auth.uid()));
create policy "delete own idle journeys" on public.train_journeys for delete using (
  carrier_id = (select auth.uid()) and not exists (
    select 1 from public.parcel_requests p where p.matched_journey_id = train_journeys.id and p.status in ('ACCEPTED', 'IN_TRANSIT')));
create policy "read own parcels" on public.parcel_requests for select using ((select auth.uid()) in (sender_id, carrier_id));
create policy "read own parcel history" on public.parcel_status_history for select using (exists (
  select 1 from public.parcel_requests p where p.id = parcel_id and (select auth.uid()) in (p.sender_id, p.carrier_id)));
create policy "read own transactions" on public.wallet_transactions for select using (user_id = (select auth.uid()));
create policy "read own notifications" on public.notifications for select using (user_id = (select auth.uid()));
create policy "mark own notifications" on public.notifications for update using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
