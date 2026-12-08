create table if not exists public.company_settings (
  company_id uuid primary key references public.companies(id) on delete cascade,
  language text not null default 'pt-BR' check (language in ('pt-BR')),
  currency text not null default 'BRL' check (currency in ('BRL')),
  timezone text not null default 'America/Sao_Paulo' check (timezone in ('America/Sao_Paulo','America/Manaus','America/Rio_Branco','America/Noronha')),
  date_format text not null default 'DD/MM/YYYY' check (date_format in ('DD/MM/YYYY','YYYY-MM-DD')),
  number_format text not null default 'pt-BR' check (number_format in ('pt-BR','en-US')),
  expiration_alert_days integer not null default 30 check (expiration_alert_days in (7,15,30,45,60)),
  low_stock_alert_enabled boolean not null default true,
  theme text not null default 'light' check (theme in ('light','dark')),
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.company_settings enable row level security;

grant select, insert, update on public.company_settings to authenticated;

drop policy if exists company_settings_select_member on public.company_settings;
create policy company_settings_select_member
  on public.company_settings for select to authenticated
  using (private.is_company_member(company_id));

drop policy if exists company_settings_insert_admin on public.company_settings;
create policy company_settings_insert_admin
  on public.company_settings for insert to authenticated
  with check (private.is_company_admin(company_id) and (updated_by is null or updated_by = (select auth.uid())));

drop policy if exists company_settings_update_admin on public.company_settings;
create policy company_settings_update_admin
  on public.company_settings for update to authenticated
  using (private.is_company_admin(company_id))
  with check (private.is_company_admin(company_id) and (updated_by is null or updated_by = (select auth.uid())));

create or replace function public.set_company_settings_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.set_company_settings_updated_at() from public, anon, authenticated;

drop trigger if exists company_settings_set_updated_at on public.company_settings;
create trigger company_settings_set_updated_at
  before update on public.company_settings
  for each row execute function public.set_company_settings_updated_at();
