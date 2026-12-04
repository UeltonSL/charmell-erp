-- Stock management controls: immutable manual adjustments and physical inventory counts.
create table public.stock_inventory_counts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  stock_location_id uuid not null,
  count_code text not null,
  notes text,
  counted_by uuid not null default auth.uid() references auth.users(id),
  counted_at timestamptz not null default now(),
  constraint stock_inventory_counts_company_id_id_key unique(company_id,id),
  constraint stock_inventory_counts_company_location_fk
    foreign key(company_id,stock_location_id) references public.stock_locations(company_id,id)
);
create index stock_inventory_counts_company_date_idx on public.stock_inventory_counts(company_id,counted_at desc);
create table public.stock_inventory_count_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  inventory_count_id uuid not null,
  product_id uuid not null,
  lot_id uuid not null,
  system_quantity numeric(14,4) not null check(system_quantity>=0),
  counted_quantity numeric(14,4) not null check(counted_quantity>=0),
  difference numeric(14,4) not null,
  unit_cost numeric(14,6) not null default 0 check(unit_cost>=0),
  created_at timestamptz not null default now(),
  constraint stock_inventory_count_items_count_fk foreign key(company_id,inventory_count_id) references public.stock_inventory_counts(company_id,id) on delete cascade,
  constraint stock_inventory_count_items_product_fk foreign key(company_id,product_id) references public.products(company_id,id),
  constraint stock_inventory_count_items_lot_fk foreign key(company_id,lot_id) references public.stock_lots(company_id,id) on delete cascade,
  constraint stock_inventory_count_items_unique_lot unique(company_id,inventory_count_id,lot_id)
);
create index stock_inventory_count_items_count_idx on public.stock_inventory_count_items(company_id,inventory_count_id);
alter table public.stock_inventory_counts enable row level security;
alter table public.stock_inventory_count_items enable row level security;
create policy stock_inventory_counts_member_select on public.stock_inventory_counts for select to authenticated using(private.is_company_member(company_id));
create policy stock_inventory_count_items_member_select on public.stock_inventory_count_items for select to authenticated using(private.is_company_member(company_id));
grant select on public.stock_inventory_counts,public.stock_inventory_count_items to authenticated;

