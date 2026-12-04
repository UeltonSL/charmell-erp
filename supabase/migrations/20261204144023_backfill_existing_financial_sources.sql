-- Backfill transactions already present before the Finance module was introduced.
create or replace function private.guard_financial_payment()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_amount numeric(14,2); v_cancelled boolean; v_paid numeric(14,2);
begin
 if auth.uid() is null and session_user not in ('postgres','supabase_admin') then raise exception 'Sessão autenticada necessária.'; end if;
 select e.amount,e.is_cancelled into v_amount,v_cancelled from public.financial_entries e
 where e.company_id=new.company_id and e.id=new.financial_entry_id for update;
 if not found then raise exception 'Lançamento financeiro não encontrado.'; end if;
 if v_cancelled then raise exception 'Não é possível pagar ou receber um lançamento cancelado.'; end if;
 if auth.uid() is not null and not private.is_company_member(new.company_id) then raise exception 'Sem acesso a esta empresa.'; end if;
 select coalesce(sum(p.amount),0) into v_paid from public.financial_payments p where p.company_id=new.company_id and p.financial_entry_id=new.financial_entry_id;
 if v_paid+new.amount>v_amount then raise exception 'O pagamento supera o saldo pendente.'; end if;
 return new;
end; $$;

insert into public.financial_entries(company_id,direction,description,category,amount,due_date,origin_type,origin_id,created_by)
select s.company_id,'income','Venda '||s.sale_number,'Vendas',s.total_amount,s.created_at::date,'sale',s.id,s.created_by
from public.sales s where s.status='completed' and s.total_amount>0
on conflict (company_id,origin_type,origin_id) where origin_type<>'manual' do nothing;

insert into public.financial_payments(company_id,financial_entry_id,amount,payment_method,paid_at,notes,created_by)
select sp.company_id,e.id,sp.amount,sp.payment_method,sp.paid_at::date,sp.notes,sp.created_by
from public.sale_payments sp join public.financial_entries e on e.company_id=sp.company_id and e.origin_type='sale' and e.origin_id=sp.sale_id
where sp.direction='in';

insert into public.financial_entries(company_id,direction,description,category,amount,due_date,origin_type,origin_id,created_by)
select po.company_id,'expense','Compra • '||coalesce(nullif(po.document_number,''),s.name,'Fornecedor'),'Compras',po.total_amount,po.purchased_at,'purchase',po.id,
coalesce(po.created_by,(select cm.user_id from public.company_members cm where cm.company_id=po.company_id and cm.role='admin' and cm.is_active limit 1))
from public.purchase_orders po left join public.suppliers s on s.company_id=po.company_id and s.id=po.supplier_id
where po.status='received' and po.total_amount>0
on conflict (company_id,origin_type,origin_id) where origin_type<>'manual' do nothing;

insert into public.financial_entries(company_id,direction,description,category,amount,due_date,origin_type,origin_id,created_by)
select cs.company_id,'income','Acerto de consignação • '||coalesce(p.name,'Parceiro'),'Consignação',cs.net_amount,coalesce(cs.period_end,cs.paid_at,current_date),'consignment',cs.id,
coalesce(cs.created_by,(select cm.user_id from public.company_members cm where cm.company_id=cs.company_id and cm.role='admin' and cm.is_active limit 1))
from public.consignment_settlements cs left join public.partners p on p.company_id=cs.company_id and p.id=cs.partner_id
where cs.net_amount>0
on conflict (company_id,origin_type,origin_id) where origin_type<>'manual' do nothing;

insert into public.financial_payments(company_id,financial_entry_id,amount,payment_method,paid_at,notes,created_by)
select cs.company_id,e.id,cs.paid_amount,'other',coalesce(cs.paid_at,current_date),'Recebimento informado no acerto de consignação',
coalesce(cs.created_by,(select cm.user_id from public.company_members cm where cm.company_id=cs.company_id and cm.role='admin' and cm.is_active limit 1))
from public.consignment_settlements cs join public.financial_entries e on e.company_id=cs.company_id and e.origin_type='consignment' and e.origin_id=cs.id
where cs.paid_amount>0;
