create table if not exists public.company_backup_history (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  performed_by uuid not null references auth.users(id),
  operation text not null check (operation in ('restore')),
  file_version integer not null,
  restored_counts jsonb not null default '{}'::jsonb,
  performed_at timestamptz not null default now()
);

alter table public.company_backup_history enable row level security;
revoke all on public.company_backup_history from anon, authenticated;
grant select on public.company_backup_history to authenticated;

drop policy if exists company_backup_history_admin_read on public.company_backup_history;
create policy company_backup_history_admin_read
  on public.company_backup_history for select to authenticated
  using (private.is_company_admin(company_id));

create or replace function public.restore_company_backup(
  p_backup jsonb,
  p_confirmation text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_company_id uuid;
  v_admin_count integer;
  v_table text;
  v_row jsonb;
  v_pk text;
  v_updates text;
  v_inserted bigint;
  v_counts jsonb := '{}'::jsonb;
  v_tables text[] := array[
    'categories','measure_units','suppliers','partners','products','stock_locations',
    'company_settings','purchase_orders','purchase_items','recipes','recipe_items',
    'production_orders','production_items','stock_lots','stock_movements',
    'stock_inventory_counts','stock_inventory_count_items','consignment_remittances',
    'consignment_remittance_items','consignment_settlements','consignment_settlement_items',
    'cash_register_sessions','sales','sale_items','sale_payments','sale_stock_allocations',
    'cash_register_movements','financial_entries','financial_payments'
  ];
  v_delete_tables text[] := array[
    'financial_payments','financial_entries','cash_register_movements',
    'sale_stock_allocations','sale_payments','sale_items','sales','cash_register_sessions',
    'consignment_settlement_items','consignment_settlements','consignment_remittance_items',
    'consignment_remittances','stock_movements','stock_inventory_count_items',
    'stock_inventory_counts','stock_lots','production_items','production_orders',
    'recipe_items','recipes','purchase_items','purchase_orders','products','stock_locations',
    'partners','suppliers','categories','measure_units','company_settings'
  ];
  v_insert_tables text[] := array[
    'categories','measure_units','suppliers','partners','products','stock_locations',
    'company_settings','purchase_orders','purchase_items','recipes','recipe_items',
    'production_orders','production_items','stock_lots','stock_movements',
    'stock_inventory_counts','stock_inventory_count_items','consignment_remittances',
    'consignment_remittance_items','consignment_settlements','consignment_settlement_items',
    'cash_register_sessions','sales','sale_items','sale_payments','sale_stock_allocations',
    'cash_register_movements','financial_entries','financial_payments'
  ];
begin
  if v_user_id is null then raise exception 'Sessão autenticada necessária.'; end if;
  if p_confirmation is distinct from 'RESTAURAR' then raise exception 'Confirmação inválida. Digite RESTAURAR.'; end if;

  select count(*) into v_admin_count from public.company_members cm
  where cm.user_id = v_user_id and cm.role = 'admin' and cm.is_active = true;
  if v_admin_count <> 1 then raise exception 'É necessário possuir acesso de administrador ativo em exatamente uma empresa.'; end if;

  select cm.company_id into v_company_id from public.company_members cm
  where cm.user_id = v_user_id and cm.role = 'admin' and cm.is_active = true limit 1;

  if p_backup is null
     or p_backup->>'format' is distinct from 'charmell-erp-backup'
     or p_backup->>'version' is distinct from '1'
     or p_backup->>'company_id' is distinct from v_company_id::text
     or jsonb_typeof(p_backup->'data') is distinct from 'object'
     or jsonb_object_length(p_backup->'data') <> cardinality(v_tables) then
    raise exception 'Arquivo incompatível, incompleto ou pertencente a outra empresa.';
  end if;

  foreach v_table in array v_tables loop
    if not (p_backup->'data' ? v_table) or jsonb_typeof(p_backup->'data'->v_table) is distinct from 'array' then
      raise exception 'O backup está incompleto ou contém uma estrutura inválida: %.', v_table;
    end if;
    for v_row in select value from jsonb_array_elements(p_backup->'data'->v_table) loop
      if jsonb_typeof(v_row) is distinct from 'object' or v_row->>'company_id' is distinct from v_company_id::text then
        raise exception 'O backup contém registros inválidos ou de outra empresa na tabela %.', v_table;
      end if;
    end loop;
  end loop;

  perform set_config('app.company_reset','true',true);
  foreach v_table in array v_tables loop
    execute format('alter table public.%I disable trigger user', v_table);
  end loop;

  foreach v_table in array v_delete_tables loop
    execute format('delete from public.%I where company_id = $1', v_table) using v_company_id;
  end loop;

  foreach v_table in array v_insert_tables loop
    v_pk := case when v_table = 'company_settings' then 'company_id' else 'id' end;
    select string_agg(format('%I = excluded.%I', column_name, column_name), ', ' order by ordinal_position)
      into v_updates
    from information_schema.columns
    where table_schema = 'public' and table_name = v_table and column_name <> v_pk;
    execute format(
      'insert into public.%I select * from jsonb_populate_recordset(null::public.%I, $1) on conflict (%I) do update set %s',
      v_table, v_table, v_pk, v_updates
    ) using p_backup->'data'->v_table;
    get diagnostics v_inserted = row_count;
    v_counts := v_counts || jsonb_build_object(v_table, v_inserted);
  end loop;

  foreach v_table in array v_tables loop
    execute format('alter table public.%I enable trigger user', v_table);
  end loop;

  insert into public.company_backup_history(company_id, performed_by, operation, file_version, restored_counts)
  values (v_company_id, v_user_id, 'restore', 1, v_counts);

  return jsonb_build_object('success', true, 'company_id', v_company_id, 'restored_at', now(), 'restored_counts', v_counts);
end;
$function$;

revoke all on function public.restore_company_backup(jsonb, text) from public, anon;
grant execute on function public.restore_company_backup(jsonb, text) to authenticated;
