-- Public catalog and site requests. Anonymous clients never read customers, rentals or finance.

create table public.site_requests (
  id uuid primary key default gen_random_uuid(),
  contact_name text not null check (length(trim(contact_name)) between 2 and 160),
  phone text not null check (phone ~ '^\d{10,11}$'),
  event_date date not null,
  event_time text not null default '' check (event_time = '' or event_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  notes text not null default '' check (length(notes) <= 2000),
  fulfillment text not null check (fulfillment in ('pickup', 'freight')),
  postal_code text not null default '' check (postal_code = '' or postal_code ~ '^\d{8}$'),
  street text not null default '',
  number text not null default '',
  complement text not null default '',
  neighborhood text not null default '',
  city text not null default '',
  state text not null default '' check (state = '' or state ~ '^[A-Z]{2}$'),
  recipient_name text not null default '',
  status text not null default 'novo' check (status in ('novo', 'orcado', 'dispensado')),
  rental_id uuid references public.rentals(id),
  created_at timestamptz not null default now(),
  check (
    fulfillment = 'pickup'
    or (
      postal_code ~ '^\d{8}$'
      and length(trim(street)) >= 2
      and length(trim(number)) >= 1
      and length(trim(neighborhood)) >= 2
      and length(trim(city)) >= 2
      and state ~ '^[A-Z]{2}$'
      and length(trim(recipient_name)) >= 2
    )
  )
);
create index site_requests_status_idx on public.site_requests(status, created_at desc);

create table public.site_request_lines (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.site_requests(id),
  catalog_item_id uuid references public.catalog_items(id),
  position integer not null check (position > 0),
  description text not null check (length(trim(description)) > 0),
  unit text not null,
  unit_price numeric(14,2) not null check (unit_price >= 0),
  quantity numeric(14,3) not null check (quantity > 0 and quantity <= 9999),
  unique (request_id, position)
);
create index site_request_lines_request_idx on public.site_request_lines(request_id);

alter table public.site_requests enable row level security;
alter table public.site_request_lines enable row level security;
revoke all on public.site_requests from anon, authenticated;
revoke all on public.site_request_lines from anon, authenticated;
grant select on public.site_requests to authenticated;
grant select on public.site_request_lines to authenticated;
create policy operator_read on public.site_requests for select to authenticated using ((select private.is_operator()));
create policy operator_read on public.site_request_lines for select to authenticated using ((select private.is_operator()));

create function public.list_public_catalog() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', i.id,
      'name', i.name,
      'photo_path', i.photo_path,
      'category_name', c.name,
      'unit', i.unit,
      'unit_price', i.unit_price
    ) order by c.name nulls last, i.name)
    from public.catalog_items i
    left join public.categories c on c.id = i.category_id
    where i.active and i.kind = 'rental'
  ), '[]'::jsonb);
$$;

