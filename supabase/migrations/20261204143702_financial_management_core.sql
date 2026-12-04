-- Financial management core: manual entries and automatic integration with sales, purchases and consignment.
create table public.financial_entries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  direction text not null check (direction in ('income','expense')),
  description text not null check (length(btrim(description)) > 0),
  category text not null check (length(btrim(category)) > 0),
  amount numeric(14,2) not null check (amount > 0),
  due_date date not null default current_date,
  origin_type text not null default 'manual' check (origin_type in ('manual','sale','purchase','consignment')),
  origin_id uuid,
  notes text,
  is_cancelled boolean not null default false,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  constraint financial_entries_company_id_id_key unique(company_id,id),
  constraint financial_entries_origin_consistency check (
    (origin_type='manual' and origin_id is null) or (origin_type<>'manual' and origin_id is not null)
  )
);
create unique index financial_entries_source_unique on public.financial_entries(company_id,origin_type,origin_id) where origin_type<>'manual';
create index financial_entries_company_due_idx on public.financial_entries(company_id,due_date desc);
create index financial_entries_company_direction_idx on public.financial_entries(company_id,direction,due_date desc);

create table public.financial_payments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  financial_entry_id uuid not null,
  amount numeric(14,2) not null check (amount>0),
  payment_method text not null check (payment_method in ('cash','pix','debit_card','credit_card','bank_transfer','other')),
  paid_at date not null default current_date,
  notes text,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  constraint financial_payments_entry_fk foreign key(company_id,financial_entry_id) references public.financial_entries(company_id,id) on delete cascade
);
create index financial_payments_entry_idx on public.financial_payments(company_id,financial_entry_id,paid_at);

alter table public.financial_entries enable row level security;
alter table public.financial_payments enable row level security;
create policy financial_entries_member_select on public.financial_entries for select to authenticated using(private.is_company_member(company_id));
create policy financial_entries_manual_insert on public.financial_entries for insert to authenticated with check(private.is_company_member(company_id) and origin_type='manual' and origin_id is null and created_by=(select auth.uid()) and is_cancelled=false);
create policy financial_payments_member_select on public.financial_payments for select to authenticated using(private.is_company_member(company_id));
create policy financial_payments_member_insert on public.financial_payments for insert to authenticated with check(private.is_company_member(company_id) and created_by=(select auth.uid()) and exists(select 1 from public.financial_entries e where e.company_id=financial_payments.company_id and e.id=financial_payments.financial_entry_id and not e.is_cancelled));
grant select,insert on public.financial_entries to authenticated;
grant select,insert on public.financial_payments to authenticated;

create or replace function private.guard_financial_payment()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_amount numeric(14,2); v_cancelled boolean; v_paid numeric(14,2);
begin
 if auth.uid() is null then raise exception 'Sessão autenticada necessária.'; end if;
 select e.amount,e.is_cancelled into v_amount,v_cancelled from public.financial_entries e where e.company_id=new.company_id and e.id=new.financial_entry_id for update;
 if not found then raise exception 'Lançamento financeiro não encontrado.'; end if;
 if v_cancelled then raise exception 'Não é possível pagar ou receber um lançamento cancelado.'; end if;
 if not private.is_company_member(new.company_id) then raise exception 'Sem acesso a esta empresa.'; end if;
 select coalesce(sum(p.amount),0) into v_paid from public.financial_payments p where p.company_id=new.company_id and p.financial_entry_id=new.financial_entry_id;
 if v_paid+new.amount>v_amount then raise exception 'O pagamento supera o saldo pendente.'; end if;
 return new;
end; $$;
create trigger financial_payment_guard before insert on public.financial_payments for each row execute function private.guard_financial_payment();

create or replace function private.create_financial_entry_for_sale()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.financial_entries(company_id,direction,description,category,amount,due_date,origin_type,origin_id)
 values(new.company_id,'income','Venda '||new.sale_number,'Vendas',new.total_amount,new.created_at::date,'sale',new.id);
 return new;
