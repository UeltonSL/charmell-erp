alter table public.products
  add column if not exists purchase_unit_label text,
  add column if not exists purchase_unit_factor numeric(14,4) not null default 1;

alter table public.products
  add constraint products_purchase_unit_factor_positive
  check (purchase_unit_factor > 0);

alter table public.products
  add constraint products_purchase_unit_label_length
  check (purchase_unit_label is null or char_length(btrim(purchase_unit_label)) between 1 and 40);

alter table public.purchase_items
  add column if not exists purchase_quantity numeric(14,4),
  add column if not exists purchase_unit_label text,
  add column if not exists purchase_unit_factor numeric(14,4),
  add column if not exists package_unit_cost numeric(14,4);

alter table public.purchase_items
  add constraint purchase_items_purchase_quantity_positive
  check (purchase_quantity is null or purchase_quantity > 0);

alter table public.purchase_items
  add constraint purchase_items_purchase_unit_factor_positive
  check (purchase_unit_factor is null or purchase_unit_factor > 0);

alter table public.purchase_items
  add constraint purchase_items_package_unit_cost_nonnegative
  check (package_unit_cost is null or package_unit_cost >= 0);

comment on column public.products.purchase_unit_label is
  'Nome da embalagem usada normalmente na compra, por exemplo garrafa, pacote ou lata.';
comment on column public.products.purchase_unit_factor is
  'Quantidade da unidade de estoque contida em uma unidade de compra padrão.';
comment on column public.purchase_items.quantity is
  'Quantidade normalizada na unidade de estoque do produto.';
comment on column public.purchase_items.unit_cost is
  'Custo por unidade de estoque normalizada.';
comment on column public.purchase_items.purchase_quantity is
  'Quantidade de embalagens/unidades efetivamente compradas.';
comment on column public.purchase_items.purchase_unit_factor is
  'Quantidade da unidade de estoque por unidade de compra nesta compra.';
comment on column public.purchase_items.package_unit_cost is
  'Custo de uma embalagem/unidade de compra.';