create function public.submit_site_request(p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_name text;
  v_phone text;
  v_date date;
  v_time text;
  v_notes text;
  v_fulfillment text;
  v_postal text := '';
  v_street text := '';
  v_number text := '';
  v_complement text := '';
  v_neighborhood text := '';
  v_city text := '';
  v_state text := '';
  v_recipient text := '';
  v_map jsonb := '{}'::jsonb;
  v_elem jsonb;
  v_item_id uuid;
  v_qty numeric;
  v_key text;
  v_id uuid;
  v_pos integer := 0;
  v_rec record;
  v_item public.catalog_items;
begin
  if length(trim(coalesce(p_payload->>'company_website', ''))) > 0 then
    return jsonb_build_object('id', gen_random_uuid());
  end if;
  v_name := trim(coalesce(p_payload->>'contact_name', ''));
  if length(v_name) < 2 or length(v_name) > 160 then
    raise exception 'Informe o nome completo.';
  end if;
  v_phone := regexp_replace(coalesce(p_payload->>'phone', ''), '[^0-9]', '', 'g');
  if v_phone ~ '^55[0-9]{10,11}$' then
    v_phone := substring(v_phone from 3);
  end if;
  if v_phone !~ '^[0-9]{10,11}$' then
    raise exception 'Informe o telefone com DDD.';
  end if;
  if coalesce(p_payload->>'event_date', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception 'Informe a data do evento.';
  end if;
  begin
    v_date := (p_payload->>'event_date')::date;
  exception when datetime_field_overflow or invalid_datetime_format then
    raise exception 'Informe a data do evento.';
  end;
  v_time := trim(coalesce(p_payload->>'event_time', ''));
  if v_time <> '' and v_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'Informe um horário válido.';
  end if;
  v_notes := trim(coalesce(p_payload->>'notes', ''));
  if length(v_notes) > 2000 then
    raise exception 'As observações estão longas demais.';
  end if;
  v_fulfillment := coalesce(p_payload->>'fulfillment', '');
  if v_fulfillment not in ('pickup', 'freight') then
    raise exception 'Escolha retirada na loja ou frete.';
  end if;
  if v_fulfillment = 'freight' then
    v_postal := regexp_replace(coalesce(p_payload->>'postal_code', ''), '[^0-9]', '', 'g');
    v_street := trim(coalesce(p_payload->>'street', ''));
    v_number := trim(coalesce(p_payload->>'number', ''));
    v_complement := trim(coalesce(p_payload->>'complement', ''));
    v_neighborhood := trim(coalesce(p_payload->>'neighborhood', ''));
    v_city := trim(coalesce(p_payload->>'city', ''));
    v_state := upper(trim(coalesce(p_payload->>'state', '')));
    v_recipient := trim(coalesce(p_payload->>'recipient_name', ''));
    if v_postal !~ '^[0-9]{8}$' then
      raise exception 'Informe um CEP válido.';
    end if;
    if length(v_street) < 2 or length(v_number) < 1 or length(v_neighborhood) < 2 or length(v_city) < 2 or v_state !~ '^[A-Z]{2}$' or length(v_recipient) < 2 then
      raise exception 'Complete o endereço de entrega.';
    end if;
  end if;
  if jsonb_typeof(p_payload->'lines') is distinct from 'array' or jsonb_array_length(p_payload->'lines') < 1 then
    raise exception 'Adicione ao menos um item.';
  end if;
  if jsonb_array_length(p_payload->'lines') > 80 then
    raise exception 'O pedido tem itens demais.';
  end if;
  for v_rec in select value from jsonb_array_elements(p_payload->'lines') loop
    v_elem := v_rec.value;
    begin
      v_item_id := (v_elem->>'catalog_item_id')::uuid;
    exception when invalid_text_representation then
      raise exception 'Um dos itens não está mais disponível.';
    end;
    if v_item_id is null then
      raise exception 'Um dos itens não está mais disponível.';
    end if;
    begin
      v_qty := (v_elem->>'quantity')::numeric;
    exception when invalid_text_representation or numeric_value_out_of_range then
      raise exception 'Informe uma quantidade válida.';
    end;
    if v_qty is null or v_qty <= 0 or v_qty > 9999 then
      raise exception 'Informe uma quantidade válida.';
    end if;
    v_key := v_item_id::text;
    v_map := jsonb_set(v_map, array[v_key], to_jsonb(coalesce((v_map->>v_key)::numeric, 0) + v_qty), true);
  end loop;
  for v_rec in select key, value from jsonb_each_text(v_map) loop
    v_qty := v_rec.value::numeric;
    if v_qty <= 0 or v_qty > 9999 then
      raise exception 'Informe uma quantidade válida.';
    end if;
    select * into v_item from public.catalog_items where id = v_rec.key::uuid;
    if not found or not v_item.active or v_item.kind <> 'rental' then
      raise exception 'Um dos itens não está mais disponível.';
    end if;
    if v_item.unit in ('unidade', 'un', 'un.', 'pacote') and v_qty <> trunc(v_qty) then
      raise exception 'Itens por unidade pedem quantidade inteira.';
    end if;
  end loop;
  insert into public.site_requests(
    contact_name, phone, event_date, event_time, notes, fulfillment,
    postal_code, street, number, complement, neighborhood, city, state, recipient_name
  ) values (
    v_name, v_phone, v_date, v_time, v_notes, v_fulfillment,
    v_postal, v_street, v_number, v_complement, v_neighborhood, v_city, v_state, v_recipient
  ) returning id into v_id;
  for v_rec in
    select i.id, i.name, i.unit, i.unit_price, c.value::numeric as qty
    from jsonb_each_text(v_map) c
    join public.catalog_items i on i.id = c.key::uuid
    order by i.name
  loop
    v_pos := v_pos + 1;
    insert into public.site_request_lines(request_id, catalog_item_id, position, description, unit, unit_price, quantity)
    values (v_id, v_rec.id, v_pos, v_rec.name, v_rec.unit, v_rec.unit_price, v_rec.qty);
  end loop;
  return jsonb_build_object('id', v_id);
end $$;

create function private.open_site_request_quote(p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v public.site_requests;
  v_customer uuid;
  v_address text;
  v_location text;
  v_notes text;
  v_terms text;
  v_lines jsonb;
  v_total numeric;
  v_setup timestamptz;
  v_rental jsonb;
begin
  perform private.require_operator();
  select * into v from public.site_requests where id = p_id for update;
  if not found then
    raise exception 'Pedido não encontrado.';
  end if;
  if v.rental_id is not null then
    return private.rental_data(v.rental_id);
  end if;
  if not exists(select 1 from public.site_request_lines where request_id = p_id) then
    raise exception 'Pedido sem itens.';
  end if;
  v_address := nullif(concat_ws(', ',
    nullif(trim(v.street), ''),
    nullif(trim(v.number), ''),
    nullif(trim(v.complement), ''),
    nullif(trim(v.neighborhood), ''),
    nullif(trim(v.city), ''),
    nullif(trim(v.state), ''),
    nullif(trim(v.postal_code), '')
  ), '');
  v_location := case when v.fulfillment = 'freight' then coalesce(v_address, '') else 'Retirada na loja' end;
  v_notes := concat_ws(E'\n',
    case when v.event_time <> '' then 'Horário: ' || v.event_time else null end,
    case when v.fulfillment = 'freight' then 'Entrega com frete' else 'Retirada na loja' end,
    case when v.fulfillment = 'freight' and length(trim(v.recipient_name)) > 0 then 'Destinatário: ' || v.recipient_name else null end,
    case when length(trim(v.notes)) > 0 then 'Observações: ' || v.notes else null end
  );
  if v.event_time <> '' then
    v_setup := (v.event_date::text || ' ' || v.event_time || ':00-03:00')::timestamptz;
  end if;
  select id into v_customer
  from public.customers
  where regexp_replace(phone, '[^0-9]', '', 'g') in (v.phone, '55' || v.phone)
  order by created_at
  limit 1;
  if v_customer is null then
    insert into public.customers(name, phone, address, notes)
    values (v.contact_name, v.phone, coalesce(v_address, ''), 'Pedido enviado pelo site.')
    returning id into v_customer;
  elsif v.fulfillment = 'freight' and v_address is not null then
    update public.customers
    set address = v_address
    where id = v_customer and trim(address) = '';
  end if;
  select coalesce(terms, '') into v_terms from public.company_settings where id = 1;
  select coalesce(jsonb_agg(jsonb_build_object(
    'catalog_item_id', l.catalog_item_id,
    'description', l.description,
    'kind', 'rental',
    'unit', l.unit,
    'unit_price', l.unit_price,
    'quantity', l.quantity
  ) order by l.position), '[]'::jsonb),
  coalesce(sum(round(round(l.unit_price, 2) * round(l.quantity, 3), 2)), 0)
  into v_lines, v_total
  from public.site_request_lines l
  where l.request_id = p_id;
  v_rental := private.save_rental(jsonb_build_object(
    'customer_id', v_customer,
    'event_name', left('Pedido do site — ' || v.contact_name, 200),
    'event_date', v.event_date,
    'event_location', v_location,
    'setup_at', v_setup,
    'notes', v_notes,
    'terms', coalesce(v_terms, ''),
    'discount_type', 'fixed',
    'discount_value', 0,
    'lines', v_lines,
    'installments', case when v_total > 0 then jsonb_build_array(jsonb_build_object('amount', v_total, 'due_date', v.event_date)) else '[]'::jsonb end
  ));
  update public.site_requests
  set status = 'orcado', rental_id = (v_rental->>'id')::uuid
  where id = p_id;
  return v_rental;
end $$;

create function public.open_site_request_quote(p_id uuid) returns jsonb
language sql set search_path='' as $$
  select private.open_site_request_quote(p_id);
$$;

create function private.dismiss_site_request(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform private.require_operator();
  update public.site_requests set status = 'dispensado' where id = p_id and status = 'novo';
  if not found then
    raise exception 'Este pedido já foi tratado.';
  end if;
end $$;

create function public.dismiss_site_request(p_id uuid) returns void
language sql set search_path='' as $$
  select private.dismiss_site_request(p_id);
$$;

revoke all on function public.list_public_catalog() from public, anon, authenticated;
grant execute on function public.list_public_catalog() to anon, authenticated;
revoke all on function public.submit_site_request(jsonb) from public, anon, authenticated;
grant execute on function public.submit_site_request(jsonb) to anon, authenticated;
revoke all on function private.open_site_request_quote(uuid) from public, anon, authenticated;
grant execute on function private.open_site_request_quote(uuid) to authenticated;
revoke all on function public.open_site_request_quote(uuid) from public, anon, authenticated;
grant execute on function public.open_site_request_quote(uuid) to authenticated;
revoke all on function private.dismiss_site_request(uuid) from public, anon, authenticated;
grant execute on function private.dismiss_site_request(uuid) to authenticated;
revoke all on function public.dismiss_site_request(uuid) from public, anon, authenticated;
grant execute on function public.dismiss_site_request(uuid) to authenticated;

do $$ begin
  if to_regclass('storage.buckets') is not null then
    update storage.buckets set public = true where id = 'product-photos';
    execute 'create policy paty_product_photo_public_read on storage.objects for select to anon using (bucket_id = ''product-photos'')';
  end if;
end $$;
