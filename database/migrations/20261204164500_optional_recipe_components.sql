-- Suporte a etapas opcionais nas fichas técnicas.
-- Itens antigos permanecem agrupados em "Geral".
alter table public.recipe_items
  add column if not exists component_name text not null default 'Geral';

create or replace function private.save_recipe_version(
  p_company_id uuid, p_product_id uuid, p_yield_quantity numeric,
  p_instructions text, p_notes text, p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_product_type text;
  v_version integer;
  v_recipe_id uuid;
  v_item jsonb;
  v_ingredient_id uuid;
  v_quantity numeric;
  v_component_name text;
  v_average_cost numeric;
  v_line_cost numeric;
  v_total_cost numeric := 0;
  v_line_order integer := 0;
  v_item_count integer := 0;
begin
  if v_user_id is null then raise exception 'Sessão autenticada necessária.'; end if;
  if p_yield_quantity is null or p_yield_quantity <= 0 then raise exception 'O rendimento deve ser maior que zero.'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Adicione pelo menos um ingrediente ou material de embalagem.'; end if;
  select cm.role into v_role from public.company_members cm
  where cm.company_id = p_company_id and cm.user_id = v_user_id and cm.is_active = true;
  if v_role is null or v_role not in ('admin', 'manager', 'operator') then raise exception 'Você não tem permissão para cadastrar fichas técnicas nesta empresa.'; end if;
  select p.product_type into v_product_type from public.products p
  where p.company_id = p_company_id and p.id = p_product_id and p.is_active = true;
  if v_product_type is distinct from 'finished' then raise exception 'A ficha técnica deve estar vinculada a um produto acabado ativo.'; end if;
  if exists (select 1 from jsonb_array_elements(p_items) as x(item) group by (x.item->>'product_id') having count(*) > 1) then
    raise exception 'O mesmo insumo não pode ser repetido na ficha. Some as quantidades em uma única linha.';
  end if;
  select coalesce(max(r.version), 0) + 1 into v_version from public.recipes r
  where r.company_id = p_company_id and r.product_id = p_product_id;
  update public.recipes set is_current = false where company_id = p_company_id and product_id = p_product_id and is_current = true;
  insert into public.recipes (company_id, product_id, version, yield_quantity, instructions, notes, is_current, created_by)
  values (p_company_id, p_product_id, v_version, p_yield_quantity, nullif(trim(p_instructions), ''), nullif(trim(p_notes), ''), true, v_user_id)
  returning id into v_recipe_id;
  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_ingredient_id := (v_item->>'product_id')::uuid;
    v_quantity := (v_item->>'quantity')::numeric;
    v_component_name := coalesce(nullif(trim(v_item->>'component_name'), ''), 'Geral');
    if v_quantity is null or v_quantity <= 0 then raise exception 'Todas as quantidades dos ingredientes devem ser maiores que zero.'; end if;
    select p.average_cost, p.product_type into v_average_cost, v_product_type from public.products p
    where p.company_id = p_company_id and p.id = v_ingredient_id and p.is_active = true;
    if not found or v_product_type not in ('ingredient', 'packaging') then raise exception 'Todos os itens devem ser ingredientes ou embalagens ativos da mesma empresa.'; end if;
    v_average_cost := coalesce(v_average_cost, 0);
    v_line_cost := round(v_quantity * v_average_cost, 4);
    v_total_cost := v_total_cost + v_line_cost;
    insert into public.recipe_items (company_id, recipe_id, ingredient_product_id, quantity, unit_cost_snapshot, line_cost, line_order, component_name, notes)
    values (p_company_id, v_recipe_id, v_ingredient_id, v_quantity, v_average_cost, v_line_cost, v_line_order, v_component_name, nullif(trim(v_item->>'notes'), ''));
    v_line_order := v_line_order + 1;
    v_item_count := v_item_count + 1;
  end loop;
  if v_item_count = 0 then raise exception 'A ficha técnica precisa ter pelo menos um item.'; end if;
  update public.recipes set total_cost = round(v_total_cost, 4), unit_cost = round(v_total_cost / p_yield_quantity, 6)
  where id = v_recipe_id and company_id = p_company_id;
  return v_recipe_id;
end;
$function$;