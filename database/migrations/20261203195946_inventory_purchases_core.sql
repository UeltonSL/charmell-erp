-- Inventory and purchasing foundation
alter table public.products
  add column if not exists average_cost numeric(14,4) not null default 0 check (average_cost >= 0),
  add column if not exists last_purchase_cost numeric(14,4) check (last_purchase_cost is null or last_purchase_cost >= 0),
  add column if not exists cost_updated_at timestamptz;

create table public.purchase_orders (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id),
 supplier_id uuid not null, stock_location_id uuid not null, document_number text,
 purchased_at date not null default current_date, received_at timestamptz, received_by uuid references auth.users(id),
 status text not null default 'draft' check (status in ('draft','received','cancelled')),
 total_amount numeric(14,2) not null default 0 check (total_amount >= 0), notes text,
 created_by uuid references auth.users(id) default auth.uid(), created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(), unique(company_id,id),
 foreign key(company_id,supplier_id) references public.suppliers(company_id,id),
 foreign key(company_id,stock_location_id) references public.stock_locations(company_id,id)
);

create table public.purchase_items (
 id uuid primary key default gen_random_uuid(), company_id uuid not null, purchase_id uuid not null, product_id uuid not null,
 quantity numeric(14,4) not null check(quantity > 0), unit_cost numeric(14,4) not null check(unit_cost >= 0),
 line_total numeric(14,2) generated always as(round(quantity*unit_cost,2)) stored,
 lot_code text, manufacture_date date, expiration_date date, notes text, created_at timestamptz not null default now(),
 unique(company_id,id),
 foreign key(company_id,purchase_id) references public.purchase_orders(company_id,id) on delete restrict,
 foreign key(company_id,product_id) references public.products(company_id,id),
 check(manufacture_date is null or expiration_date is null or expiration_date >= manufacture_date)
);

create table public.stock_lots (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id),
 product_id uuid not null, stock_location_id uuid not null, purchase_item_id uuid, lot_code text not null,
 manufacture_date date, expiration_date date, initial_quantity numeric(14,4) not null check(initial_quantity > 0),
 unit_cost numeric(14,4) not null default 0 check(unit_cost >= 0), created_at timestamptz not null default now(),
 created_by uuid references auth.users(id) default auth.uid(), unique(company_id,id),
 foreign key(company_id,product_id) references public.products(company_id,id),
 foreign key(company_id,stock_location_id) references public.stock_locations(company_id,id),
 foreign key(company_id,purchase_item_id) references public.purchase_items(company_id,id),
 check(manufacture_date is null or expiration_date is null or expiration_date >= manufacture_date)
);

create table public.stock_movements (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id),
 product_id uuid not null, stock_location_id uuid not null, lot_id uuid not null,
 movement_type text not null check(movement_type in ('purchase_receipt','production_consumption','production_output','sale','consignment_out','consignment_return','adjustment_in','adjustment_out','transfer_in','transfer_out','waste','return')),
 quantity_delta numeric(14,4) not null check(quantity_delta <> 0), unit_cost numeric(14,4) not null default 0 check(unit_cost >= 0),
 reference_purchase_id uuid, notes text, created_by uuid references auth.users(id) default auth.uid(),
 created_at timestamptz not null default now(),
 foreign key(company_id,product_id) references public.products(company_id,id),
 foreign key(company_id,stock_location_id) references public.stock_locations(company_id,id),
 foreign key(company_id,lot_id) references public.stock_lots(company_id,id),
 foreign key(company_id,reference_purchase_id) references public.purchase_orders(company_id,id)
);

create index idx_purchase_orders_company_date on public.purchase_orders(company_id,purchased_at desc);
create index idx_purchase_orders_company_supplier on public.purchase_orders(company_id,supplier_id);
create index idx_purchase_items_company_purchase on public.purchase_items(company_id,purchase_id);
create index idx_purchase_items_company_product on public.purchase_items(company_id,product_id);
create index idx_stock_lots_company_product_expiry on public.stock_lots(company_id,product_id,expiration_date);
create index idx_stock_lots_company_location on public.stock_lots(company_id,stock_location_id);
create index idx_stock_movements_company_product_date on public.stock_movements(company_id,product_id,created_at desc);
create index idx_stock_movements_company_lot on public.stock_movements(company_id,lot_id,created_at);

create trigger set_purchase_orders_updated_at before update on public.purchase_orders
for each row execute function private.set_updated_at();

alter table public.purchase_orders enable row level security;
alter table public.purchase_items enable row level security;
alter table public.stock_lots enable row level security;
alter table public.stock_movements enable row level security;

create policy purchase_orders_member_select on public.purchase_orders for select to authenticated using(private.is_company_member(company_id));
create policy purchase_orders_member_insert on public.purchase_orders for insert to authenticated with check(private.is_company_member(company_id));
create policy purchase_orders_member_update on public.purchase_orders for update to authenticated using(private.is_company_member(company_id)) with check(private.is_company_member(company_id));
create policy purchase_orders_admin_delete on public.purchase_orders for delete to authenticated using(private.is_company_admin(company_id));
create policy purchase_items_member_select on public.purchase_items for select to authenticated using(private.is_company_member(company_id));
create policy purchase_items_member_insert on public.purchase_items for insert to authenticated with check(private.is_company_member(company_id));
create policy purchase_items_member_update on public.purchase_items for update to authenticated using(private.is_company_member(company_id)) with check(private.is_company_member(company_id));
create policy purchase_items_admin_delete on public.purchase_items for delete to authenticated using(private.is_company_admin(company_id));
create policy stock_lots_member_select on public.stock_lots for select to authenticated using(private.is_company_member(company_id));
create policy stock_movements_member_select on public.stock_movements for select to authenticated using(private.is_company_member(company_id));

