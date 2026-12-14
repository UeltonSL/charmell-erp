insert into public.measure_units (company_id, code, name, decimal_places, is_active)
select c.id, v.code, v.name, 3, true
from public.companies c
cross join (values ('M'::text, 'Metro'::text), ('CM'::text, 'Centímetro'::text)) as v(code, name)
where not exists (
  select 1 from public.measure_units u where u.company_id = c.id and upper(u.code) = v.code
);
