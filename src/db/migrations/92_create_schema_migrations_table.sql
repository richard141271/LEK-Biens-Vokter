-- Migrasjons-sporing for LEK – Biens Vokter.
--
-- Frem til nå har det ikke eksistert noen sporing av hvilke SQL-migrasjoner
-- som faktisk er kjørt mot databasen. Dette gjorde det vanskelig å vite hvor
-- man sto, og risikerte at gamle migrasjoner ble kjørt på nytt (med feil som
-- følge, f.eks. "relation already exists").
--
-- Denne tabellen logger alle migrasjoner som er brukt. scripts/apply-migration.sh
-- bruker den for å hoppe over allerede kjørte migrasjoner.

create table if not exists public.schema_migrations (
  version     text primary key,        -- filnavn på migrasjonen, f.eks. "91_sync_hive_status_if_newer_rpc.sql"
  applied_at  timestamptz not null default timezone('utc'::text, now())
);

-- Bare service_role og superbrukere skal skrive direkte i tabellen.
-- (scripts/apply-migration.sh kobler som postgres.)
alter table public.schema_migrations enable row level security;

revoke all on public.schema_migrations from public;
revoke all on public.schema_migrations from anon;
revoke all on public.schema_migrations from authenticated;
grant select on public.schema_migrations to authenticated;
grant select, insert on public.schema_migrations to service_role;