grant select,insert,update,delete on public.purchase_orders to authenticated;
grant select,insert,update,delete on public.purchase_items to authenticated;
grant select on public.stock_lots,public.stock_movements to authenticated;

create or replace view public.stock_balances with(security_invoker=true) as
select l.company_id,l.id as lot_id,l.product_id,l.stock_location_id,l.lot_code,l.manufacture_date,l.expiration_date,
 l.initial_quantity,l.unit_cost,coalesce(sum(m.quantity_delta),0)::numeric(14,4) as quantity_on_hand
from public.stock_lots l left join public.stock_movements m
 on m.company_id=l.company_id and m.lot_id=l.id
group by l.company_id,l.id,l.product_id,l.stock_location_id,l.lot_code,l.manufacture_date,l.expiration_date,l.initial_quantity,l.unit_cost;
grant select on public.stock_balances to authenticated;

create or replace function public.receive_purchase(p_purchase_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_user_id uuid:=auth.uid(); v_company_id uuid; v_status text; v_role text; v_item record;
 v_old_qty numeric(14,4); v_new_avg numeric(14,4); v_total numeric(14,2):=0; v_lot_id uuid; v_received_items integer:=0;
begin
 if v_user_id is null then raise exception 'Autenticação obrigatória.'; end if;
 select po.company_id,po.status into v_company_id,v_status from public.purchase_orders po where po.id=p_purchase_id for update;
 if v_company_id is null then raise exception 'Compra não encontrada.'; end if;
 select cm.role into v_role from public.company_members cm where cm.company_id=v_company_id and cm.user_id=v_user_id and cm.is_active=true;
 if v_role is null or v_role not in('admin','manager') then raise exception 'Sem permissão para receber compras.'; end if;
 if v_status<>'draft' then raise exception 'Somente compras em rascunho podem ser recebidas.'; end if;
 if not exists(select 1 from public.purchase_items pi where pi.company_id=v_company_id and pi.purchase_id=p_purchase_id) then raise exception 'A compra precisa ter ao menos um item.'; end if;
 for v_item in
  select pi.id,pi.product_id,pi.quantity,pi.unit_cost,pi.line_total,pi.lot_code,pi.manufacture_date,pi.expiration_date,
   p.product_type,p.manages_expiration,p.average_cost
  from public.purchase_items pi join public.products p on p.company_id=pi.company_id and p.id=pi.product_id
  where pi.company_id=v_company_id and pi.purchase_id=p_purchase_id order by pi.created_at,pi.id
 loop
  if v_item.product_type not in('ingredient','packaging','other') then raise exception 'Compra só pode receber insumos, embalagens ou outros materiais.'; end if;
  if v_item.manages_expiration and v_item.expiration_date is null then raise exception 'Informe a validade para o produto controlado por validade.'; end if;
  select coalesce(sum(sb.quantity_on_hand),0) into v_old_qty from public.stock_balances sb where sb.company_id=v_company_id and sb.product_id=v_item.product_id;
  insert into public.stock_lots(company_id,product_id,stock_location_id,purchase_item_id,lot_code,manufacture_date,expiration_date,initial_quantity,unit_cost,created_by)
  select v_company_id,v_item.product_id,po.stock_location_id,v_item.id,
   coalesce(nullif(btrim(v_item.lot_code),''),'COMPRA-'||left(replace(v_item.id::text,'-',''),12)),
   v_item.manufacture_date,v_item.expiration_date,v_item.quantity,v_item.unit_cost,v_user_id
  from public.purchase_orders po where po.id=p_purchase_id returning id into v_lot_id;
  insert into public.stock_movements(company_id,product_id,stock_location_id,lot_id,movement_type,quantity_delta,unit_cost,reference_purchase_id,notes,created_by)
  select v_company_id,v_item.product_id,po.stock_location_id,v_lot_id,'purchase_receipt',v_item.quantity,v_item.unit_cost,p_purchase_id,'Entrada por recebimento de compra',v_user_id
  from public.purchase_orders po where po.id=p_purchase_id;
  v_new_avg:=case when v_old_qty+v_item.quantity=0 then v_item.unit_cost else round(((v_old_qty*v_item.average_cost)+(v_item.quantity*v_item.unit_cost))/(v_old_qty+v_item.quantity),4) end;
  update public.products set average_cost=v_new_avg,last_purchase_cost=v_item.unit_cost,cost_updated_at=now()
   where id=v_item.product_id and company_id=v_company_id;
  v_total:=v_total+v_item.line_total; v_received_items:=v_received_items+1;
 end loop;
 perform set_config('app.purchase_receiving','true',true);
 update public.purchase_orders set status='received',received_at=now(),received_by=v_user_id,total_amount=v_total
  where id=p_purchase_id and company_id=v_company_id;
 perform set_config('app.purchase_receiving','false',true);
 return jsonb_build_object('purchase_id',p_purchase_id,'status','received','items_received',v_received_items,'total_amount',v_total);
end; $$;
revoke all on function public.receive_purchase(uuid) from public,anon;
grant execute on function public.receive_purchase(uuid) to authenticated;
