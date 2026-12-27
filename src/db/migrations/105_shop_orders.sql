-- 105: Franchise butikk — ordre-persistering
-- Erstatter mock-checkout (setTimeout) med ekte DB-lagring av bestillinger.

create table if not exists public.shop_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete set null,
  customer_name text not null,
  email text not null,
  address text not null,
  city text not null,
  postal_code text not null,
  phone text not null,
  items jsonb not null default '[]'::jsonb,
  total_amount numeric not null default 0,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

alter table public.shop_orders enable row level security;

create policy "Users can view their own orders"
  on public.shop_orders for select
  using (auth.uid() = user_id);

create policy "Authenticated users can create orders"
  on public.shop_orders for insert
  to authenticated
  with check (true);

create policy "Users can update their own orders"
  on public.shop_orders for update
  using (auth.uid() = user_id);

create index if not exists shop_orders_user_id_idx on public.shop_orders(user_id);
create index if not exists shop_orders_created_at_idx on public.shop_orders(created_at desc);
