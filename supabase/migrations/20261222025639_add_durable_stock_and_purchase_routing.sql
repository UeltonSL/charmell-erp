
ALTER TABLE public.products DROP CONSTRAINT products_product_type_check;
UPDATE public.products SET product_type = 'packaging', updated_at = now()
WHERE product_type = 'other' AND lower(name) LIKE 'sacola biodegradavel%';
UPDATE public.products SET product_type = 'durable', updated_at = now()
WHERE product_type = 'other';
ALTER TABLE public.products ADD CONSTRAINT products_product_type_check
  CHECK (product_type = ANY (ARRAY['finished'::text, 'ingredient'::text, 'packaging'::text, 'durable'::text]));

ALTER TABLE public.stock_locations DROP CONSTRAINT stock_locations_location_type_check;
ALTER TABLE public.stock_locations ADD CONSTRAINT stock_locations_location_type_check
  CHECK (location_type = ANY (ARRAY['own'::text, 'partner'::text, 'production'::text, 'quarantine'::text, 'durable'::text]));

ALTER TABLE public.purchase_items ADD COLUMN stock_location_id uuid;
ALTER TABLE public.purchase_items ADD CONSTRAINT purchase_items_company_stock_location_fk
  FOREIGN KEY (company_id, stock_location_id) REFERENCES public.stock_locations(company_id, id);

INSERT INTO public.stock_locations (company_id, name, location_type, is_active)
SELECT c.id, 'Duráveis', 'durable', true
FROM public.companies c
WHERE NOT EXISTS (SELECT 1 FROM public.stock_locations sl WHERE sl.company_id=c.id AND sl.location_type='durable');

CREATE OR REPLACE FUNCTION private.receive_purchase_internal(p_purchase_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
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
  v_destination_location_id uuid;
begin
  if v_user_id is null then raise exception 'Autenticação obrigatória.'; end if;
  select po.company_id,po.status into v_company_id,v_status from public.purchase_orders po where po.id=p_purchase_id for update;
  if v_company_id is null then raise exception 'Compra não encontrada.'; end if;
  select cm.role into v_role from public.company_members cm where cm.company_id=v_company_id and cm.user_id=v_user_id and cm.is_active=true;
  if v_role is null or v_role not in ('admin','manager') then raise exception 'Sem permissão para receber compras.'; end if;
  if v_status<>'draft' then raise exception 'Somente compras em rascunho podem ser recebidas.'; end if;
  if not exists(select 1 from public.purchase_items pi where pi.company_id=v_company_id and pi.purchase_id=p_purchase_id) then raise exception 'A compra precisa ter ao menos um item.'; end if;
  for v_item in
    select pi.id,pi.product_id,pi.quantity,pi.unit_cost,pi.line_total,pi.lot_code,pi.manufacture_date,pi.expiration_date,pi.stock_location_id,
      p.product_type,p.manages_expiration,p.average_cost
    from public.purchase_items pi join public.products p on p.company_id=pi.company_id and p.id=pi.product_id
    where pi.company_id=v_company_id and pi.purchase_id=p_purchase_id order by pi.created_at,pi.id
  loop
    if v_item.product_type not in ('ingredient','packaging','durable') then raise exception 'Compra só pode receber ingredientes, embalagens ou duráveis.'; end if;
    if v_item.quantity<=0 or v_item.unit_cost<0 then raise exception 'Quantidade e custo normalizados inválidos no item da compra.'; end if;
    if v_item.manages_expiration and v_item.expiration_date is null then raise exception 'Informe a validade para o produto controlado por validade.'; end if;
    v_destination_location_id:=v_item.stock_location_id;
    if v_destination_location_id is null and v_item.product_type='durable' then
      select sl.id into v_destination_location_id from public.stock_locations sl
      where sl.company_id=v_company_id and sl.location_type='durable' and sl.is_active order by sl.created_at,sl.id limit 1;
    end if;
    if v_destination_location_id is null then
      select po.stock_location_id into v_destination_location_id from public.purchase_orders po where po.id=p_purchase_id and po.company_id=v_company_id;
    end if;
    if not exists(select 1 from public.stock_locations sl where sl.company_id=v_company_id and sl.id=v_destination_location_id and sl.is_active
      and sl.location_type in ('own','production','quarantine','durable')) then raise exception 'Destino de estoque inválido para o item %.',v_item.id; end if;
    select coalesce(sum(sb.quantity_on_hand),0) into v_old_qty from public.stock_balances sb where sb.company_id=v_company_id and sb.product_id=v_item.product_id;
    insert into public.stock_lots(company_id,product_id,stock_location_id,purchase_item_id,lot_code,manufacture_date,expiration_date,initial_quantity,unit_cost,created_by)
    values(v_company_id,v_item.product_id,v_destination_location_id,v_item.id,
      coalesce(nullif(btrim(v_item.lot_code),''),'COMPRA-'||left(replace(v_item.id::text,'-',''),12)),
      v_item.manufacture_date,v_item.expiration_date,v_item.quantity,v_item.unit_cost,v_user_id) returning id into v_lot_id;
    insert into public.stock_movements(company_id,product_id,stock_location_id,lot_id,movement_type,quantity_delta,unit_cost,reference_purchase_id,notes,created_by)
    values(v_company_id,v_item.product_id,v_destination_location_id,v_lot_id,'purchase_receipt',v_item.quantity,v_item.unit_cost,p_purchase_id,'Entrada por recebimento de compra',v_user_id);
    v_new_avg:=case when v_old_qty+v_item.quantity=0 then v_item.unit_cost else round(((v_old_qty*v_item.average_cost)+(v_item.quantity*v_item.unit_cost))/(v_old_qty+v_item.quantity),8) end;
    update public.products set average_cost=v_new_avg,last_purchase_cost=v_item.unit_cost,cost_updated_at=now() where id=v_item.product_id and company_id=v_company_id;
    v_total:=v_total+v_item.line_total;
    v_received_items:=v_received_items+1;
  end loop;
  perform set_config('app.purchase_receiving','true',true);
  update public.purchase_orders set status='received',received_at=now(),received_by=v_user_id,total_amount=v_total where id=p_purchase_id and company_id=v_company_id;
  perform set_config('app.purchase_receiving','false',true);
  return jsonb_build_object('purchase_id',p_purchase_id,'status','received','items_received',v_received_items,'total_amount',v_total);
end;
$function$;
