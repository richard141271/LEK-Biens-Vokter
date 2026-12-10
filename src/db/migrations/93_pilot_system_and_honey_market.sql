-- ============================================================
-- Migrasjon 93: Pilot-system, honningbørs-slipp og åpent marked
-- ============================================================

-- 1. Snu default på is_pilot_user til false (nye brukere er ikke piloter)
alter table public.profiles
  alter column is_pilot_user set default false;

-- 2. Legg til felt for pilot-forespørsler
alter table public.profiles
  add column if not exists pilot_requested_at timestamptz,
  add column if not exists pilot_requested_features text[] default '{}';

-- 3. Legg til telefonnummer i profiles (for åpent marked)
alter table public.profiles
  add column if not exists phone text;

-- 4. Honey exchange – manglende felt (migrerer fra src/db/*.sql)
alter table public.honey_listings
  add column if not exists currency text default 'NOK',
  add column if not exists keeper_id uuid references auth.users(id),
  add column if not exists original_listing_id uuid references honey_listings(id),
  add column if not exists min_purchase_kg numeric default 1;

alter table public.honey_transactions
  add column if not exists currency text default 'NOK';

-- 5. Legg til 'resold' i transaction_status-enum
alter type transaction_status add value if not exists 'resold';

-- 6. Admin-varsler-tabell (for rød prikk + oversikt)
create table if not exists public.admin_notifications (
  id uuid default gen_random_uuid() primary key,
  type text not null,            -- 'pilot_request', 'honey_sale', ...
  title text not null,
  body text,
  user_id uuid references auth.users(id),  -- brukeren som trigget varselet
  is_read boolean default false,
  created_at timestamptz default timezone('utc', now()) not null
);

alter table public.admin_notifications enable row level security;

create policy "Admins can view all notifications"
  on admin_notifications for select
  using (auth.uid() in (select id from public.profiles where role = 'admin'));

create policy "Admins can mark notifications read"
  on admin_notifications for update
  using (auth.uid() in (select id from public.profiles where role = 'admin'));

create policy "System can insert notifications"
  on admin_notifications for insert
  with check (true);  -- service_role / rpc bruker dette

-- 7. Atomisk RPC: Kjøp honning med HonnyCoin
-- Erstatter read-then-update som hadde race condition-risiko.
create or replace function public.buy_honey_with_hc(
  p_listing_id uuid,
  p_buyer_id uuid,
  p_amount_kg numeric
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_listing honey_listings%rowtype;
  v_total numeric;
  v_buyer_balance numeric;
  v_tx_id uuid;
  v_new_remaining numeric;
  v_result jsonb;
begin
  -- Hent annonse og lås raden
  select * into v_listing
  from honey_listings
  where id = p_listing_id
  for update;

  if not found then
    raise exception 'Annonse ikke funnet';
  end if;

  if v_listing.status <> 'active' then
    raise exception 'Annonse er ikke aktiv';
  end if;

  if p_amount_kg < coalesce(v_listing.min_purchase_kg, 1) then
    raise exception 'Mengde er under minimumsantall';
  end if;

  if p_amount_kg > v_listing.remaining_kg then
    raise exception 'Ikke nok honning igjen i annonsen';
  end if;

  -- Sjekk valuta (må være HC)
  if v_listing.currency <> 'HC' then
    raise exception 'Denne annonsen er ikke i HonnyCoin';
  end if;

  v_total := p_amount_kg * v_listing.price_per_kg;

  -- Sjekk kjøperens saldo
  select honnycoin_balance into v_buyer_balance
  from profiles
  where id = p_buyer_id;

  if v_buyer_balance is null then
    raise exception 'Kjøperens saldo finnes ikke';
  end if;

  if v_buyer_balance < v_total then
    raise exception 'Ikke nok HonnyCoin på saldo';
  end if;

  -- Opprett transaksjon
  insert into honey_transactions (listing_id, buyer_id, seller_id, amount_kg, total_price, currency, status)
  values (p_listing_id, p_buyer_id, v_listing.seller_id, p_amount_kg, v_total, 'HC', 'paid')
  returning id into v_tx_id;

  -- Debiter kjøper (atomisk via add_honnycoin_balance RPC)
  perform add_honnycoin_balance(p_buyer_id, -v_total, 'Kjøp av honning: ' || v_listing.honey_type, 'purchase');

  -- Krediter selger
  perform add_honnycoin_balance(v_listing.seller_id, v_total, 'Salg av honning: ' || v_listing.honey_type, 'sale');

  -- Oppdater gjenværende mengde
  v_new_remaining := v_listing.remaining_kg - p_amount_kg;

  update honey_listings
  set remaining_kg = v_new_remaining,
      status = case when v_new_remaining <= 0 then 'sold' else 'active' end
  where id = p_listing_id;

  -- Sett reference_id på wallet-transaksjonene
  update wallet_transactions
  set reference_id = v_tx_id
  where reference_id is null
    and user_id in (p_buyer_id, v_listing.seller_id)
    and created_at > now() - interval '5 seconds';

  v_result := jsonb_build_object(
    'transaction_id', v_tx_id,
    'total', v_total,
    'remaining_kg', v_new_remaining
  );

  return v_result;
end;
$$;

revoke all on function public.buy_honey_with_hc(uuid, uuid, numeric) from public;
grant execute on function public.buy_honey_with_hc(uuid, uuid, numeric) to authenticated;

-- 7b. Atomisk RPC: Kjøp honning med NOK (bankoverføring)
-- Oppretter transaksjon (pending_payment) og reserverer mengden.
-- Kjøper kan ikke oppdatere selgerens listing direkte (RLS), derfor security definer.
create or replace function public.buy_honey_nok(
  p_listing_id uuid,
  p_buyer_id uuid,
  p_amount_kg numeric
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_listing honey_listings%rowtype;
  v_total numeric;
  v_tx_id uuid;
  v_new_remaining numeric;
  v_kid text;
  v_result jsonb;
begin
  select * into v_listing
  from honey_listings
  where id = p_listing_id
  for update;

  if not found then
    raise exception 'Annonse ikke funnet';
  end if;

  if v_listing.status <> 'active' then
    raise exception 'Annonse er ikke aktiv';
  end if;

  if p_amount_kg < coalesce(v_listing.min_purchase_kg, 1) then
    raise exception 'Mengde er under minimumsantall';
  end if;

  if p_amount_kg > v_listing.remaining_kg then
    raise exception 'Ikke nok honning igjen i annonsen';
  end if;

  if v_listing.currency <> 'NOK' then
    raise exception 'Denne annonsen er ikke i NOK';
  end if;

  v_total := p_amount_kg * v_listing.price_per_kg;

  -- Opprett transaksjon (venter på bankbetaling)
  insert into honey_transactions (listing_id, buyer_id, seller_id, amount_kg, total_price, currency, status)
  values (p_listing_id, p_buyer_id, v_listing.seller_id, p_amount_kg, v_total, 'NOK', 'pending_payment')
  returning id into v_tx_id;

  -- Reserver mengden
  v_new_remaining := v_listing.remaining_kg - p_amount_kg;
  update honey_listings
  set remaining_kg = v_new_remaining,
      status = case when v_new_remaining <= 0 then 'sold' else 'active' end
  where id = p_listing_id;

  -- Generer KID fra transaksjons-ID (siste 6 siffer)
  v_kid := lpad(right(regexp_replace(v_tx_id::text, '[^0-9]', '', 'g'), 6), 6, '0');

  v_result := jsonb_build_object(
    'transaction_id', v_tx_id,
    'total', v_total,
    'remaining_kg', v_new_remaining,
    'kid', v_kid
  );

  return v_result;
end;
$$;

revoke all on function public.buy_honey_nok(uuid, uuid, numeric) from public;
grant execute on function public.buy_honey_nok(uuid, uuid, numeric) to authenticated;

-- 8. Atomisk RPC: Videresalg av honning
create or replace function public.resell_honey(
  p_tx_id uuid,
  p_seller_id uuid,
  p_price_per_kg numeric,
  p_currency text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_orig_tx honey_transactions%rowtype;
  v_listing honey_listings%rowtype;
  v_new_listing_id uuid;
  v_currency text;
  v_result jsonb;
begin
  -- Hent opprinnelig transaksjon
  select * into v_orig_tx
  from honey_transactions
  where id = p_tx_id
  for update;

  if not found then
    raise exception 'Transaksjon ikke funnet';
  end if;

  -- Sjekk at brukeren er kjøperen
  if v_orig_tx.buyer_id <> p_seller_id then
    raise exception 'Du kan bare videreselge honning du selv har kjøpt';
  end if;

  if v_orig_tx.status not in ('paid', 'completed') then
    raise exception 'Transaksjonen er ikke i en tilstand som tillater videresalg';
  end if;

  -- Hent opprinnelig annonse for å få honningtype osv.
  select * into v_listing
  from honey_listings
  where id = v_orig_tx.listing_id;

  if not found then
    raise exception 'Opprinnelig annonse ikke funnet';
  end if;

  -- Bruk oppgitt valuta, eller fall tilbake til opprinnelig
  v_currency := coalesce(p_currency, v_listing.currency, 'NOK');

  -- Opprett ny annonse
  insert into honey_listings (
    seller_id, honey_type, amount_kg, remaining_kg, price_per_kg,
    moisture_percentage, production_year, location, description,
    keeper_id, original_listing_id, currency, status
  ) values (
    p_seller_id, v_listing.honey_type, v_orig_tx.amount_kg, v_orig_tx.amount_kg, p_price_per_kg,
    v_listing.moisture_percentage, v_listing.production_year, v_listing.location,
    'Videresalg', v_listing.keeper_id, v_listing.id, v_currency, 'active'
  )
  returning id into v_new_listing_id;

  -- Marker opprinnelig transaksjon som vidersolgt
  update honey_transactions
  set status = 'resold'
  where id = p_tx_id;

  v_result := jsonb_build_object(
    'new_listing_id', v_new_listing_id
  );

  return v_result;
end;
$$;

revoke all on function public.resell_honey(uuid, uuid, numeric, text) from public;
grant execute on function public.resell_honey(uuid, uuid, numeric, text) to authenticated;

-- 9. RPC: Registrer markedsbesøker (åpent marked)
-- Oppretter auth-bruker + profil med rolle 'market_visitor'
create or replace function public.register_market_visitor(
  p_email text,
  p_full_name text,
  p_phone text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_result jsonb;
begin
  -- Opprett auth-bruker via service_role (kalles fra API-route, ikke direkte fra klient)
  -- Vi setter en midlertidig tilfeldig passord som brukeren kan endre.
  -- Merk: Egentlig bør auth-bruker opprettes via Supabase Auth Admin API i en route.ts.
  -- Denne RPC-en oppretter bare profilen for en eksisterende auth-bruker.
  -- For fullflyt: route.ts oppretter auth-bruker, kaller deretter denne for profil.
  -- Her lar vi den være for fremtidig bruk.
  v_result := jsonb_build_object(
    'message', 'Bruk register_market_visitor_profile for profil etter auth-opprettelse'
  );
  return v_result;
end;
$$;

revoke all on function public.register_market_visitor(text, text, text) from public;
grant execute on function public.register_market_visitor(text, text, text) to service_role;

-- 10. RPC: Opprett profil for markedsbesøker
create or replace function public.create_market_visitor_profile(
  p_user_id uuid,
  p_full_name text,
  p_phone text
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, phone, role, plan)
  values (p_user_id, p_full_name, p_phone, 'market_visitor', 'FREE')
  on conflict (id) do update
  set full_name = excluded.full_name,
      phone = excluded.phone;
end;
$$;

revoke all on function public.create_market_visitor_profile(uuid, text, text) from public;
grant execute on function public.create_market_visitor_profile(uuid, text, text) to service_role;
