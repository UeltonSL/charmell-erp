-- Venda direta para estabelecimentos, usando o cadastro compartilhado de parceiros.
-- Não altera o fluxo do PDV nem o fluxo de consignação.
begin;

alter table public.financial_entries
  drop constraint if exists financial_entries_origin_type_check;
alter table public.financial_entries
  add constraint financial_entries_origin_type_check
  check (origin_type = any (array['manual','sale','purchase','consignment','cash_movement','direct_sale']::text[]));

create table public.direct_sales (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  sale_number text not null,
  partner_id uuid,
  partner_name text not null,
  stock_location_id uuid not null,
  subtotal numeric(14,2) not null check (subtotal >= 0),
  discount_amount numeric(14,2) not null default 0 check (discount_amount >= 0),
  total_amount numeric(14,2) not null check (total_amount > 0),
  due_date date not null default current_date,
  status text not null default 'completed' check (status in ('completed','cancelled')),
  notes text,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users(id),
  cancellation_reason text,
  constraint direct_sales_company_id_id_key unique(company_id,id),
  constraint direct_sales_company_number_key unique(company_id,sale_number),
  constraint direct_sales_partner_fk foreign key(company_id,partner_id)
    references public.partners(company_id,id) on delete set null (partner_id),
  constraint direct_sales_location_fk foreign key(company_id,stock_location_id)
    references public.stock_locations(company_id,id)
);

create table public.direct_sale_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  direct_sale_id uuid not null,
  product_id uuid not null,
  quantity numeric(14,4) not null check (quantity > 0),
  unit_price numeric(14,4) not null check (unit_price > 0),
  unit_cost numeric(14,4) not null default 0 check (unit_cost >= 0),
  line_total numeric(14,2) not null check (line_total > 0),
  created_at timestamptz not null default now(),
  constraint direct_sale_items_sale_fk foreign key(company_id,direct_sale_id)
    references public.direct_sales(company_id,id),
  constraint direct_sale_items_product_fk foreign key(company_id,product_id)
    references public.products(company_id,id),
  constraint direct_sale_items_company_id_id_key unique(company_id,id)
);

create table public.direct_sale_stock_allocations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  direct_sale_item_id uuid not null,
  lot_id uuid not null,
  stock_location_id uuid not null,
  quantity numeric(14,4) not null check (quantity > 0),
  unit_cost numeric(14,4) not null check (unit_cost >= 0),
  created_at timestamptz not null default now(),
  constraint direct_sale_alloc_item_fk foreign key(company_id,direct_sale_item_id)
    references public.direct_sale_items(company_id,id),
  constraint direct_sale_alloc_lot_fk foreign key(company_id,lot_id)
    references public.stock_lots(company_id,id),
  constraint direct_sale_alloc_location_fk foreign key(company_id,stock_location_id)
    references public.stock_locations(company_id,id)
);

create index direct_sales_company_created_idx on public.direct_sales(company_id,created_at desc);
create index direct_sales_company_partner_idx on public.direct_sales(company_id,partner_id);
create index direct_sale_items_company_sale_idx on public.direct_sale_items(company_id,direct_sale_id);
create index direct_sale_allocations_item_idx on public.direct_sale_stock_allocations(company_id,direct_sale_item_id);

alter table public.direct_sales enable row level security;
alter table public.direct_sale_items enable row level security;
alter table public.direct_sale_stock_allocations enable row level security;

create policy direct_sales_member_select on public.direct_sales for select
  using (private.is_company_member(company_id));
create policy direct_sale_items_member_select on public.direct_sale_items for select
  using (private.is_company_member(company_id));
create policy direct_sale_allocations_member_select on public.direct_sale_stock_allocations for select
  using (private.is_company_member(company_id));

