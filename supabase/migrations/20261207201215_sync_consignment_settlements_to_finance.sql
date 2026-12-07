-- Sincroniza o acerto de consignação com o financeiro depois que
-- os valores líquidos e pagos forem calculados pela rotina de acerto.
create or replace function private.create_financial_entry_for_consignment()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_partner text;
  v_entry uuid;
  v_payment uuid;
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

  if new.paid_amount > 0 then
    select p.id into v_payment
    from public.financial_payments p
    where p.company_id = new.company_id
      and p.financial_entry_id = v_entry
      and p.notes = 'Recebimento informado no acerto de consignação'
    order by p.created_at
    limit 1
    for update;

    if v_payment is null then
      insert into public.financial_payments (
        company_id, financial_entry_id, amount, payment_method, paid_at, notes, created_by
      )
      values (
        new.company_id, v_entry, new.paid_amount, 'other',
        coalesce(new.paid_at, current_date),
        'Recebimento informado no acerto de consignação',
        coalesce(new.created_by, auth.uid())
      );
    else
      update public.financial_payments
      set amount = new.paid_amount, paid_at = coalesce(new.paid_at, current_date)
      where id = v_payment and company_id = new.company_id;
    end if;
  end if;

  return new;
end;
$function$;

drop trigger if exists consignment_settlement_financial_entry
  on public.consignment_settlements;

create trigger consignment_settlement_financial_entry
after insert or update of net_amount, paid_amount
on public.consignment_settlements
for each row
execute function private.create_financial_entry_for_consignment();
