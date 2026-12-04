-- Remove all financial entries, including manual ones, when the company is reset.
create or replace function private.include_financial_data_in_company_reset()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_count bigint;
begin
 if auth.uid() is null or not private.is_company_admin(new.company_id) then
  raise exception 'Somente o administrador autenticado pode reiniciar os dados financeiros.';
 end if;
 delete from public.financial_payments where company_id=new.company_id;
 get diagnostics v_count=row_count;
 new.deleted_counts:=coalesce(new.deleted_counts,'{}'::jsonb)||jsonb_build_object('pagamentos_financeiros',v_count);
 delete from public.financial_entries where company_id=new.company_id;
 get diagnostics v_count=row_count;
 new.deleted_counts:=coalesce(new.deleted_counts,'{}'::jsonb)||jsonb_build_object('lancamentos_financeiros',v_count);
 return new;
end; $$;
create trigger include_financial_data_in_company_reset
before insert on public.company_reset_history
for each row execute function private.include_financial_data_in_company_reset();
