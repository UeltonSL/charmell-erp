create or replace function private.guard_purchase_order_status()
returns trigger language plpgsql set search_path='' as $$
begin
 if old.status<>'draft' then raise exception 'Compras recebidas ou canceladas são imutáveis.'; end if;
 if new.status is distinct from old.status and coalesce(current_setting('app.purchase_receiving',true),'false')<>'true' then
  raise exception 'O status da compra só pode ser alterado pela rotina controlada.';
 end if;
 return new;
end; $$;

drop trigger if exists guard_purchase_order_status on public.purchase_orders;
create trigger guard_purchase_order_status before update on public.purchase_orders
for each row execute function private.guard_purchase_order_status();
