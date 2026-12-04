-- Include manual cash register entries in the financial ledger without duplicating sale payments.
alter table public.financial_entries drop constraint financial_entries_origin_type_check;
alter table public.financial_entries add constraint financial_entries_origin_type_check
check (origin_type in ('manual','sale','purchase','consignment','cash_movement'));

create or replace function private.create_financial_entry_for_cash_movement()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_entry uuid; v_direction text;
begin
 if new.movement_type not in ('manual_in','manual_out') then return new; end if;
 v_direction:=case when new.direction='in' then 'income' else 'expense' end;
 insert into public.financial_entries(company_id,direction,description,category,amount,due_date,origin_type,origin_id,created_by)
 values(new.company_id,v_direction,
  case when new.direction='in' then 'Entrada manual de caixa' else 'Saída manual de caixa' end,
  'Movimentações de caixa',new.amount,new.created_at::date,'cash_movement',new.id,new.created_by)
 returning id into v_entry;
 insert into public.financial_payments(company_id,financial_entry_id,amount,payment_method,paid_at,notes,created_by)
 values(new.company_id,v_entry,new.amount,new.payment_method,new.created_at::date,new.notes,new.created_by);
 return new;
end; $$;
create trigger cash_movements_financial_sync after insert on public.cash_register_movements
for each row execute function private.create_financial_entry_for_cash_movement();

create or replace function private.cleanup_financial_entry_for_source()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from public.financial_entries where company_id=old.company_id and origin_type=tg_argv[0] and origin_id=old.id;
 return old;
end; $$;
create trigger cleanup_financial_cash_movement after delete on public.cash_register_movements
for each row execute function private.cleanup_financial_entry_for_source('cash_movement');
