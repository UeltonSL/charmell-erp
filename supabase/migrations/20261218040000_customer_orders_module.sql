-- Encomendas para clientes e estabelecimentos.
begin;

alter table public.partners drop constraint if exists partners_partner_type_check;
alter table public.partners add constraint partners_partner_type_check
  check (partner_type in ('consignment','direct_sale','both','customer'));

alter table public.financial_entries drop constraint if exists financial_entries_origin_type_check;
alter table public.financial_entries add constraint financial_entries_origin_type_check
  check (origin_type = any (array['manual','sale','purchase','consignment','cash_movement','direct_sale','customer_order']::text[]));

create table public.customer_orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  order_number text not null,
  partner_id uuid,
  customer_name text not null,
  delivery_date date not null,
  delivery_method text not null default 'delivery' check (delivery_method in ('delivery','pickup')),
  delivery_address text,
  stock_location_id uuid,
  subtotal numeric(14,2) not null check (subtotal > 0),
  discount_amount numeric(14,2) not null default 0 check (discount_amount >= 0),
  total_amount numeric(14,2) not null check (total_amount > 0),
  status text not null default 'confirmed' check (status in ('confirmed','in_production','ready','delivered','cancelled')),
  notes text,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  delivered_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users(id),
  cancellation_reason text,
  constraint customer_orders_company_id_id_key unique(company_id,id),
  constraint customer_orders_company_number_key unique(company_id,order_number),
  constraint customer_orders_partner_fk foreign key(company_id,partner_id)
    references public.partners(company_id,id) on delete set null (partner_id),
  constraint customer_orders_location_fk foreign key(company_id,stock_location_id)
    references public.stock_locations(company_id,id)
);

create table public.customer_order_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  customer_order_id uuid not null,
  product_id uuid not null,
  product_name text not null,
  quantity numeric(14,4) not null check (quantity > 0),
  unit_price numeric(14,4) not null check (unit_price > 0),
  line_total numeric(14,2) not null check (line_total > 0),
  created_at timestamptz not null default now(),
  constraint customer_order_items_company_id_id_key unique(company_id,id),
  constraint customer_order_items_order_fk foreign key(company_id,customer_order_id)
    references public.customer_orders(company_id,id),
  constraint customer_order_items_product_fk foreign key(company_id,product_id)
    references public.products(company_id,id)
);

create table public.customer_order_stock_allocations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  customer_order_item_id uuid not null,
  lot_id uuid not null,
  stock_location_id uuid not null,
  quantity numeric(14,4) not null check (quantity > 0),
  unit_cost numeric(14,4) not null check (unit_cost >= 0),
  created_at timestamptz not null default now(),
  constraint customer_order_alloc_item_fk foreign key(company_id,customer_order_item_id)
    references public.customer_order_items(company_id,id),
  constraint customer_order_alloc_lot_fk foreign key(company_id,lot_id)
    references public.stock_lots(company_id,id),
  constraint customer_order_alloc_location_fk foreign key(company_id,stock_location_id)
    references public.stock_locations(company_id,id)
);

create index customer_orders_company_created_idx on public.customer_orders(company_id,created_at desc);
create index customer_orders_company_partner_idx on public.customer_orders(company_id,partner_id);
create index customer_order_items_order_idx on public.customer_order_items(company_id,customer_order_id);

alter table public.customer_orders enable row level security;
alter table public.customer_order_items enable row level security;
alter table public.customer_order_stock_allocations enable row level security;

create policy customer_orders_member_select on public.customer_orders for select
  using (private.is_company_member(company_id));
create policy customer_order_items_member_select on public.customer_order_items for select
  using (private.is_company_member(company_id));
create policy customer_order_allocations_member_select on public.customer_order_stock_allocations for select
  using (private.is_company_member(company_id));