create or replace function private.create_direct_sale(
  p_partner_id uuid,
  p_stock_location_id uuid,
  p_items jsonb,
  p_payments jsonb default '[]'::jsonb,
  p_discount_amount numeric default 0,
  p_due_date date default current_date,
  p_notes text default null
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_company uuid;
  v_role text;
  v_partner_name text;
  v_sale uuid;
  v_code text;
  v_item jsonb;
  v_payment jsonb;
  v_product uuid;
  v_qty numeric(14,4);
  v_price numeric(14,4);
  v_subtotal numeric(14,2) := 0;
  v_discount numeric(14,2);
  v_total numeric(14,2);
  v_paid numeric(14,2) := 0;
  v_method text;
  v_amount numeric(14,2);
  v_item_id uuid;
  v_lot record;
  v_available numeric(14,4);
  v_remaining numeric(14,4);
  v_take numeric(14,4);
  v_item_cost numeric(14,4);
  v_line_total numeric(14,2);
  v_entry uuid;
begin
  if v_user is null then raise exception 'Sessão autenticada necessária.'; end if;
  select cm.company_id,cm.role into v_company,v_role
  from public.company_members cm
  join public.companies c on c.id=cm.company_id and c.is_active
  where cm.user_id=v_user and cm.is_active
  order by cm.created_at limit 1;
  if v_company is null or v_role not in ('admin','manager','operator') then
    raise exception 'Sem permissão para registrar venda direta ou empresa inativa.';
  end if;
  select p.name into v_partner_name from public.partners p
  where p.company_id=v_company and p.id=p_partner_id and p.is_active;
  if v_partner_name is null then raise exception 'Selecione um parceiro/estabelecimento ativo.'; end if;
  if not exists(select 1 from public.stock_locations sl where sl.company_id=v_company
    and sl.id=p_stock_location_id and sl.is_active and sl.location_type in ('own','production')) then
    raise exception 'Local de estoque próprio inválido.';
  end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then
    raise exception 'Adicione ao menos um produto à venda.';
  end if;
  if p_payments is null or jsonb_typeof(p_payments)<>'array' then raise exception 'Pagamentos inválidos.'; end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_product := (v_item->>'product_id')::uuid;
    v_qty := (v_item->>'quantity')::numeric;
    v_price := (v_item->>'unit_price')::numeric;
    if v_qty<=0 or v_price<=0 then raise exception 'Quantidade e preço devem ser maiores que zero.'; end if;
    if not exists(select 1 from public.products p where p.company_id=v_company and p.id=v_product
      and p.product_type='finished' and p.is_active) then raise exception 'Produto acabado inválido ou inativo.'; end if;
    v_subtotal := v_subtotal + round(v_qty*v_price,2);
  end loop;
  v_discount := coalesce(p_discount_amount,0);
  if v_discount<0 or v_discount>=v_subtotal then raise exception 'Desconto inválido.'; end if;
  v_total := v_subtotal-v_discount;

  for v_payment in select value from jsonb_array_elements(p_payments) loop
    v_method := v_payment->>'payment_method';
    v_amount := (v_payment->>'amount')::numeric;
    if v_method not in ('cash','pix','debit_card','credit_card','bank_transfer','other') or v_amount<=0 then
      raise exception 'Forma ou valor de pagamento inválido.';
    end if;
    v_paid := v_paid+v_amount;
  end loop;
  if v_paid>v_total then raise exception 'Os pagamentos não podem superar o total da venda.'; end if;

  v_code := 'VD-'||to_char(now(),'YYMMDD-HH24MISS')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,4));
  insert into public.direct_sales(company_id,sale_number,partner_id,partner_name,stock_location_id,
    subtotal,discount_amount,total_amount,due_date,notes,created_by)
  values(v_company,v_code,p_partner_id,v_partner_name,p_stock_location_id,v_subtotal,v_discount,
    v_total,coalesce(p_due_date,current_date),nullif(btrim(p_notes),''),v_user)
  returning id into v_sale;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_product := (v_item->>'product_id')::uuid;
    v_qty := (v_item->>'quantity')::numeric;
    v_price := (v_item->>'unit_price')::numeric;
    v_line_total := round(v_qty*v_price,2);
    select coalesce(sum(sb.quantity_on_hand),0) into v_available
    from public.stock_balances sb
    join public.stock_lots sl on sl.company_id=sb.company_id and sl.id=sb.lot_id
    where sb.company_id=v_company and sb.product_id=v_product
      and sb.stock_location_id=p_stock_location_id
      and (sl.expiration_date is null or sl.expiration_date>=current_date);
    if v_available<v_qty then
      raise exception 'Estoque insuficiente para %. Disponível: %, solicitado: %.',
        (select p.name from public.products p where p.company_id=v_company and p.id=v_product),v_available,v_qty;
    end if;
    insert into public.direct_sale_items(company_id,direct_sale_id,product_id,quantity,unit_price,unit_cost,line_total)
    values(v_company,v_sale,v_product,v_qty,v_price,0,v_line_total) returning id into v_item_id;
    v_remaining := v_qty;
    v_item_cost := 0;
    perform l.id from public.stock_lots l
      where l.company_id=v_company and l.stock_location_id=p_stock_location_id and l.product_id=v_product
        and (l.expiration_date is null or l.expiration_date>=current_date)
      order by l.expiration_date nulls last,l.created_at,l.id for update;
    for v_lot in
      select l.id,l.unit_cost,coalesce(sum(m.quantity_delta),0)::numeric(14,4) as on_hand
      from public.stock_lots l left join public.stock_movements m
        on m.company_id=l.company_id and m.lot_id=l.id
      where l.company_id=v_company and l.product_id=v_product and l.stock_location_id=p_stock_location_id
        and (l.expiration_date is null or l.expiration_date>=current_date)
      group by l.id,l.unit_cost,l.expiration_date,l.created_at
      having coalesce(sum(m.quantity_delta),0)>0
      order by l.expiration_date nulls last,l.created_at,l.id
    loop
      exit when v_remaining<=0;
      v_take := least(v_remaining,v_lot.on_hand);
      if v_take>0 then
        insert into public.direct_sale_stock_allocations(company_id,direct_sale_item_id,lot_id,stock_location_id,quantity,unit_cost)
        values(v_company,v_item_id,v_lot.id,p_stock_location_id,v_take,v_lot.unit_cost);
        insert into public.stock_movements(company_id,product_id,stock_location_id,lot_id,movement_type,quantity_delta,unit_cost,notes,created_by)
        values(v_company,v_product,p_stock_location_id,v_lot.id,'sale',-v_take,v_lot.unit_cost,'Venda direta '||v_code,v_user);
        v_item_cost := v_item_cost+round(v_take*v_lot.unit_cost,4);
        v_remaining := v_remaining-v_take;
      end if;
    end loop;
    if v_remaining>0 then raise exception 'Não foi possível baixar todo o estoque do produto.'; end if;
    update public.direct_sale_items set unit_cost=round(v_item_cost/v_qty,4)
      where company_id=v_company and id=v_item_id;
  end loop;

  insert into public.financial_entries(company_id,direction,description,category,amount,due_date,
    origin_type,origin_id,notes,created_by)
  values(v_company,'income','Venda direta '||v_code||' — '||v_partner_name,'Venda direta',
    v_total,coalesce(p_due_date,current_date),'direct_sale',v_sale,nullif(btrim(p_notes),''),v_user)
  returning id into v_entry;

  for v_payment in select value from jsonb_array_elements(p_payments) loop
    v_method := v_payment->>'payment_method';
    v_amount := (v_payment->>'amount')::numeric;
    insert into public.financial_payments(company_id,financial_entry_id,amount,payment_method,paid_at,notes,created_by)
    values(v_company,v_entry,v_amount,v_method,current_date,'Recebimento inicial da venda direta '||v_code,v_user);
  end loop;

  return jsonb_build_object('direct_sale_id',v_sale,'sale_number',v_code,'financial_entry_id',v_entry,
    'subtotal',v_subtotal,'discount_amount',v_discount,'total_amount',v_total,'paid_amount',v_paid,
    'balance_amount',v_total-v_paid);
