-- Mantém o status e o valor recebido do acerto de consignação
-- sincronizados com os pagamentos lançados no módulo Financeiro.
create or replace function private.create_financial_entry_for_consignment()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_partner text;
  v_entry uuid;
  v_paid_total numeric(14,2);
begin
  if new.net_amount <= 0 then
    return new;
  end if;

  select p.name into v_partner
  from public.partners p
  where p.company_id = new.company_id and p.id = new.partner_id;

  select e.id into v_entry
  from public.financial_entries e
  where e.company_id = new.company_id
    and e.origin_type = 'consignment'
    and e.origin_id = new.id
  for update;

  if v_entry is null then
    insert into public.financial_entries (
      company_id, direction, description, category, amount, due_date,
      origin_type, origin_id, created_by
    )
    values (
      new.company_id, 'income',
      'Acerto de consignação • ' || coalesce(v_partner, 'Parceiro'),
      'Consignação', new.net_amount,
      coalesce(new.period_end, new.paid_at, current_date),
      'consignment', new.id, coalesce(new.created_by, auth.uid())
    )
    returning id into v_entry;
  else
    select coalesce(sum(p.amount), 0) into v_paid_total
    from public.financial_payments p
    where p.company_id = new.company_id and p.financial_entry_id = v_entry;

    update public.financial_entries
    set amount = greatest(new.net_amount, v_paid_total),
        due_date = coalesce(new.period_end, new.paid_at, current_date),
        description = 'Acerto de consignação • ' || coalesce(v_partner, 'Parceiro')
    where id = v_entry and company_id = new.company_id;
  end if;

  if new.paid_amount > 0
     and not exists (
       select 1 from public.financial_payments p
       where p.company_id = new.company_id and p.financial_entry_id = v_entry
     ) then
    insert into public.financial_payments (
      company_id, financial_entry_id, amount, payment_method, paid_at, notes, created_by
    )
    values (
      new.company_id, v_entry, new.paid_amount, 'other',
      coalesce(new.paid_at, current_date),
      'Recebimento informado no acerto de consignação',
      coalesce(new.created_by, auth.uid())
    );
  end if;

  return new;
end;
$function$;

create or replace function private.sync_consignment_settlement_payment()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_company uuid;
  v_entry uuid;
  v_origin_type text;
  v_origin_id uuid;
  v_paid numeric(14,2);
  v_last_paid_at date;
  v_net numeric(14,2);
begin
  if tg_op = 'DELETE' then
    v_company := old.company_id;
    v_entry := old.financial_entry_id;
  else
    v_company := new.company_id;
    v_entry := new.financial_entry_id;
  end if;

  select e.origin_type, e.origin_id, e.amount
  into v_origin_type, v_origin_id, v_net
  from public.financial_entries e
  where e.company_id = v_company and e.id = v_entry;

  if v_origin_type is distinct from 'consignment' or v_origin_id is null then
    return null;
  end if;

  select coalesce(sum(p.amount), 0), max(p.paid_at)
  into v_paid, v_last_paid_at
  from public.financial_payments p
  where p.company_id = v_company and p.financial_entry_id = v_entry;

  update public.consignment_settlements s
  set paid_amount = v_paid,
      status = case
        when v_paid >= s.net_amount then 'paid'
        when v_paid > 0 then 'partial'
        else 'open'
      end,
      paid_at = case when v_paid > 0 then v_last_paid_at else null end
  where s.company_id = v_company and s.id = v_origin_id
    and (
      s.paid_amount is distinct from v_paid
      or s.status is distinct from case
        when v_paid >= s.net_amount then 'paid'
        when v_paid > 0 then 'partial'
        else 'open'
      end
      or s.paid_at is distinct from case when v_paid > 0 then v_last_paid_at else null end
    );

  return null;
end;
$function$;

revoke all on function private.sync_consignment_settlement_payment() from public, anon, authenticated;

drop trigger if exists financial_payment_sync_consignment
  on public.financial_payments;

create trigger financial_payment_sync_consignment
after insert or update or delete
on public.financial_payments
for each row
execute function private.sync_consignment_settlement_payment();