end; $$;
create trigger sales_financial_entry after insert on public.sales for each row when(new.status='completed') execute function private.create_financial_entry_for_sale();

create or replace function private.create_financial_payment_for_sale()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_entry uuid;
begin
 if new.direction<>'in' then return new; end if;
 select e.id into v_entry from public.financial_entries e where e.company_id=new.company_id and e.origin_type='sale' and e.origin_id=new.sale_id;
 if v_entry is not null then
  insert into public.financial_payments(company_id,financial_entry_id,amount,payment_method,paid_at,notes,created_by)
  values(new.company_id,v_entry,new.amount,new.payment_method,new.paid_at::date,new.notes,new.created_by);
 end if;
 return new;
end; $$;
create trigger sale_payments_financial_sync after insert on public.sale_payments for each row execute function private.create_financial_payment_for_sale();

create or replace function private.cancel_financial_entry_for_sale()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.status<>'cancelled' and new.status='cancelled' then
  update public.financial_entries set is_cancelled=true where company_id=new.company_id and origin_type='sale' and origin_id=new.id;
 end if;
 return new;
end; $$;
create trigger sales_financial_cancel after update of status on public.sales for each row execute function private.cancel_financial_entry_for_sale();

create or replace function private.create_financial_entry_for_purchase()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_supplier text;
begin
 if old.status<>'received' and new.status='received' then
  select s.name into v_supplier from public.suppliers s where s.company_id=new.company_id and s.id=new.supplier_id;
  insert into public.financial_entries(company_id,direction,description,category,amount,due_date,origin_type,origin_id)
  values(new.company_id,'expense','Compra • '||coalesce(nullif(new.document_number,''),v_supplier,'Fornecedor'),'Compras',new.total_amount,new.purchased_at,'purchase',new.id);
 end if;
 return new;
end; $$;
create trigger purchase_received_financial_entry after update of status on public.purchase_orders for each row execute function private.create_financial_entry_for_purchase();

create or replace function private.create_financial_entry_for_consignment()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_partner text; v_entry uuid;
begin
 select p.name into v_partner from public.partners p where p.company_id=new.company_id and p.id=new.partner_id;
 insert into public.financial_entries(company_id,direction,description,category,amount,due_date,origin_type,origin_id)
 values(new.company_id,'income','Acerto de consignação • '||coalesce(v_partner,'Parceiro'),'Consignação',new.net_amount,coalesce(new.period_end,new.paid_at,current_date),'consignment',new.id)
 returning id into v_entry;
 if new.paid_amount>0 then
  insert into public.financial_payments(company_id,financial_entry_id,amount,payment_method,paid_at,notes,created_by)
  values(new.company_id,v_entry,new.paid_amount,'other',coalesce(new.paid_at,current_date),'Recebimento informado no acerto de consignação',coalesce(new.created_by,auth.uid()));
 end if;
 return new;
end; $$;
create trigger consignment_settlement_financial_entry after insert on public.consignment_settlements for each row execute function private.create_financial_entry_for_consignment();

create or replace function private.cleanup_financial_entry_for_source()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from public.financial_entries where company_id=old.company_id and origin_type=tg_argv[0] and origin_id=old.id;
 return old;
end; $$;
create trigger cleanup_financial_sale after delete on public.sales for each row execute function private.cleanup_financial_entry_for_source('sale');
create trigger cleanup_financial_purchase after delete on public.purchase_orders for each row execute function private.cleanup_financial_entry_for_source('purchase');
create trigger cleanup_financial_consignment after delete on public.consignment_settlements for each row execute function private.cleanup_financial_entry_for_source('consignment');

comment on table public.financial_entries is 'Lançamentos financeiros manuais e originados automaticamente pelos módulos operacionais.';
comment on table public.financial_payments is 'Histórico imutável de pagamentos e recebimentos vinculados aos lançamentos financeiros.';
