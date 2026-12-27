-- 104: NOK-betalingsbekreftelse i Honningbørsen
-- buy_honey_nok setter status til 'pending_payment'.
-- Denne RPC-en lar kjøperen (eller admin) markere transaksjonen som 'paid',
-- slik at videre flyt (og fremtidig MLM-provisjonstrigger) kan utløses.

create or replace function public.confirm_honey_payment(
  p_tx_id uuid,
  p_confirmer_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tx honey_transactions%rowtype;
  v_is_admin boolean := false;
  v_result jsonb;
begin
  -- Hent transaksjon med lås
  select * into v_tx
  from honey_transactions
  where id = p_tx_id
  for update;

  if not found then
    raise exception 'Transaksjon ikke funnet';
  end if;

  -- Sjekk om bekrefter er admin
  select exists (
    select 1 from profiles
    where id = p_confirmer_id and role = 'admin'
  ) into v_is_admin;

  -- Bare kjøperen eller admin kan bekrefte
  if v_tx.buyer_id <> p_confirmer_id and not v_is_admin then
    raise exception 'Du har ikke tilgang til å bekrefte denne transaksjonen';
  end if;

  -- Kun pending_payment kan gå til paid
  if v_tx.status <> 'pending_payment' then
    raise exception 'Transaksjonen kan ikke bekreftes i sin nåværende status (%: %)', v_tx.id, v_tx.status;
  end if;

  -- Marker som betalt
  update honey_transactions
  set status = 'paid',
      paid_at = coalesce(paid_at, now())
  where id = p_tx_id;

  v_result := jsonb_build_object(
    'success', true,
    'transaction_id', v_tx.id,
    'status', 'paid'
  );

  return v_result;
end;
$$;

revoke all on function public.confirm_honey_payment(uuid, uuid) from public;
grant execute on function public.confirm_honey_payment(uuid, uuid) to authenticated;

-- Sørg for at paid_at kolonnen finnes
alter table public.honey_transactions
  add column if not exists paid_at timestamptz;
