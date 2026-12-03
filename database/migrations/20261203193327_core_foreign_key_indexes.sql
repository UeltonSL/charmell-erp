begin;
create index if not exists idx_products_company_category on public.products(company_id, category_id);
create index if not exists idx_products_company_unit on public.products(company_id, unit_id);
create index if not exists idx_stock_locations_company_partner on public.stock_locations(company_id, partner_id);
commit;
