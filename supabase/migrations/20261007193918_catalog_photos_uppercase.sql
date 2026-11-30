alter table public.catalog_items add column photo_path text;
alter table public.catalog_items add constraint catalog_photo_path check(photo_path is null or photo_path ~ '^products/[0-9a-f-]+\.(jpg|png|webp)$');

create function private.uppercase_item_name() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_table_name='catalog_items' then new.name:=upper(trim(new.name));
 else new.description:=upper(trim(new.description)); end if;
 return new;
end $$;
revoke all on function private.uppercase_item_name() from public,anon,authenticated;
create trigger normalize_catalog_name before insert or update on public.catalog_items for each row execute function private.uppercase_item_name();
create trigger normalize_rental_line_name before insert or update on public.rental_lines for each row execute function private.uppercase_item_name();
update public.catalog_items set name=upper(trim(name)) where name<>upper(trim(name));
update public.rental_lines set description=upper(trim(description)) where description<>upper(trim(description));

-- Storage exists in hosted Supabase; isolated financial tests can run without it.
do $$ begin
 if to_regclass('storage.buckets') is not null then
  insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values('product-photos','product-photos',false,5242880,array['image/jpeg','image/png','image/webp'])
  on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
  execute 'create policy paty_product_photo_read on storage.objects for select to authenticated using (bucket_id = ''product-photos'' and (select private.is_operator()))';
  execute 'create policy paty_product_photo_upload on storage.objects for insert to authenticated with check (bucket_id = ''product-photos'' and name ~ ''^products/[0-9a-f-]+\.(jpg|png|webp)$'' and (select private.is_operator()))';
 end if;
end $$;
