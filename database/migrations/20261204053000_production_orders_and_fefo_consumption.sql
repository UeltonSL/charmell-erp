-- ATENÇÃO: estas estruturas já existem no banco ativo, aplicadas como a versão 20261204045141.
-- Não reaplicar. Ver docs/banco-de-dados/reconciliacao-de-migracoes.md.
-- Ordens de produção com consumo FEFO e entrada de produto acabado em uma transação.
create table public.production_orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  recipe_id uuid not null,
  product_id uuid not null,
  source_stock_location_id uuid not null,
  output_stock_location_id uuid not null,
  batch_code text not null,
  planned_quantity numeric(14,4) not null check (planned_quantity > 0),
  produced_quantity numeric(14,4) check (produced_quantity is null or produced_quantity > 0),
  manufacture_date date not null default current_date,
  expiration_date date,
  status text not null default 'draft' check (status in ('draft','completed','cancelled')),
  total_cost numeric(14,4) not null default 0 check (total_cost >= 0),
  unit_cost numeric(14,6) not null default 0 check (unit_cost >= 0),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  completed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint production_orders_company_id_id_unique unique(company_id,id),
  constraint production_orders_recipe_same_company_fk foreign key(company_id,recipe_id) references public.recipes(company_id,id) on delete cascade,
  constraint production_orders_product_same_company_fk foreign key(company_id,product_id) references public.products(company_id,id) on delete restrict,
  constraint production_orders_source_location_same_company_fk foreign key(company_id,source_stock_location_id) references public.stock_locations(company_id,id) on delete restrict,
  constraint production_orders_output_location_same_company_fk foreign key(company_id,output_stock_location_id) references public.stock_locations(company_id,id) on delete restrict,
  constraint production_orders_batch_unique unique(company_id,batch_code)
);

create table public.production_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  production_order_id uuid not null,
  ingredient_product_id uuid not null,
  quantity_required numeric(14,4) not null check(quantity_required > 0),
  quantity_consumed numeric(14,4) not null default 0 check(quantity_consumed >= 0),
  recipe_unit_cost_snapshot numeric(14,6) not null default 0 check(recipe_unit_cost_snapshot >= 0),
  actual_total_cost numeric(14,4) not null default 0 check(actual_total_cost >= 0),
  line_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint production_items_order_same_company_fk foreign key(company_id,production_order_id) references public.production_orders(company_id,id) on delete cascade,
  constraint production_items_product_same_company_fk foreign key(company_id,ingredient_product_id) references public.products(company_id,id) on delete restrict,
  constraint production_items_unique_product unique(production_order_id,ingredient_product_id)
);

create index production_orders_company_date_idx on public.production_orders(company_id,created_at desc);
create index production_orders_company_status_idx on public.production_orders(company_id,status,created_at desc);
create index production_items_order_idx on public.production_items(company_id,production_order_id,line_order);
create index production_items_product_idx on public.production_items(company_id,ingredient_product_id);

alter table public.production_orders enable row level security;
alter table public.production_items enable row level security;
create policy production_orders_member_select on public.production_orders for select to authenticated using(private.is_company_member(company_id));
create policy production_items_member_select on public.production_items for select to authenticated using(private.is_company_member(company_id));
grant select on public.production_orders,public.production_items to authenticated;

-- RPCs para abrir, concluir e cancelar ordens com validação de empresa e permissão.
-- As funções transacionais do módulo estão na migração 20261204053200_production_workflow_rpcs.sql.
