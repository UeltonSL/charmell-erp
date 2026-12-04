-- Avoid creating invalid zero-value entries for legitimate free/zero-total source records.
create index if not exists financial_entries_created_by_idx on public.financial_entries(created_by);
create index if not exists financial_payments_created_by_idx on public.financial_payments(created_by);

create or replace function private.create_financial_entry_for_sale()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.total_amount<=0 then return new; end if;
 insert into public.financial_entries(company_id,direction,description,category,amount,due_date,origin_type,origin_id)
 values(new.company_id,'income','Venda '||new.sale_number,'Vendas',new.total_amount,new.created_at::date,'sale',new.id);
 return new;
end; $$;

create or replace function private.create_financial_entry_for_purchase()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_supplier text;
begin
 if old.status<>'received' and new.status='received' and new.total_amount>0 then
  select s.name into v_supplier from public.suppliers s where s.company_id=new.company_id and s.id=new.supplier_id;
  insert into public.financial_entries(company_id,direction,description,category,amount,due_date,origin_type,origin_id)
  values(new.company_id,'expense','Compra • '||coalesce(nullif(new.document_number,''),v_supplier,'Fornecedor'),'Compras',new.total_amount,new.purchased_at,'purchase',new.id);
 end if;
 return new;
end; $$;

create or replace function private.create_financial_entry_for_consignment()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_partner text; v_entry uuid;
begin
 if new.net_amount<=0 then return new; end if;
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
