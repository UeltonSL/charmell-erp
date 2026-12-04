-- Rotinas transacionais do módulo Produção.
create or replace function private.create_production_order(
  p_recipe_id uuid,p_planned_quantity numeric,p_source_stock_location_id uuid,
  p_output_stock_location_id uuid,p_manufacture_date date,p_expiration_date date,
  p_batch_code text,p_notes text
)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare
  v_user_id uuid:=auth.uid(); v_company_id uuid; v_role text; v_product_id uuid;
  v_recipe_yield numeric; v_order_id uuid; v_batch_code text;
  v_source_valid boolean; v_output_valid boolean; v_item record;
begin
  if v_user_id is null then raise exception 'Sessão autenticada necessária.'; end if;
  if p_planned_quantity is null or p_planned_quantity<=0 then raise exception 'A quantidade planejada deve ser maior que zero.'; end if;
  if p_manufacture_date is null then raise exception 'Informe a data de fabricação.'; end if;
  select r.company_id,r.product_id,r.yield_quantity into v_company_id,v_product_id,v_recipe_yield
  from public.recipes r where r.id=p_recipe_id and r.is_current=true for share;
  if v_company_id is null then raise exception 'Ficha técnica atual não encontrada.'; end if;
  select cm.role into v_role from public.company_members cm
  where cm.company_id=v_company_id and cm.user_id=v_user_id and cm.is_active=true;
  if v_role is null or v_role not in('admin','manager','operator') then raise exception 'Você não tem permissão para abrir ordens de produção.'; end if;
  if not exists(select 1 from public.products p where p.company_id=v_company_id and p.id=v_product_id and p.product_type='finished' and p.is_active=true) then
    raise exception 'O produto acabado desta ficha não está ativo.';
  end if;
  select exists(select 1 from public.stock_locations sl where sl.company_id=v_company_id and sl.id=p_source_stock_location_id and sl.is_active and sl.location_type in('own','production')) into v_source_valid;
  select exists(select 1 from public.stock_locations sl where sl.company_id=v_company_id and sl.id=p_output_stock_location_id and sl.is_active and sl.location_type in('own','production')) into v_output_valid;
  if not v_source_valid or not v_output_valid then raise exception 'Selecione locais de estoque próprios/produção ativos para origem e destino.'; end if;
  if exists(select 1 from public.products p where p.company_id=v_company_id and p.id=v_product_id and p.manages_expiration=true) and p_expiration_date is null then
    raise exception 'Este produto controla validade. Informe a data de vencimento do lote produzido.';
  end if;
  if p_expiration_date is not null and p_expiration_date<p_manufacture_date then raise exception 'A validade não pode ser anterior à fabricação.'; end if;
  v_batch_code:=coalesce(nullif(btrim(p_batch_code),''),'PROD-'||to_char(p_manufacture_date,'YYYYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6)));
  insert into public.production_orders(company_id,recipe_id,product_id,source_stock_location_id,output_stock_location_id,batch_code,planned_quantity,manufacture_date,expiration_date,notes,created_by)
  values(v_company_id,p_recipe_id,v_product_id,p_source_stock_location_id,p_output_stock_location_id,v_batch_code,p_planned_quantity,p_manufacture_date,p_expiration_date,nullif(btrim(p_notes),''),v_user_id)
  returning id into v_order_id;
  for v_item in select ri.ingredient_product_id,ri.quantity,ri.unit_cost_snapshot,ri.line_order from public.recipe_items ri
    where ri.company_id=v_company_id and ri.recipe_id=p_recipe_id order by ri.line_order
  loop
    insert into public.production_items(company_id,production_order_id,ingredient_product_id,quantity_required,recipe_unit_cost_snapshot,line_order)
    values(v_company_id,v_order_id,v_item.ingredient_product_id,round(v_item.quantity*p_planned_quantity/v_recipe_yield,4),v_item.unit_cost_snapshot,v_item.line_order);
  end loop;
  if not exists(select 1 from public.production_items pi where pi.company_id=v_company_id and pi.production_order_id=v_order_id) then raise exception 'A ficha técnica não possui ingredientes ou embalagens.'; end if;
  return v_order_id;
end;
$function$;

create or replace function public.create_production_order(
  p_recipe_id uuid,p_planned_quantity numeric,p_source_stock_location_id uuid,
  p_output_stock_location_id uuid,p_manufacture_date date,p_expiration_date date,
  p_batch_code text,p_notes text
)
returns uuid language sql security invoker set search_path=''
as $function$ select private.create_production_order($1,$2,$3,$4,$5,$6,$7,$8); $function$;

create or replace function private.complete_production_order(p_order_id uuid,p_produced_quantity numeric)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare
  v_user_id uuid:=auth.uid(); v_company_id uuid; v_role text; v_order record;
  v_item record; v_lot record; v_available numeric(14,4); v_remaining numeric(14,4);
  v_take numeric(14,4); v_item_cost numeric(14,4); v_total_cost numeric(14,4):=0;
  v_lot_id uuid; v_consumed_items integer:=0; v_output_unit_cost numeric(14,6);
begin
  if v_user_id is null then raise exception 'Sessão autenticada necessária.'; end if;
  select po.* into v_order from public.production_orders po where po.id=p_order_id for update;
  if v_order.id is null then raise exception 'Ordem de produção não encontrada.'; end if;
  v_company_id:=v_order.company_id;
  select cm.role into v_role from public.company_members cm where cm.company_id=v_company_id and cm.user_id=v_user_id and cm.is_active=true;
  if v_role is null or v_role not in('admin','manager','operator') then raise exception 'Sem permissão para concluir esta produção.'; end if;
  if v_order.status<>'draft' then raise exception 'Somente ordens em rascunho podem ser concluídas.'; end if;
  if p_produced_quantity is null or p_produced_quantity<=0 then raise exception 'A quantidade efetivamente produzida deve ser maior que zero.'; end if;
  perform l.id from public.stock_lots l where l.company_id=v_company_id and l.stock_location_id=v_order.source_stock_location_id
    order by l.expiration_date nulls last,l.created_at,l.id for update;
  for v_item in select pi.id,pi.ingredient_product_id,pi.quantity_required from public.production_items pi
    where pi.company_id=v_company_id and pi.production_order_id=p_order_id order by pi.line_order
  loop
    select coalesce(sum(sb.quantity_on_hand),0) into v_available from public.stock_balances sb
    where sb.company_id=v_company_id and sb.product_id=v_item.ingredient_product_id and sb.stock_location_id=v_order.source_stock_location_id;
    if v_available<v_item.quantity_required then
      raise exception 'Estoque insuficiente para o insumo %. Necessário: %, disponível: %.',
        (select p.name from public.products p where p.id=v_item.ingredient_product_id),v_item.quantity_required,v_available;
    end if;
    v_remaining:=v_item.quantity_required; v_item_cost:=0;
    for v_lot in
      select l.id,l.unit_cost,coalesce(sum(m.quantity_delta),0)::numeric(14,4) as on_hand,l.expiration_date,l.created_at
      from public.stock_lots l left join public.stock_movements m on m.company_id=l.company_id and m.lot_id=l.id
      where l.company_id=v_company_id and l.product_id=v_item.ingredient_product_id and l.stock_location_id=v_order.source_stock_location_id
      group by l.id,l.unit_cost,l.expiration_date,l.created_at
      having coalesce(sum(m.quantity_delta),0)>0
      order by l.expiration_date nulls last,l.created_at,l.id
    loop
      exit when v_remaining<=0;
      v_take:=least(v_remaining,v_lot.on_hand);
      if v_take>0 then
        insert into public.stock_movements(company_id,product_id,stock_location_id,lot_id,movement_type,quantity_delta,unit_cost,notes,created_by)
        values(v_company_id,v_item.ingredient_product_id,v_order.source_stock_location_id,v_lot.id,'production_consumption',-v_take,v_lot.unit_cost,'Consumo da ordem de produção '||v_order.batch_code,v_user_id);
        v_item_cost:=v_item_cost+round(v_take*v_lot.unit_cost,4); v_remaining:=v_remaining-v_take;
      end if;
    end loop;
    if v_remaining>0 then raise exception 'Não foi possível reservar todo o estoque do insumo.'; end if;
    update public.production_items set quantity_consumed=quantity_required,actual_total_cost=v_item_cost where id=v_item.id and company_id=v_company_id;
    v_total_cost:=v_total_cost+v_item_cost; v_consumed_items:=v_consumed_items+1;
  end loop;
  v_output_unit_cost:=round(v_total_cost/p_produced_quantity,6);
  insert into public.stock_lots(company_id,product_id,stock_location_id,lot_code,manufacture_date,expiration_date,initial_quantity,unit_cost,created_by)
  values(v_company_id,v_order.product_id,v_order.output_stock_location_id,v_order.batch_code,v_order.manufacture_date,v_order.expiration_date,p_produced_quantity,v_output_unit_cost,v_user_id)
  returning id into v_lot_id;
  insert into public.stock_movements(company_id,product_id,stock_location_id,lot_id,movement_type,quantity_delta,unit_cost,notes,created_by)
  values(v_company_id,v_order.product_id,v_order.output_stock_location_id,v_lot_id,'production_output',p_produced_quantity,v_output_unit_cost,'Entrada da produção '||v_order.batch_code,v_user_id);
  update public.production_orders set status='completed',produced_quantity=p_produced_quantity,total_cost=v_total_cost,unit_cost=v_output_unit_cost,completed_at=now(),completed_by=v_user_id
  where id=p_order_id and company_id=v_company_id;
  return jsonb_build_object('production_order_id',p_order_id,'batch_code',v_order.batch_code,'consumed_items',v_consumed_items,
    'produced_quantity',p_produced_quantity,'total_cost',v_total_cost,'unit_cost',v_output_unit_cost,'output_lot_id',v_lot_id);
end;
$function$;

create or replace function public.complete_production_order(p_order_id uuid,p_produced_quantity numeric)
returns jsonb language sql security invoker set search_path=''
as $function$ select private.complete_production_order($1,$2); $function$;

create or replace function private.cancel_production_order(p_order_id uuid)
returns void language plpgsql security definer set search_path=''
as $function$
declare v_user_id uuid:=auth.uid(); v_company_id uuid; v_status text; v_role text;
begin
  if v_user_id is null then raise exception 'Sessão autenticada necessária.'; end if;
  select po.company_id,po.status into v_company_id,v_status from public.production_orders po where po.id=p_order_id for update;
  if v_company_id is null then raise exception 'Ordem de produção não encontrada.'; end if;
  select cm.role into v_role from public.company_members cm where cm.company_id=v_company_id and cm.user_id=v_user_id and cm.is_active=true;
  if v_role is null or v_role not in('admin','manager','operator') then raise exception 'Sem permissão para cancelar esta ordem.'; end if;
  if v_status<>'draft' then raise exception 'Somente ordens em rascunho podem ser canceladas.'; end if;
  update public.production_orders set status='cancelled' where id=p_order_id and company_id=v_company_id;
end;
$function$;

create or replace function public.cancel_production_order(p_order_id uuid)
returns void language sql security invoker set search_path=''
as $function$ select private.cancel_production_order($1); $function$;

revoke all on function private.create_production_order(uuid,numeric,uuid,uuid,date,date,text,text) from public,anon;
revoke all on function private.complete_production_order(uuid,numeric) from public,anon;
revoke all on function private.cancel_production_order(uuid) from public,anon;
grant execute on function private.create_production_order(uuid,numeric,uuid,uuid,date,date,text,text) to authenticated;
grant execute on function private.complete_production_order(uuid,numeric) to authenticated;
grant execute on function private.cancel_production_order(uuid) to authenticated;
revoke all on function public.create_production_order(uuid,numeric,uuid,uuid,date,date,text,text) from public,anon;
revoke all on function public.complete_production_order(uuid,numeric) from public,anon;
revoke all on function public.cancel_production_order(uuid) from public,anon;
grant execute on function public.create_production_order(uuid,numeric,uuid,uuid,date,date,text,text) to authenticated;
grant execute on function public.complete_production_order(uuid,numeric) to authenticated;
grant execute on function public.cancel_production_order(uuid) to authenticated;
