-- Fichas técnicas versionadas com snapshots de custo e isolamento por empresa.

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  product_id uuid not null,
  version integer not null check (version > 0),
  yield_quantity numeric(14,4) not null check (yield_quantity > 0),
  total_cost numeric(14,4) not null default 0 check (total_cost >= 0),
  unit_cost numeric(14,6) not null default 0 check (unit_cost >= 0),
  instructions text,
  notes text,
  is_current boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint recipes_company_id_id_unique unique (company_id, id),
  constraint recipes_product_same_company_fk
    foreign key (company_id, product_id)
    references public.products(company_id, id) on delete restrict,
  constraint recipes_product_version_unique unique (company_id, product_id, version)
);

create unique index recipes_one_current_per_product_idx
  on public.recipes(company_id, product_id)
  where is_current = true;

create index recipes_company_product_idx
  on public.recipes(company_id, product_id, created_at desc);

create table public.recipe_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  recipe_id uuid not null,
  ingredient_product_id uuid not null,
  quantity numeric(14,4) not null check (quantity > 0),
  unit_cost_snapshot numeric(14,6) not null default 0 check (unit_cost_snapshot >= 0),
  line_cost numeric(14,4) not null default 0 check (line_cost >= 0),
  line_order integer not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  constraint recipe_items_recipe_same_company_fk
    foreign key (company_id, recipe_id)
    references public.recipes(company_id, id) on delete restrict,
  constraint recipe_items_product_same_company_fk
    foreign key (company_id, ingredient_product_id)
    references public.products(company_id, id) on delete restrict,
  constraint recipe_items_unique_product unique (recipe_id, ingredient_product_id)
);

create index recipe_items_recipe_idx on public.recipe_items(company_id, recipe_id);
create index recipe_items_product_idx on public.recipe_items(company_id, ingredient_product_id);

alter table public.recipes enable row level security;
alter table public.recipe_items enable row level security;

create policy recipes_member_select
  on public.recipes for select to authenticated
  using (private.is_company_member(company_id));

create policy recipe_items_member_select
  on public.recipe_items for select to authenticated
  using (private.is_company_member(company_id));

grant select on public.recipes, public.recipe_items to authenticated;

create or replace function private.save_recipe_version(
  p_company_id uuid,
  p_product_id uuid,
  p_yield_quantity numeric,
  p_instructions text,
  p_notes text,
  p_items jsonb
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
  v_average_cost numeric;
  v_line_cost numeric;
  v_total_cost numeric := 0;
  v_line_order integer := 0;
  v_item_count integer := 0;
begin
  if v_user_id is null then
    raise exception 'Sessão autenticada necessária.';
  end if;

  if p_yield_quantity is null or p_yield_quantity <= 0 then
    raise exception 'O rendimento deve ser maior que zero.';
  end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Adicione pelo menos um ingrediente ou material de embalagem.';
  end if;

  select cm.role into v_role
  from public.company_members cm
  where cm.company_id = p_company_id
    and cm.user_id = v_user_id
    and cm.is_active = true;

  if v_role is null or v_role not in ('admin', 'manager', 'operator') then
    raise exception 'Você não tem permissão para cadastrar fichas técnicas nesta empresa.';
  end if;

  select p.product_type into v_product_type
  from public.products p
  where p.company_id = p_company_id
    and p.id = p_product_id
    and p.is_active = true;

  if v_product_type is distinct from 'finished' then
    raise exception 'A ficha técnica deve estar vinculada a um produto acabado ativo.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_items) as x(item)
    group by (x.item->>'product_id')
    having count(*) > 1
  ) then
    raise exception 'O mesmo insumo não pode ser repetido na ficha. Some as quantidades em uma única linha.';
  end if;

  select coalesce(max(r.version), 0) + 1 into v_version
  from public.recipes r
  where r.company_id = p_company_id and r.product_id = p_product_id;

  update public.recipes
  set is_current = false
  where company_id = p_company_id and product_id = p_product_id and is_current = true;

  insert into public.recipes (
    company_id, product_id, version, yield_quantity, instructions, notes,
    is_current, created_by
  ) values (
    p_company_id, p_product_id, v_version, p_yield_quantity, nullif(trim(p_instructions), ''),
    nullif(trim(p_notes), ''), true, v_user_id
  ) returning id into v_recipe_id;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_ingredient_id := (v_item->>'product_id')::uuid;
    v_quantity := (v_item->>'quantity')::numeric;

    if v_quantity is null or v_quantity <= 0 then
      raise exception 'Todas as quantidades dos ingredientes devem ser maiores que zero.';
    end if;

    select p.average_cost, p.product_type
      into v_average_cost, v_product_type
    from public.products p
    where p.company_id = p_company_id
      and p.id = v_ingredient_id
      and p.is_active = true;

    if not found or v_product_type not in ('ingredient', 'packaging') then
      raise exception 'Todos os itens devem ser ingredientes ou embalagens ativos da mesma empresa.';
    end if;

    v_average_cost := coalesce(v_average_cost, 0);
    v_line_cost := round(v_quantity * v_average_cost, 4);
    v_total_cost := v_total_cost + v_line_cost;

    insert into public.recipe_items (
      company_id, recipe_id, ingredient_product_id, quantity,
      unit_cost_snapshot, line_cost, line_order, notes
    ) values (
      p_company_id, v_recipe_id, v_ingredient_id, v_quantity,
      v_average_cost, v_line_cost, v_line_order, nullif(trim(v_item->>'notes'), '')
    );

    v_line_order := v_line_order + 1;
    v_item_count := v_item_count + 1;
  end loop;

  if v_item_count = 0 then
    raise exception 'A ficha técnica precisa ter pelo menos um item.';
  end if;

  update public.recipes
  set total_cost = round(v_total_cost, 4),
      unit_cost = round(v_total_cost / p_yield_quantity, 6)
  where id = v_recipe_id and company_id = p_company_id;

  return v_recipe_id;
end;
$function$;

create or replace function public.save_recipe_version(
  p_company_id uuid,
  p_product_id uuid,
  p_yield_quantity numeric,
  p_instructions text,
  p_notes text,
  p_items jsonb
)
returns uuid
language sql
security invoker
set search_path = ''
as $function$
  select private.save_recipe_version(
    p_company_id, p_product_id, p_yield_quantity,
    p_instructions, p_notes, p_items
  );
$function$;

revoke all on function private.save_recipe_version(uuid, uuid, numeric, text, text, jsonb) from public, anon;
grant execute on function private.save_recipe_version(uuid, uuid, numeric, text, text, jsonb) to authenticated;
revoke all on function public.save_recipe_version(uuid, uuid, numeric, text, text, jsonb) from public, anon;
grant execute on function public.save_recipe_version(uuid, uuid, numeric, text, text, jsonb) to authenticated;

-- Inclui as fichas técnicas no procedimento de reinicialização dos dados da empresa.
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
  where cm.user_id = v_user_id and cm.role = 'admin' and cm.is_active = true;

  if v_company_count <> 1 then
    raise exception 'É necessário possuir acesso de administrador ativo em exatamente uma empresa para reiniciar os dados.';
  end if;

  select cm.company_id into v_company_id
  from public.company_members cm
  where cm.user_id = v_user_id and cm.role = 'admin' and cm.is_active = true
  limit 1;

  perform set_config('app.company_reset', 'true', true);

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
