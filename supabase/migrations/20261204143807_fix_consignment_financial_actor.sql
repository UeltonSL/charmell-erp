-- Keep the initial consignment receipt linked to the authenticated operator even if legacy settlement rows have no created_by.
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
