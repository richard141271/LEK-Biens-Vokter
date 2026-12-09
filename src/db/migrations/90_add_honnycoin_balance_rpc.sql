-- Atomisk wallet-oppdatering: oppdaterer profiles.honnycoin_balance OG
-- skriver en rad i wallet_transactions i én og samme transaksjon.
-- Erstatter den tidligere klient-side read-then-update løsningen i wallet/page.tsx
-- som var utsatt for race conditions og kunne gi feil saldo.

create or replace function add_honnycoin_balance(
  p_user_id uuid,
  p_amount numeric,
  p_description text,
  p_transaction_type wallet_transaction_type
) returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new_balance numeric;
begin
  -- Bare brukeren selv (eller service_role) kan endre sin egen saldo.
  if auth.uid() is distinct from p_user_id and auth.role() is distinct from 'service_role' then
    raise exception 'access denied';
  end if;

  if p_amount is null then
    raise exception 'amount cannot be null';
  end if;

  -- Atomisk inkrement av saldo. Returnerer den nye saldoen.
  update profiles
  set honnycoin_balance = honnycoin_balance + p_amount
  where id = p_user_id
  returning honnycoin_balance into v_new_balance;

  -- Hvis profilen ikke finnes, har vi ingenting å oppdatere.
  if v_new_balance is null then
    raise exception 'profile not found for user %', p_user_id;
  end if;

  -- Skriv transaksjonsloggen i samme transaksjon.
  insert into wallet_transactions (user_id, amount, transaction_type, description)
  values (p_user_id, p_amount, p_transaction_type, p_description);

  return v_new_balance;
end;
$$;

-- Kun autentiserte brukere og service_role får kjøre funksjonen.
-- Sikkerhet sjekkes internt (auth.uid() = p_user_id).
revoke all on function add_honnycoin_balance(uuid, numeric, text, wallet_transaction_type) from public;
revoke all on function add_honnycoin_balance(uuid, numeric, text, wallet_transaction_type) from anon;
grant execute on function add_honnycoin_balance(uuid, numeric, text, wallet_transaction_type) to authenticated;
grant execute on function add_honnycoin_balance(uuid, numeric, text, wallet_transaction_type) to service_role;
