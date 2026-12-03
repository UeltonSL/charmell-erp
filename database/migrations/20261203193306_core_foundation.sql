begin;
create extension if not exists pgcrypto;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin new.updated_at := now(); return new; end;
$$;

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  legal_name text not null,
  trade_name text,
  tax_id text,
  email text,
  phone text,
  postal_code text,
  address text,
  address_number text,
  address_complement text,
  neighborhood text,
  city text,
  state char(2),
  country text not null default 'Brasil',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint companies_tax_id_unique unique (tax_id)
);

create table public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.company_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  role text not null default 'admin' check (role in ('admin','manager','operator','viewer')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (company_id, user_id),
  unique (company_id, id)
);

create or replace function private.is_company_member(p_company_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.company_members cm
    where cm.company_id = p_company_id
      and cm.user_id = (select auth.uid())
      and cm.is_active = true
  );
$$;

create or replace function private.is_company_admin(p_company_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.company_members cm
    where cm.company_id = p_company_id
      and cm.user_id = (select auth.uid())
      and cm.role = 'admin'
      and cm.is_active = true
  );
$$;

create table public.measure_units (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  code text not null,
  name text not null,
  decimal_places smallint not null default 3 check (decimal_places between 0 and 6),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (company_id, id),
  unique (company_id, code),
  unique (company_id, name)
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  name text not null,
  category_type text not null check (category_type in ('product','ingredient','expense','revenue','general')),
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (company_id, id),
  unique (company_id, name, category_type)
);

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  name text not null,
  trade_name text,
  tax_id text,
  contact_name text,
  email text,
  phone text,
  postal_code text,
  address text,
  city text,
  state char(2),
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id)
);

create table public.partners (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  name text not null,
  trade_name text,
  tax_id text,
  contact_name text,
  email text,
  phone text,
  postal_code text,
  address text,
  city text,
  state char(2),
  commission_type text not null default 'fixed_per_unit' check (commission_type in ('fixed_per_unit','percentage')),
  commission_value numeric(14,4) not null default 0 check (commission_value >= 0),
  settlement_frequency text not null default 'weekly' check (settlement_frequency in ('weekly','biweekly','monthly','other')),
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  category_id uuid,
  unit_id uuid not null,
  code text not null,
  name text not null,
  description text,
  product_type text not null check (product_type in ('finished','ingredient','packaging','other')),
  sale_price numeric(14,4) not null default 0 check (sale_price >= 0),
  minimum_stock numeric(14,4) not null default 0 check (minimum_stock >= 0),
  manages_lot boolean not null default true,
  manages_expiration boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, id),
  unique (company_id, code),
  constraint products_category_same_company_fk foreign key (company_id, category_id)
    references public.categories(company_id, id),
  constraint products_unit_same_company_fk foreign key (company_id, unit_id)
    references public.measure_units(company_id, id)
);

create table public.stock_locations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  partner_id uuid,
  name text not null,
  location_type text not null check (location_type in ('own','partner','production','quarantine')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (company_id, id),
  unique (company_id, name),
  constraint stock_locations_partner_same_company_fk foreign key (company_id, partner_id)
    references public.partners(company_id, id),
  constraint partner_location_check check (
    (location_type = 'partner' and partner_id is not null)
    or (location_type <> 'partner' and partner_id is null)
  )
);

create index idx_company_members_user on public.company_members(user_id, is_active);
create index idx_measure_units_company on public.measure_units(company_id, is_active);
create index idx_categories_company_type on public.categories(company_id, category_type, is_active);
create index idx_suppliers_company_name on public.suppliers(company_id, name);
create index idx_partners_company_name on public.partners(company_id, name);
create index idx_products_company_name on public.products(company_id, name);
create index idx_products_company_type on public.products(company_id, product_type, is_active);
create index idx_stock_locations_company on public.stock_locations(company_id, location_type, is_active);

create trigger trg_companies_updated_at before update on public.companies
for each row execute function private.set_updated_at();
create trigger trg_user_profiles_updated_at before update on public.user_profiles
for each row execute function private.set_updated_at();
create trigger trg_suppliers_updated_at before update on public.suppliers
for each row execute function private.set_updated_at();
create trigger trg_partners_updated_at before update on public.partners
for each row execute function private.set_updated_at();
create trigger trg_products_updated_at before update on public.products
for each row execute function private.set_updated_at();

alter table public.companies enable row level security;
alter table public.user_profiles enable row level security;
alter table public.company_members enable row level security;
alter table public.measure_units enable row level security;
alter table public.categories enable row level security;
alter table public.suppliers enable row level security;
alter table public.partners enable row level security;
alter table public.products enable row level security;
alter table public.stock_locations enable row level security;

create policy companies_select_member on public.companies
for select to authenticated using (private.is_company_member(id));
create policy companies_update_admin on public.companies
for update to authenticated using (private.is_company_admin(id))
with check (private.is_company_admin(id));

create policy profiles_select_self on public.user_profiles
for select to authenticated using (user_id = (select auth.uid()));
create policy profiles_insert_self on public.user_profiles
for insert to authenticated with check (user_id = (select auth.uid()));
create policy profiles_update_self on public.user_profiles
for update to authenticated using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy company_members_select_self_or_admin on public.company_members
for select to authenticated using (user_id = (select auth.uid()) or private.is_company_admin(company_id));
create policy company_members_insert_admin on public.company_members
for insert to authenticated with check (private.is_company_admin(company_id));
create policy company_members_update_admin on public.company_members
for update to authenticated using (private.is_company_admin(company_id))
with check (private.is_company_admin(company_id));
create policy company_members_delete_admin on public.company_members
for delete to authenticated using (private.is_company_admin(company_id));

do $$
declare t text;
begin
  foreach t in array array['measure_units','categories','suppliers','partners','products','stock_locations']
  loop
    execute format('create policy %I on public.%I for select to authenticated using (private.is_company_member(company_id))', t || '_member_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (private.is_company_member(company_id))', t || '_member_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (private.is_company_member(company_id)) with check (private.is_company_member(company_id))', t || '_member_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (private.is_company_admin(company_id))', t || '_admin_delete', t);
  end loop;
end $$;

revoke all on function private.is_company_member(uuid) from public, anon;
revoke all on function private.is_company_admin(uuid) from public, anon;
grant execute on function private.is_company_member(uuid) to authenticated;
grant execute on function private.is_company_admin(uuid) to authenticated;
revoke all on function private.set_updated_at() from public, anon, authenticated;

grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.companies, public.user_profiles, public.company_members, public.measure_units,
  public.categories, public.suppliers, public.partners, public.products, public.stock_locations
to authenticated;

revoke all on
  public.companies, public.user_profiles, public.company_members, public.measure_units,
  public.categories, public.suppliers, public.partners, public.products, public.stock_locations
from anon;

alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;

commit;
