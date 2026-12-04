create index if not exists production_orders_recipe_fk_idx on public.production_orders(company_id,recipe_id);
create index if not exists production_orders_product_fk_idx on public.production_orders(company_id,product_id);
create index if not exists production_orders_source_location_fk_idx on public.production_orders(company_id,source_stock_location_id);
create index if not exists production_orders_output_location_fk_idx on public.production_orders(company_id,output_stock_location_id);
create index if not exists production_orders_created_by_idx on public.production_orders(created_by);
create index if not exists production_orders_completed_by_idx on public.production_orders(completed_by);