end;
$$;

create or replace function public.create_direct_sale(
  p_partner_id uuid,p_stock_location_id uuid,p_items jsonb,p_payments jsonb default '[]'::jsonb,
  p_discount_amount numeric default 0,p_due_date date default current_date,p_notes text default null
) returns jsonb language sql set search_path = ''
as $$ select private.create_direct_sale($1,$2,$3,$4,$5,$6,$7); $$;

create or replace function private.cancel_direct_sale(p_direct_sale_id uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid:=auth.uid(); v_company uuid; v_role text; v_status text; v_entry uuid;
  v_alloc record; v_restored integer:=0;
begin
  if v_user is null then raise exception 'Sessão autenticada necessária.'; end if;
  if nullif(btrim(p_reason),'') is null then raise exception 'Informe o motivo do cancelamento.'; end if;
  select s.company_id,s.status into v_company,v_status from public.direct_sales s
    where s.id=p_direct_sale_id for update;
  if v_company is null then raise exception 'Venda direta não encontrada.'; end if;
  select cm.role into v_role from public.company_members cm
    where cm.company_id=v_company and cm.user_id=v_user and cm.is_active;
  if coalesce(v_role,'') not in ('admin','manager') then raise exception 'Somente administrador ou gerente pode cancelar venda direta.'; end if;
  if v_status<>'completed' then raise exception 'Somente vendas concluídas podem ser canceladas.'; end if;
  select e.id into v_entry from public.financial_entries e
    where e.company_id=v_company and e.origin_type='direct_sale' and e.origin_id=p_direct_sale_id for update;
  if v_entry is null then
    raise exception 'Lançamento financeiro da venda não encontrado. Cancelamento bloqueado para preservar a conciliação.';
  end if;
  if exists(select 1 from public.financial_payments p where p.company_id=v_company and p.financial_entry_id=v_entry) then
    raise exception 'Esta venda já possui recebimentos. Faça a conciliação financeira antes de cancelar.';
  end if;
  for v_alloc in
    select a.*,i.product_id from public.direct_sale_stock_allocations a
    join public.direct_sale_items i on i.company_id=a.company_id and i.id=a.direct_sale_item_id
    where a.company_id=v_company and i.direct_sale_id=p_direct_sale_id
  loop
    insert into public.stock_movements(company_id,product_id,stock_location_id,lot_id,movement_type,quantity_delta,unit_cost,notes,created_by)
    values(v_company,v_alloc.product_id,v_alloc.stock_location_id,v_alloc.lot_id,'return',v_alloc.quantity,v_alloc.unit_cost,
      'Estorno da venda direta '||p_direct_sale_id,v_user);
    v_restored:=v_restored+1;
  end loop;
  update public.financial_entries set is_cancelled=true
    where company_id=v_company and id=v_entry and origin_type='direct_sale';
  update public.direct_sales set status='cancelled',cancelled_at=now(),cancelled_by=v_user,cancellation_reason=btrim(p_reason)
    where company_id=v_company and id=p_direct_sale_id;
  return jsonb_build_object('direct_sale_id',p_direct_sale_id,'status','cancelled','stock_lots_restored',v_restored);
end;
$$;

create or replace function public.cancel_direct_sale(p_direct_sale_id uuid,p_reason text)
returns jsonb language sql set search_path = ''
as $$ select private.cancel_direct_sale($1,$2); $$;

revoke all on function private.create_direct_sale(uuid,uuid,jsonb,jsonb,numeric,date,text) from public, anon, authenticated;
revoke all on function private.cancel_direct_sale(uuid,text) from public, anon, authenticated;
revoke all on function public.create_direct_sale(uuid,uuid,jsonb,jsonb,numeric,date,text) from public, anon;
revoke all on function public.cancel_direct_sale(uuid,text) from public, anon;
grant execute on function private.create_direct_sale(uuid,uuid,jsonb,jsonb,numeric,date,text) to authenticated;
grant execute on function private.cancel_direct_sale(uuid,text) to authenticated;
grant execute on function public.create_direct_sale(uuid,uuid,jsonb,jsonb,numeric,date,text) to authenticated;
grant execute on function public.cancel_direct_sale(uuid,text) to authenticated;

grant select on public.direct_sales,public.direct_sale_items,public.direct_sale_stock_allocations to authenticated;

commit;
