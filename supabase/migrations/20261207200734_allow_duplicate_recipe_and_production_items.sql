-- Permite repetir o mesmo insumo em linhas distintas da ficha técnica
-- e mantém cada linha independente na ordem de produção.
alter table public.recipe_items
  drop constraint if exists recipe_items_unique_product;

alter table public.production_items
  drop constraint if exists production_items_unique_product;
