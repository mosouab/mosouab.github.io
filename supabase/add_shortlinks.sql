-- Migration: add shortlinks (slug) to an existing public.drops table.
-- Run ONCE in the SQL editor of the M2proj Supabase project.

alter table public.drops
  add column if not exists slug text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'drops_slug_key' and conrelid = 'public.drops'::regclass
  ) then
    alter table public.drops add constraint drops_slug_key unique (slug);
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'drops_slug_check' and conrelid = 'public.drops'::regclass
  ) then
    alter table public.drops add constraint drops_slug_check check (slug ~ '^[a-z0-9][a-z0-9_-]{0,63}$');
  end if;
end $$;

alter table public.drops drop constraint if exists drops_kind_fields;
alter table public.drops add constraint drops_kind_fields check (
  (kind = 'link' and url is not null and body is null and storage_path is null and size_bytes is null)
  or (kind = 'text' and body is not null and length(trim(body)) > 0 and url is null and storage_path is null and size_bytes is null and slug is null)
  or (kind = 'file' and storage_path is not null and size_bytes is not null and url is null and body is null)
);

grant update (slug) on public.drops to authenticated;

drop policy if exists drops_update on public.drops;
create policy drops_update on public.drops for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());
