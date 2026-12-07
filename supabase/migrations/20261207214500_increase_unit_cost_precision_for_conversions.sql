alter table public.products
  alter column average_cost type numeric(18,8) using average_cost::numeric(18,8),
  alter column last_purchase_cost type numeric(18,8) using last_purchase_cost::numeric(18,8);

alter table public.purchase_items drop column line_total;
alter table public.purchase_items
  alter column unit_cost type numeric(18,8) using unit_cost::numeric(18,8);
alter table public.purchase_items
  add column line_total numeric(14,2) generated always as (round(quantity * unit_cost, 2)) stored;

drop view public.stock_balances;
alter table public.stock_lots
  alter column unit_cost type numeric(18,8) using unit_cost::numeric(18,8);
alter table public.stock_movements
  alter column unit_cost type numeric(18,8) using unit_cost::numeric(18,8);

create view public.stock_balances
with (security_invoker=true)
as
select l.company_id,l.id as lot_id,l.product_id,l.stock_location_id,l.lot_code,
  l.manufacture_date,l.expiration_date,l.initial_quantity,l.unit_cost,
  coalesce(sum(m.quantity_delta),0::numeric)::numeric(14,4) as quantity_on_hand
from public.stock_lots l
left join public.stock_movements m on m.company_id=l.company_id and m.lot_id=l.id
group by l.company_id,l.id,l.product_id,l.stock_location_id,l.lot_code,l.manufacture_date,
  l.expiration_date,l.initial_quantity,l.unit_cost;

grant select on public.stock_balances to authenticated, service_role;

create or replace function private.receive_purchase_internal(p_purchase_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_company_id uuid;
  v_status text;
  v_role text;
  v_item record;
  v_old_qty numeric(14,4);
  v_new_avg numeric(18,8);
  v_total numeric(14,2) := 0;
  v_lot_id uuid;
  v_received_items integer := 0;
begin
  if v_user_id is null then raise exception 'Autenticação obrigatória.'; end if;
  select po.company_id,po.status into v_company_id,v_status
  from public.purchase_orders po where po.id=p_purchase_id for update;
  if v_company_id is null then raise exception 'Compra não encontrada.'; end if;
  select cm.role into v_role from public.company_members cm
  where cm.company_id=v_company_id and cm.user_id=v_user_id and cm.is_active=true;
  if v_role is null or v_role not in ('admin','manager') then raise exception 'Sem permissão para receber compras.'; end if;
  if v_status<>'draft' then raise exception 'Somente compras em rascunho podem ser recebidas.'; end if;
  if not exists(select 1 from public.purchase_items pi where pi.company_id=v_company_id and pi.purchase_id=p_purchase_id) then
    raise exception 'A compra precisa ter ao menos um item.';
  end if;
  for v_item in
    select pi.id,pi.product_id,pi.quantity,pi.unit_cost,pi.line_total,pi.lot_code,pi.manufacture_date,
      pi.expiration_date,p.product_type,p.manages_expiration,p.average_cost
    from public.purchase_items pi join public.products p
      on p.company_id=pi.company_id and p.id=pi.product_id
    where pi.company_id=v_company_id and pi.purchase_id=p_purchase_id
    order by pi.created_at,pi.id
  loop
    if v_item.product_type not in ('ingredient','packaging','other') then raise exception 'Compra só pode receber insumos, embalagens ou outros materiais.'; end if;
    if v_item.quantity<=0 or v_item.unit_cost<0 then raise exception 'Quantidade e custo normalizados inválidos no item da compra.'; end if;
    if v_item.manages_expiration and v_item.expiration_date is null then raise exception 'Informe a validade para o produto controlado por validade.'; end if;
    select coalesce(sum(sb.quantity_on_hand),0) into v_old_qty
    from public.stock_balances sb where sb.company_id=v_company_id and sb.product_id=v_item.product_id;
    insert into public.stock_lots(company_id,product_id,stock_location_id,purchase_item_id,lot_code,manufacture_date,expiration_date,initial_quantity,unit_cost,created_by)
    select v_company_id,v_item.product_id,po.stock_location_id,v_item.id,
      coalesce(nullif(btrim(v_item.lot_code),''),'COMPRA-'||left(replace(v_item.id::text,'-',''),12)),
      v_item.manufacture_date,v_item.expiration_date,v_item.quantity,v_item.unit_cost,v_user_id
    from public.purchase_orders po where po.id=p_purchase_id returning id into v_lot_id;
    insert into public.stock_movements(company_id,product_id,stock_location_id,lot_id,movement_type,quantity_delta,unit_cost,reference_purchase_id,notes,created_by)
    select v_company_id,v_item.product_id,po.stock_location_id,v_lot_id,'purchase_receipt',v_item.quantity,v_item.unit_cost,p_purchase_id,'Entrada por recebimento de compra',v_user_id
    from public.purchase_orders po where po.id=p_purchase_id;
    v_new_avg:=case when v_old_qty+v_item.quantity=0 then v_item.unit_cost
      else round(((v_old_qty*v_item.average_cost)+(v_item.quantity*v_item.unit_cost))/(v_old_qty+v_item.quantity),8) end;
    update public.products set average_cost=v_new_avg,last_purchase_cost=v_item.unit_cost,cost_updated_at=now()
    where id=v_item.product_id and company_id=v_company_id;
    v_total:=v_total+v_item.line_total;
    v_received_items:=v_received_items+1;
  end loop;
  perform set_config('app.purchase_receiving','true',true);
  update public.purchase_orders set status='received',received_at=now(),received_by=v_user_id,total_amount=v_total
  where id=p_purchase_id and company_id=v_company_id;
  perform set_config('app.purchase_receiving','false',true);
  return jsonb_build_object('purchase_id',p_purchase_id,'status','received','items_received',v_received_items,'total_amount',v_total);
end;
$function$;

create or replace function private.refresh_finished_product_average_cost()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_current_quantity numeric(14,4);
  v_previous_quantity numeric(14,4);
  v_previous_average numeric(18,8);
begin
  if new.movement_type<>'production_output' or new.quantity_delta<=0 then return new; end if;
  select p.average_cost into v_previous_average from public.products p
  where p.company_id=new.company_id and p.id=new.product_id for update;
  select coalesce(sum(sb.quantity_on_hand),0) into v_current_quantity
  from public.stock_balances sb where sb.company_id=new.company_id and sb.product_id=new.product_id;
  v_previous_quantity:=greatest(v_current_quantity-new.quantity_delta,0);
  update public.products set average_cost=case when v_current_quantity<=0 then new.unit_cost
    else round(((v_previous_quantity*coalesce(v_previous_average,0))+(new.quantity_delta*new.unit_cost))/v_current_quantity,8) end,
    cost_updated_at=now() where company_id=new.company_id and id=new.product_id;
  return new;
end;
$function$;
