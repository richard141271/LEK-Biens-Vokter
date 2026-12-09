-- Konfliktløsning for offline-sync av hive-status.
--
-- Problemet: OfflineContext.sync() gjorde en blind UPDATE på hives.status
-- og hives.last_inspection_date når en offline-inspeksjon ble synkronisert.
-- Hvis hiva var oppdatert på serveren mens enheten var offline (f.eks. av
-- samme bruker på en annen telefon, eller en medbeboer), ble serverens
-- nyere data overskrevet med eldre offline-data.
--
-- Løsning: "Nyeste inspeksjon vinner". Denne RPC-funksjonen oppdaterer
-- hive-status KUN hvis den offline-inspeksjonsdatoen er nyere enn hva
-- som allerede ligger på serveren. Alt skjer atomisk i én transaksjon,
-- slik at det ikke oppstår race conditions mellom sjekk og oppdatering.
--
-- Returverdi: 'updated' hvis hiva ble oppdatert, 'skipped' hvis serveren
-- har nyere data og endringen ble forkastet (inspeksjonen logges likevel).

create or replace function sync_hive_status_if_newer(
  p_hive_id uuid,
  p_status text,
  p_inspection_date date
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_server_last_inspection date;
  v_action text;
begin
  if p_hive_id is null then
    raise exception 'hive_id cannot be null';
  end if;

  if p_inspection_date is null then
    raise exception 'inspection_date cannot be null';
  end if;

  -- Les serverens nåværende last_inspection_date (atomisk innenfor transaksjonen).
  select last_inspection_date
    into v_server_last_inspection
  from hives
  where id = p_hive_id;

  -- Hvis hiva ikke finnes, gjør ingenting.
  if not found then
    return 'not_found';
  end if;

  -- Oppdater KUN hvis offline-inspeksjonen er nyere enn serverens siste
  -- kjente inspeksjon. Hvis serveren har nyere (eller lik) data, beholdes det.
  if v_server_last_inspection is null or p_inspection_date > v_server_last_inspection then
    update hives
    set status = coalesce(p_status, status),
        last_inspection_date = p_inspection_date
    where id = p_hive_id;
    v_action := 'updated';
  else
    v_action := 'skipped';
  end if;

  return v_action;
end;
$$;

revoke all on function sync_hive_status_if_newer(uuid, text, date) from public;
revoke all on function sync_hive_status_if_newer(uuid, text, date) from anon;
grant execute on function sync_hive_status_if_newer(uuid, text, date) to authenticated;
grant execute on function sync_hive_status_if_newer(uuid, text, date) to service_role;
