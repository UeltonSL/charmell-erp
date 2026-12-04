-- Inclui ordens e itens de produção na rotina administrativa de reinicialização.
-- Os registros de produção são removidos antes das fichas técnicas e do estoque.
create or replace function private.perform_company_reset()
returns jsonb
language plpgsql
security definer
set search_path=''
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
  where cm.user_id = v_user_id and cm.role = 'admin' and cm.is_active = true;

  if v_company_count <> 1 then
    raise exception 'É necessário possuir acesso de administrador ativo em exatamente uma empresa para reiniciar os dados.';
  end if;

  select cm.company_id into v_company_id
  from public.company_members cm
  where cm.user_id = v_user_id and cm.role = 'admin' and cm.is_active = true
  limit 1;

  perform set_config('app.company_reset', 'true', true);

  delete from public.production_items where company_id = v_company_id;
  get diagnostics v_count = row_count;
  v_counts := v_counts || jsonb_build_object('itens_producao', v_count);

  delete from public.production_orders where company_id = v_company_id;
  get diagnostics v_count = row_count;
  v_counts := v_counts || jsonb_build_object('ordens_producao', v_count);

  delete from public.recipe_items where company_id = v_company_id;
  get diagnostics v_count = row_count;
  v_counts := v_counts || jsonb_build_object('itens_ficha_tecnica', v_count);

  delete from public.recipes where company_id = v_company_id;
  get diagnostics v_count = row_count;
  v_counts := v_counts || jsonb_build_object('fichas_tecnicas', v_count);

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

  update public.stock_locations set partner_id = null
  where company_id = v_company_id and partner_id is not null;

  delete from public.partners where company_id = v_company_id;
  get diagnostics v_count = row_count;
  v_counts := v_counts || jsonb_build_object('parceiros', v_count);

  insert into public.company_reset_history (company_id, performed_by, deleted_counts)
  values (v_company_id, v_user_id, v_counts);

  return jsonb_build_object('company_id', v_company_id, 'reset_at', now(), 'deleted_counts', v_counts);
end;
$function$;
