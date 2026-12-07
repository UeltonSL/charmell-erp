-- Preço de venda é obrigatório apenas para produtos acabados.
-- O checkout também rejeita itens com preço unitário zerado.
create or replace function private.guard_product_sale_price()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if new.product_type = 'finished' and coalesce(new.sale_price, 0) <= 0 then
    raise exception 'Produto acabado exige preço de venda maior que zero.';
  end if;

  if new.product_type <> 'finished' and coalesce(new.sale_price, 0) <> 0 then
    raise exception 'Preço de venda só pode ser informado para produto acabado.';
  end if;

  return new;
end;
$function$;

drop trigger if exists products_sale_price_guard on public.products;
create trigger products_sale_price_guard
before insert or update of product_type, sale_price
on public.products
for each row
execute function private.guard_product_sale_price();

alter table public.sale_items
  add constraint sale_items_unit_price_positive
  check (unit_price > 0);
