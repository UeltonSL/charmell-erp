-- Classifica parceiros conforme a modalidade comercial utilizada.
-- Registros existentes permanecem habilitados para ambos os fluxos.
begin;
alter table public.partners
  add column if not exists partner_type text not null default 'both';
update public.partners set partner_type='both' where partner_type is null;
alter table public.partners
  drop constraint if exists partners_partner_type_check;
alter table public.partners
  add constraint partners_partner_type_check
  check (partner_type in ('consignment','direct_sale','both'));
create index if not exists partners_company_type_active_idx
  on public.partners(company_id,partner_type,is_active);
commit;
