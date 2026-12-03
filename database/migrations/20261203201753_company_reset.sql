-- Company reset: preserve company identity and essential setup while clearing operational data.
-- A reset is logged for audit and runs atomically in one database transaction.

create table if not exists public.company_reset_history (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  performed_by uuid not null references auth.users(id) on delete restrict,
  reset_at timestamptz not null default now(),
  deleted_counts jsonb not null default '{}'::jsonb
);

alter table public.company_reset_history enable row level security;
revoke all on public.company_reset_history from anon, authenticated;
grant select on public.company_reset_history to authenticated;

drop policy if exists "Admins can view company reset history" on public.company_reset_history;
create policy "Admins can view company reset history"
on public.company_reset_history for select to authenticated
using (
  exists (
    select 1 from public.company_members cm
    where cm.company_id = company_reset_history.company_id
      and cm.user_id = (select auth.uid())
      and cm.role = 'admin'
      and cm.is_active = true
  )
);

create or replace function private.guard_purchase_item_changes()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_purchase_id uuid;
  v_status text;
begin
  -- The transaction-local flag is set only inside the protected reset routine.
  if coalesce(current_setting('app.company_reset', true), 'false') = 'true' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  v_purchase_id := case when tg_op = 'DELETE' then old.purchase_id else new.purchase_id end;

  select po.status into v_status
  from public.purchase_orders po
  where po.id = v_purchase_id
  for update;

  if v_status is distinct from 'draft' then
    raise exception 'Itens de compras recebidas ou canceladas não podem ser alterados.';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$;

create or replace function private.perform_company_reset()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_company_id uuid;
  v_company_count integer;
  v_counts jsonb := '{}'::jsonb;
  v_count bigint;
begin
  if v_user_id is null then
    raise exception 'Sessão autenticada necessária.';
  end if;

  select count(*) into v_company_count
  from public.company_members cm
  where cm.user_id = v_user_id
    and cm.role = 'admin'
    and cm.is_active = true;

  if v_company_count <> 1 then
    raise exception 'É necessário possuir acesso de administrador ativo em exatamente uma empresa para reiniciar os dados.';
  end if;

  select cm.company_id into v_company_id
  from public.company_members cm
  where cm.user_id = v_user_id
    and cm.role = 'admin'
    and cm.is_active = true
  limit 1;

  perform set_config('app.company_reset', 'true', true);

  delete from public.stock_movements where company_id = v_company_id;
  get diagnostics v_count = row_count;
  v_counts := v_counts || jsonb_build_object('movimentacoes_estoque', v_count);

  delete from public.stock_lots where company_id = v_company_id;
  get diagnostics v_count = row_count;
  v_counts := v_counts || jsonb_build_object('lotes_estoque', v_count);

  delete from public.purchase_items where company_id = v_company_id;
  get diagnostics v_count = row_count;
  v_counts := v_counts || jsonb_build_object('itens_compra', v_count);

  delete from public.purchase_orders where company_id = v_company_id;
  get diagnostics v_count = row_count;
  v_counts := v_counts || jsonb_build_object('compras', v_count);

  delete from public.products where company_id = v_company_id;
  get diagnostics v_count = row_count;
  v_counts := v_counts || jsonb_build_object('produtos', v_count);

  delete from public.suppliers where company_id = v_company_id;
  get diagnostics v_count = row_count;
  v_counts := v_counts || jsonb_build_object('fornecedores', v_count);

  update public.stock_locations
  set partner_id = null
  where company_id = v_company_id and partner_id is not null;

  delete from public.partners where company_id = v_company_id;
  get diagnostics v_count = row_count;
  v_counts := v_counts || jsonb_build_object('parceiros', v_count);

  insert into public.company_reset_history (company_id, performed_by, deleted_counts)
  values (v_company_id, v_user_id, v_counts);

  return jsonb_build_object(
    'company_id', v_company_id,
    'reset_at', now(),
    'deleted_counts', v_counts
  );
end;
$function$;

revoke all on function private.perform_company_reset() from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.perform_company_reset() to authenticated;

create or replace function public.reset_company_data(p_confirmation text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if p_confirmation is distinct from 'REINICIAR' then
    raise exception 'Confirmação inválida. Digite REINICIAR para continuar.';
  end if;

  return private.perform_company_reset();
end;
$function$;

revoke all on function public.reset_company_data(text) from public, anon;
grant execute on function public.reset_company_data(text) to authenticated;


create index if not exists idx_company_reset_history_company_reset_at on public.company_reset_history (company_id, reset_at desc);
create index if not exists idx_company_reset_history_performed_by on public.company_reset_history (performed_by);
