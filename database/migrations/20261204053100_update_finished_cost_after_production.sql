create or replace function private.refresh_finished_product_average_cost()
returns trigger
language plpgsql
security definer
set search_path=''
as $function$
declare
  v_current_quantity numeric(14,4);
  v_previous_quantity numeric(14,4);
  v_previous_average numeric(14,6);
begin
  if new.movement_type<>'production_output' or new.quantity_delta<=0 then
    return new;
  end if;

  select coalesce(sum(sb.quantity_on_hand),0)
    into v_current_quantity
  from public.stock_balances sb
  where sb.company_id=new.company_id and sb.product_id=new.product_id;

  v_previous_quantity:=greatest(v_current_quantity-new.quantity_delta,0);

  select p.average_cost into v_previous_average
  from public.products p
  where p.company_id=new.company_id and p.id=new.product_id;

  update public.products
  set average_cost=case
    when v_current_quantity<=0 then new.unit_cost
    else round(((v_previous_quantity*coalesce(v_previous_average,0))+(new.quantity_delta*new.unit_cost))/v_current_quantity,4)
  end,
  cost_updated_at=now()
  where company_id=new.company_id and id=new.product_id;

  return new;
end;
$function$;

revoke all on function private.refresh_finished_product_average_cost() from public,anon,authenticated;
create trigger refresh_finished_product_average_cost
after insert on public.stock_movements
for each row execute function private.refresh_finished_product_average_cost();
