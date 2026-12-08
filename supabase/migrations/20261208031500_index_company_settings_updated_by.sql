create index if not exists company_settings_updated_by_idx on public.company_settings (updated_by) where updated_by is not null;
