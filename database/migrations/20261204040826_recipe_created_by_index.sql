create index recipes_created_by_idx on public.recipes(created_by) where created_by is not null;