create or replace function private.apply_stock_adjustment(
 p_company_id uuid,p_product_id uuid,p_stock_location_id uuid,p_direction text,p_quantity numeric,p_reason text,
 p_lot_id uuid default null,p_lot_code text default null,p_manufacture_date date default null,
 p_expiration_date date default null,p_unit_cost numeric default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_user uuid:=auth.uid(); v_role text; v_product public.products%rowtype; v_location public.stock_locations%rowtype;
 v_lot public.stock_lots%rowtype; v_lot_id uuid; v_available numeric(14,4); v_cost numeric(14,6); v_type text;
begin
 if v_user is null then raise exception 'Sessão autenticada necessária.'; end if;
 select cm.role into v_role from public.company_members cm where cm.company_id=p_company_id and cm.user_id=v_user and cm.is_active=true;
 if v_role is null or v_role not in ('admin','manager') then raise exception 'Somente administrador ou gerente pode ajustar o estoque.'; end if;
 if p_quantity is null or p_quantity<=0 then raise exception 'Informe uma quantidade maior que zero.'; end if;
 if p_direction not in ('in','out') then raise exception 'Tipo de ajuste inválido.'; end if;
 if p_reason is null or length(btrim(p_reason))<5 then raise exception 'Informe uma justificativa com pelo menos 5 caracteres.'; end if;
 select p.* into v_product from public.products p where p.company_id=p_company_id and p.id=p_product_id and p.is_active=true;
 if not found then raise exception 'Produto ativo não encontrado.'; end if;
 select sl.* into v_location from public.stock_locations sl where sl.company_id=p_company_id and sl.id=p_stock_location_id and sl.is_active=true;
 if not found or v_location.location_type='partner' then raise exception 'Local de estoque inválido para ajuste manual.'; end if;
 if p_direction='in' then
  if p_lot_id is not null then
   select l.* into v_lot from public.stock_lots l where l.company_id=p_company_id and l.id=p_lot_id and l.product_id=p_product_id and l.stock_location_id=p_stock_location_id for update;
   if not found then raise exception 'Lote não encontrado neste produto e local.'; end if;
   v_lot_id:=v_lot.id; v_cost:=coalesce(p_unit_cost,v_lot.unit_cost);
  else
   if p_lot_code is null or length(btrim(p_lot_code))=0 then raise exception 'Informe o código do novo lote.'; end if;
   if v_product.manages_expiration and p_expiration_date is null then raise exception 'Informe a validade do produto.'; end if;
   if p_manufacture_date is not null and p_expiration_date is not null and p_expiration_date<p_manufacture_date then raise exception 'A validade não pode ser anterior à fabricação.'; end if;
   v_cost:=greatest(coalesce(p_unit_cost,v_product.average_cost,0),0);
   insert into public.stock_lots(company_id,product_id,stock_location_id,lot_code,manufacture_date,expiration_date,initial_quantity,unit_cost,created_by)
   values(p_company_id,p_product_id,p_stock_location_id,btrim(p_lot_code),p_manufacture_date,p_expiration_date,p_quantity,v_cost,v_user) returning id into v_lot_id;
  end if;
  v_type:='adjustment_in';
  insert into public.stock_movements(company_id,product_id,stock_location_id,lot_id,movement_type,quantity_delta,unit_cost,notes,created_by)
  values(p_company_id,p_product_id,p_stock_location_id,v_lot_id,v_type,p_quantity,v_cost,'Ajuste de entrada: '||btrim(p_reason),v_user);
 else
  if p_lot_id is null then raise exception 'Selecione o lote para retirar a quantidade.'; end if;
  select l.* into v_lot from public.stock_lots l where l.company_id=p_company_id and l.id=p_lot_id and l.product_id=p_product_id and l.stock_location_id=p_stock_location_id for update;
  if not found then raise exception 'Lote não encontrado neste produto e local.'; end if;
  select coalesce(sum(m.quantity_delta),0) into v_available from public.stock_movements m where m.company_id=p_company_id and m.lot_id=p_lot_id;
  if v_available<p_quantity then raise exception 'Quantidade maior que o saldo do lote. Disponível: %.',v_available; end if;
  v_lot_id:=v_lot.id; v_cost:=v_lot.unit_cost; v_type:='adjustment_out';
  insert into public.stock_movements(company_id,product_id,stock_location_id,lot_id,movement_type,quantity_delta,unit_cost,notes,created_by)
  values(p_company_id,p_product_id,p_stock_location_id,v_lot_id,v_type,-p_quantity,v_cost,'Ajuste de saída: '||btrim(p_reason),v_user);
 end if;
 return jsonb_build_object('lot_id',v_lot_id,'movement_type',v_type,'quantity',p_quantity);
end; $$;

create or replace function public.apply_stock_adjustment(
 p_company_id uuid,p_product_id uuid,p_stock_location_id uuid,p_direction text,p_quantity numeric,p_reason text,
 p_lot_id uuid default null,p_lot_code text default null,p_manufacture_date date default null,
 p_expiration_date date default null,p_unit_cost numeric default null
) returns jsonb language sql set search_path='' as $$
 select private.apply_stock_adjustment($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11);
$$;
revoke all on function private.apply_stock_adjustment(uuid,uuid,uuid,text,numeric,text,uuid,text,date,date,numeric) from public,anon,authenticated;
revoke all on function public.apply_stock_adjustment(uuid,uuid,uuid,text,numeric,text,uuid,text,date,date,numeric) from public,anon;
grant execute on function public.apply_stock_adjustment(uuid,uuid,uuid,text,numeric,text,uuid,text,date,date,numeric) to authenticated;

create or replace function private.apply_stock_inventory_count(p_company_id uuid,p_stock_location_id uuid,p_counts jsonb,p_notes text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_user uuid:=auth.uid(); v_role text; v_location public.stock_locations%rowtype; v_row jsonb; v_lot public.stock_lots%rowtype;
 v_count_id uuid; v_code text; v_system numeric(14,4); v_counted numeric(14,4); v_difference numeric(14,4);
 v_items integer:=0; v_adjustments integer:=0;
begin
 if v_user is null then raise exception 'Sessão autenticada necessária.'; end if;
 select cm.role into v_role from public.company_members cm where cm.company_id=p_company_id and cm.user_id=v_user and cm.is_active=true;
 if v_role is null or v_role not in ('admin','manager') then raise exception 'Somente administrador ou gerente pode concluir inventário.'; end if;
 select sl.* into v_location from public.stock_locations sl where sl.company_id=p_company_id and sl.id=p_stock_location_id and sl.is_active=true and sl.location_type<>'partner';
 if not found then raise exception 'Local de estoque inválido.'; end if;
 if jsonb_typeof(p_counts)<>'array' or jsonb_array_length(p_counts)=0 then raise exception 'O inventário precisa conter ao menos um lote contado.'; end if;
 if exists(select 1 from jsonb_array_elements(p_counts) x where coalesce(x->>'lot_id','')='' or coalesce(x->>'counted_quantity','')='') then raise exception 'Há itens de inventário sem lote ou quantidade contada.'; end if;
 if exists(select 1 from jsonb_array_elements(p_counts) x group by x->>'lot_id' having count(*)>1) then raise exception 'O mesmo lote foi informado mais de uma vez.'; end if;
 perform l.id from public.stock_lots l where l.company_id=p_company_id and l.stock_location_id=p_stock_location_id order by l.id for update;
 v_code:='INV-'||to_char(clock_timestamp(),'YYYYMMDD-HH24MISS');
 insert into public.stock_inventory_counts(company_id,stock_location_id,count_code,notes,counted_by) values(p_company_id,p_stock_location_id,v_code,nullif(btrim(p_notes),''),v_user) returning id into v_count_id;
 for v_row in select value from jsonb_array_elements(p_counts) loop
  if (v_row->>'counted_quantity') !~ '^\\d+(\\.\\d{1,4})?$' then raise exception 'Quantidade contada inválida.'; end if;
  v_counted:=(v_row->>'counted_quantity')::numeric;
  if v_counted<0 then raise exception 'A quantidade contada não pode ser negativa.'; end if;
  select l.* into v_lot from public.stock_lots l where l.company_id=p_company_id and l.id=(v_row->>'lot_id')::uuid and l.stock_location_id=p_stock_location_id for update;
  if not found then raise exception 'Um dos lotes não pertence ao local selecionado.'; end if;
  select coalesce(sum(m.quantity_delta),0) into v_system from public.stock_movements m where m.company_id=p_company_id and m.lot_id=v_lot.id;
  if v_system<0 then raise exception 'Saldo negativo encontrado no lote %.',v_lot.lot_code; end if;
  v_difference:=v_counted-v_system;
  insert into public.stock_inventory_count_items(company_id,inventory_count_id,product_id,lot_id,system_quantity,counted_quantity,difference,unit_cost)
  values(p_company_id,v_count_id,v_lot.product_id,v_lot.id,v_system,v_counted,v_difference,v_lot.unit_cost);
  v_items:=v_items+1;
  if v_difference<>0 then
   insert into public.stock_movements(company_id,product_id,stock_location_id,lot_id,movement_type,quantity_delta,unit_cost,notes,created_by)
   values(p_company_id,v_lot.product_id,p_stock_location_id,v_lot.id,case when v_difference>0 then 'adjustment_in' else 'adjustment_out' end,
    v_difference,v_lot.unit_cost,'Inventário '||v_code||case when nullif(btrim(p_notes),'') is null then '' else ' • '||btrim(p_notes) end,v_user);
   v_adjustments:=v_adjustments+1;
  end if;
 end loop;
 return jsonb_build_object('inventory_count_id',v_count_id,'count_code',v_code,'items_counted',v_items,'adjustments_made',v_adjustments);
end; $$;

create or replace function public.apply_stock_inventory_count(p_company_id uuid,p_stock_location_id uuid,p_counts jsonb,p_notes text default null)
returns jsonb language sql set search_path='' as $$ select private.apply_stock_inventory_count($1,$2,$3,$4); $$;
revoke all on function private.apply_stock_inventory_count(uuid,uuid,jsonb,text) from public,anon,authenticated;
revoke all on function public.apply_stock_inventory_count(uuid,uuid,jsonb,text) from public,anon;
grant execute on function public.apply_stock_inventory_count(uuid,uuid,jsonb,text) to authenticated;

create or replace function private.clear_stock_inventory_counts_on_company_reset()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from public.stock_inventory_counts where company_id=new.company_id;
 return new;
end; $$;
create trigger clear_stock_inventory_counts_after_reset after insert on public.company_reset_history
for each row execute function private.clear_stock_inventory_counts_on_company_reset();
comment on table public.stock_inventory_counts is 'Registro imutável de inventários físicos por local de estoque.';
comment on table public.stock_inventory_count_items is 'Contagens por lote e diferenças aplicadas ao saldo por movimentações imutáveis.';
