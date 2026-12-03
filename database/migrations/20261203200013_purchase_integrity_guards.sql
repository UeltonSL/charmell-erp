create or replace function private.guard_purchase_order_status()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.status is distinct from old.status and coalesce(current_setting('app.purchase_receiving',true),'false')<>'true' then
  raise exception 'O status da compra só pode ser alterado pela rotina controlada.';
 end if;
 return new;
end; $$;
create trigger guard_purchase_order_status before update of status on public.purchase_orders
for each row execute function private.guard_purchase_order_status();

create or replace function private.guard_purchase_item_changes()
returns trigger language plpgsql set search_path='' as $$
declare v_purchase_id uuid; v_status text;
begin
 v_purchase_id:=case when tg_op='DELETE' then old.purchase_id else new.purchase_id end;
 select po.status into v_status from public.purchase_orders po where po.id=v_purchase_id for update;
 if v_status is distinct from 'draft' then raise exception 'Itens de compras recebidas ou canceladas não podem ser alterados.'; end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end; $$;
create trigger guard_purchase_item_changes before insert or update or delete on public.purchase_items
for each row execute function private.guard_purchase_item_changes();