create or replace function private.create_customer_order(
  p_partner_id uuid,
  p_delivery_date date,
  p_delivery_method text,
  p_delivery_address text,
  p_items jsonb,
  p_discount_amount numeric default 0,
  p_notes text default null
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_company uuid;
  v_role text;
  v_customer text;
  v_order uuid;
  v_code text;
  v_item jsonb;
  v_product uuid;
  v_qty numeric(14,4);
  v_price numeric(14,4);
  v_subtotal numeric(14,2) := 0;
  v_discount numeric(14,2);
  v_total numeric(14,2);
begin
  if v_user is null then raise exception 'Sessão autenticada necessária.'; end if;
  select cm.company_id,cm.role into v_company,v_role
  from public.company_members cm join public.companies c on c.id=cm.company_id and c.is_active
  where cm.user_id=v_user and cm.is_active order by cm.created_at limit 1;
  if v_company is null or v_role not in ('admin','manager','operator') then
    raise exception 'Sem permissão para registrar encomendas ou empresa inativa.';
  end if;
  select p.name into v_customer from public.partners p
  where p.company_id=v_company and p.id=p_partner_id and p.is_active;
  if v_customer is null then raise exception 'Selecione um cliente ativo no cadastro de Parceiros.'; end if;
  if p_delivery_method not in ('delivery','pickup') then raise exception 'Forma de entrega inválida.'; end if;
  if p_delivery_method='delivery' and nullif(btrim(p_delivery_address),'') is null then
    raise exception 'Informe o endereço de entrega.';
  end if;
  if p_delivery_date is null or p_delivery_date<current_date then raise exception 'A data de entrega não pode estar no passado.'; end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'Adicione ao menos um produto.'; end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_product := (v_item->>'product_id')::uuid;
    v_qty := (v_item->>'quantity')::numeric;
    v_price := (v_item->>'unit_price')::numeric;
    if v_qty<=0 or v_price<=0 then raise exception 'Quantidade e preço devem ser maiores que zero.'; end if;
    if not exists(select 1 from public.products p where p.company_id=v_company and p.id=v_product
      and p.product_type='finished' and p.is_active) then raise exception 'Produto acabado inválido ou inativo.'; end if;
    v_subtotal := v_subtotal+round(v_qty*v_price,2);
  end loop;
  v_discount:=coalesce(p_discount_amount,0);
  if v_discount<0 or v_discount>=v_subtotal then raise exception 'Desconto inválido.'; end if;
  v_total:=v_subtotal-v_discount;
  v_code:='ENC-'||to_char(now(),'YYMMDD-HH24MISS')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,4));
  insert into public.customer_orders(company_id,order_number,partner_id,customer_name,delivery_date,
    delivery_method,delivery_address,subtotal,discount_amount,total_amount,notes,created_by)
  values(v_company,v_code,p_partner_id,v_customer,p_delivery_date,p_delivery_method,
    nullif(btrim(p_delivery_address),''),v_subtotal,v_discount,v_total,nullif(btrim(p_notes),''),v_user)
  returning id into v_order;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_product := (v_item->>'product_id')::uuid;
    v_qty := (v_item->>'quantity')::numeric;
    v_price := (v_item->>'unit_price')::numeric;
    insert into public.customer_order_items(company_id,customer_order_id,product_id,product_name,quantity,unit_price,line_total)
    select v_company,v_order,p.id,p.name,v_qty,v_price,round(v_qty*v_price,2)
    from public.products p where p.company_id=v_company and p.id=v_product;
  end loop;
  return jsonb_build_object('order_id',v_order,'order_number',v_code,'status','confirmed',
    'subtotal',v_subtotal,'discount_amount',v_discount,'total_amount',v_total);
end;
$$;

create or replace function public.create_customer_order(
  p_partner_id uuid,p_delivery_date date,p_delivery_method text,p_delivery_address text,
  p_items jsonb,p_discount_amount numeric default 0,p_notes text default null
) returns jsonb language sql security definer set search_path = ''
as $$ select private.create_customer_order($1,$2,$3,$4,$5,$6,$7); $$;

