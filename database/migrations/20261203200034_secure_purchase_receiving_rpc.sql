alter function public.receive_purchase(uuid) rename to receive_purchase_internal;
alter function public.receive_purchase_internal(uuid) set schema private;

create or replace function public.receive_purchase(p_purchase_id uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select private.receive_purchase_internal(p_purchase_id);
$$;

revoke all on function public.receive_purchase(uuid) from public,anon;
grant execute on function public.receive_purchase(uuid) to authenticated;
revoke all on function private.receive_purchase_internal(uuid) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.receive_purchase_internal(uuid) to authenticated;