create or replace function private.set_customer_order_status(p_order_id uuid,p_status text,p_reason text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_user uuid:=auth.uid(); v_company uuid; v_role text; v_current text;
begin
  if v_user is null then raise exception 'Sessão autenticada necessária.'; end if;
  select o.company_id,o.status into v_company,v_current from public.customer_orders o where o.id=p_order_id for update;
  if v_company is null then raise exception 'Encomenda não encontrada.'; end if;
  select cm.role into v_role from public.company_members cm where cm.company_id=v_company and cm.user_id=v_user and cm.is_active;
  if coalesce(v_role,'') not in ('admin','manager','operator') then raise exception 'Sem permissão para alterar esta encomenda.'; end if;
  if p_status='in_production' and v_current='confirmed' then
    update public.customer_orders set status='in_production' where company_id=v_company and id=p_order_id;
  elsif p_status='ready' and v_current='in_production' then
    update public.customer_orders set status='ready' where company_id=v_company and id=p_order_id;
  elsif p_status='cancelled' and v_current in ('confirmed','in_production','ready') then
    if nullif(btrim(p_reason),'') is null then raise exception 'Informe o motivo do cancelamento.'; end if;
    update public.customer_orders set status='cancelled',cancelled_at=now(),cancelled_by=v_user,cancellation_reason=btrim(p_reason)
      where company_id=v_company and id=p_order_id;
  else raise exception 'Transição de status não permitida.'; end if;
  return jsonb_build_object('order_id',p_order_id,'status',p_status);
end;
$$;

create or replace function public.set_customer_order_status(p_order_id uuid,p_status text,p_reason text default null)
returns jsonb language sql security definer set search_path = ''
as $$ select private.set_customer_order_status($1,$2,$3); $$;

create or replace function private.deliver_customer_order(
  p_order_id uuid,p_stock_location_id uuid,p_payments jsonb default '[]'::jsonb
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid:=auth.uid(); v_company uuid; v_role text; v_status text; v_code text; v_total numeric(14,2);
  v_customer text; v_item record; v_lot record; v_available numeric(14,4); v_remaining numeric(14,4);
  v_take numeric(14,4); v_item_id uuid; v_paid numeric(14,2):=0; v_payment jsonb;
  v_method text; v_amount numeric(14,2); v_entry uuid; v_count integer:=0;
begin
  if v_user is null then raise exception 'Sessão autenticada necessária.'; end if;
  select o.company_id,o.status,o.order_number,o.total_amount,o.customer_name
    into v_company,v_status,v_code,v_total,v_customer
    from public.customer_orders o where o.id=p_order_id for update;
  if v_company is null then raise exception 'Encomenda não encontrada.'; end if;
  select cm.role into v_role from public.company_members cm where cm.company_id=v_company and cm.user_id=v_user and cm.is_active;
  if coalesce(v_role,'') not in ('admin','manager','operator') then raise exception 'Sem permissão para entregar encomendas.'; end if;
  if v_status<>'ready' then raise exception 'A encomenda precisa estar pronta para ser entregue.'; end if;
  if not exists(select 1 from public.stock_locations sl where sl.company_id=v_company and sl.id=p_stock_location_id
    and sl.is_active and sl.location_type in ('own','production')) then raise exception 'Local de estoque próprio inválido.'; end if;
  if p_payments is null or jsonb_typeof(p_payments)<>'array' then raise exception 'Pagamentos inválidos.'; end if;
  for v_payment in select value from jsonb_array_elements(p_payments) loop
    v_method:=v_payment->>'payment_method'; v_amount:=(v_payment->>'amount')::numeric;
    if v_method not in ('cash','pix','debit_card','credit_card','bank_transfer','other') or v_amount<=0 then
      raise exception 'Forma ou valor de pagamento inválido.';
    end if;
    v_paid:=v_paid+v_amount;
  end loop;
  if v_paid>v_total then raise exception 'O recebido não pode superar o total da encomenda.'; end if;
  for v_item in select i.* from public.customer_order_items i where i.company_id=v_company and i.customer_order_id=p_order_id loop
    select coalesce(sum(m.quantity_delta),0) into v_available
    from public.stock_lots l left join public.stock_movements m on m.company_id=l.company_id and m.lot_id=l.id
    where l.company_id=v_company and l.product_id=v_item.product_id and l.stock_location_id=p_stock_location_id
      and (l.expiration_date is null or l.expiration_date>=current_date);
    if v_available<v_item.quantity then raise exception 'Estoque insuficiente para %. Disponível: %, solicitado: %.',v_item.product_name,v_available,v_item.quantity; end if;
    v_remaining:=v_item.quantity;
    perform l.id from public.stock_lots l where l.company_id=v_company and l.stock_location_id=p_stock_location_id
      and l.product_id=v_item.product_id and (l.expiration_date is null or l.expiration_date>=current_date)
      order by l.expiration_date nulls last,l.created_at,l.id for update;
    for v_lot in
      select l.id,l.unit_cost,coalesce(sum(m.quantity_delta),0)::numeric(14,4) as on_hand
      from public.stock_lots l left join public.stock_movements m on m.company_id=l.company_id and m.lot_id=l.id
      where l.company_id=v_company and l.product_id=v_item.product_id and l.stock_location_id=p_stock_location_id
        and (l.expiration_date is null or l.expiration_date>=current_date)
      group by l.id,l.unit_cost,l.expiration_date,l.created_at
      having coalesce(sum(m.quantity_delta),0)>0
      order by l.expiration_date nulls last,l.created_at,l.id
    loop
      exit when v_remaining<=0;
      v_take:=least(v_remaining,v_lot.on_hand);
      if v_take>0 then
        insert into public.customer_order_stock_allocations(company_id,customer_order_item_id,lot_id,stock_location_id,quantity,unit_cost)
        values(v_company,v_item.id,v_lot.id,p_stock_location_id,v_take,v_lot.unit_cost);
        insert into public.stock_movements(company_id,product_id,stock_location_id,lot_id,movement_type,quantity_delta,unit_cost,notes,created_by)
        values(v_company,v_item.product_id,p_stock_location_id,v_lot.id,'sale',-v_take,v_lot.unit_cost,'Entrega da encomenda '||v_code,v_user);
        v_remaining:=v_remaining-v_take; v_count:=v_count+1;
      end if;
    end loop;
    if v_remaining>0 then raise exception 'Não foi possível baixar todo o estoque da encomenda.'; end if;
  end loop;
  insert into public.financial_entries(company_id,direction,description,category,amount,due_date,origin_type,origin_id,notes,created_by)
  values(v_company,'income','Encomenda '||v_code||' — '||v_customer,'Encomendas',v_total,current_date,
    'customer_order',p_order_id,'Recebimento vinculado à entrega da encomenda',v_user)
  returning id into v_entry;
  for v_payment in select value from jsonb_array_elements(p_payments) loop
    v_method:=v_payment->>'payment_method'; v_amount:=(v_payment->>'amount')::numeric;
    insert into public.financial_payments(company_id,financial_entry_id,amount,payment_method,paid_at,notes,created_by)
    values(v_company,v_entry,v_amount,v_method,current_date,'Recebimento na entrega da encomenda '||v_code,v_user);
  end loop;
  update public.customer_orders set status='delivered',stock_location_id=p_stock_location_id,delivered_at=now()
    where company_id=v_company and id=p_order_id;
  return jsonb_build_object('order_id',p_order_id,'order_number',v_code,'status','delivered',
    'financial_entry_id',v_entry,'paid_amount',v_paid,'balance_amount',v_total-v_paid,'stock_lots_debited',v_count);
end;
$$;

create or replace function public.deliver_customer_order(p_order_id uuid,p_stock_location_id uuid,p_payments jsonb default '[]'::jsonb)
returns jsonb language sql security definer set search_path = ''
as $$ select private.deliver_customer_order($1,$2,$3); $$;

revoke all on function private.create_customer_order(uuid,date,text,text,jsonb,numeric,text) from public,anon,authenticated;
revoke all on function private.set_customer_order_status(uuid,text,text) from public,anon,authenticated;
revoke all on function private.deliver_customer_order(uuid,uuid,jsonb) from public,anon,authenticated;
revoke all on function public.create_customer_order(uuid,date,text,text,jsonb,numeric,text) from public,anon;
revoke all on function public.set_customer_order_status(uuid,text,text) from public,anon;
revoke all on function public.deliver_customer_order(uuid,uuid,jsonb) from public,anon;
grant execute on function public.create_customer_order(uuid,date,text,text,jsonb,numeric,text) to authenticated;
grant execute on function public.set_customer_order_status(uuid,text,text) to authenticated;
grant execute on function public.deliver_customer_order(uuid,uuid,jsonb) to authenticated;
grant select on public.customer_orders,public.customer_order_items,public.customer_order_stock_allocations to authenticated;


-- Cria local consignado somente para parceiros que utilizam consignação.
create or replace function private.create_partner_stock_location()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.partner_type in ('consignment','both') then
    insert into public.stock_locations(company_id,partner_id,name,location_type,is_active)
    values(new.company_id,new.id,'Consignado - '||left(new.id::text,8),'partner',new.is_active)
    on conflict(company_id,name) do update set is_active=excluded.is_active;
  else
    update public.stock_locations set is_active=false
    where company_id=new.company_id and partner_id=new.id and location_type='partner';
  end if;
  return new;
end;
$$;
update public.stock_locations sl set is_active=false
from public.partners p
where sl.company_id=p.company_id and sl.partner_id=p.id and sl.location_type='partner'
  and p.partner_type not in ('consignment','both');
drop trigger if exists trg_partner_stock_location on public.partners;
create trigger trg_partner_stock_location
after insert or update of partner_type,is_active on public.partners
for each row execute function private.create_partner_stock_location();

-- Mantém o procedimento de reinicialização compatível com os novos módulos comerciais.
create or replace function private.perform_company_reset()
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_user_id uuid:=auth.uid(); v_company_id uuid; v_company_count integer; v_counts jsonb:='{}'::jsonb; v_count bigint;
begin
 if v_user_id is null then raise exception 'Sessão autenticada necessária.'; end if;
 select count(*) into v_company_count from public.company_members cm where cm.user_id=v_user_id and cm.role='admin' and cm.is_active=true;
 if v_company_count<>1 then raise exception 'É necessário possuir acesso de administrador ativo em exatamente uma empresa para reiniciar os dados.'; end if;
 select cm.company_id into v_company_id from public.company_members cm where cm.user_id=v_user_id and cm.role='admin' and cm.is_active=true limit 1;
 perform set_config('app.company_reset','true',true);

 delete from public.financial_payments where company_id=v_company_id and financial_entry_id in
   (select id from public.financial_entries where company_id=v_company_id and origin_type in ('direct_sale','customer_order'));
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('pagamentos_venda_direta_encomenda',v_count);
 delete from public.financial_entries where company_id=v_company_id and origin_type in ('direct_sale','customer_order');
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('lancamentos_venda_direta_encomenda',v_count);

 delete from public.customer_order_stock_allocations where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('alocacoes_estoque_encomendas',v_count);
 delete from public.customer_order_items where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('itens_encomendas',v_count);
 delete from public.customer_orders where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('encomendas',v_count);
 delete from public.direct_sale_stock_allocations where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('alocacoes_estoque_venda_direta',v_count);
 delete from public.direct_sale_items where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('itens_venda_direta',v_count);
 delete from public.direct_sales where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('vendas_diretas',v_count);

 delete from public.sale_payments where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('pagamentos_vendas',v_count);
 delete from public.cash_register_movements where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('movimentacoes_caixa',v_count);
 delete from public.sale_stock_allocations where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('alocacoes_estoque_vendas',v_count);
 delete from public.sale_items where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('itens_vendas',v_count);
 delete from public.sales where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('vendas',v_count);
 delete from public.cash_register_sessions where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('sessoes_caixa',v_count);
 delete from public.consignment_settlement_items where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('itens_acerto_consignacao',v_count);
 delete from public.consignment_settlements where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('acertos_consignacao',v_count);
 delete from public.consignment_remittance_items where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('itens_remessa_consignacao',v_count);
 delete from public.consignment_remittances where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('remessas_consignacao',v_count);
 delete from public.production_items where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('itens_producao',v_count);
 delete from public.production_orders where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('ordens_producao',v_count);
 delete from public.recipe_items where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('itens_ficha_tecnica',v_count);
 delete from public.recipes where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('fichas_tecnicas',v_count);
 delete from public.stock_movements where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('movimentacoes_estoque',v_count);
 delete from public.stock_lots where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('lotes_estoque',v_count);
 delete from public.purchase_items where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('itens_compra',v_count);
 delete from public.purchase_orders where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('compras',v_count);
 delete from public.products where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('produtos',v_count);
 delete from public.suppliers where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('fornecedores',v_count);
 delete from public.stock_locations where company_id=v_company_id and partner_id is not null;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('locais_estoque_parceiros',v_count);
 delete from public.partners where company_id=v_company_id;
 get diagnostics v_count=row_count; v_counts:=v_counts||jsonb_build_object('parceiros',v_count);
 insert into public.company_reset_history(company_id,performed_by,deleted_counts) values(v_company_id,v_user_id,v_counts);
 return jsonb_build_object('company_id',v_company_id,'reset_at',now(),'deleted_counts',v_counts);
end;
$function$;

commit;
