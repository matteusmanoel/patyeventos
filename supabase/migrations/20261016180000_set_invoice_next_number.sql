-- Lets the operator move the next invoice number forward to match paper records.
-- Numbers already used stay reserved.

create function private.set_invoice_next_number(p_next_number bigint) returns void
language plpgsql security definer set search_path='' as $$
declare last_number bigint;
begin
  perform private.require_operator();
  perform 1 from public.invoice_counter where id = 1 for update;
  if p_next_number is null or p_next_number <= 0 then
    raise exception 'Número deve ser inteiro e positivo';
  end if;
  select coalesce(max(number), 0) into last_number from public.invoices;
  if p_next_number <= last_number then
    raise exception 'O próximo número precisa ser maior que a última fatura emitida (%)', last_number;
  end if;
  update public.invoice_counter set next_number = p_next_number where id = 1;
  if not found then
    insert into public.invoice_counter(id, next_number) values (1, p_next_number);
  end if;
  perform private.audit(
    'invoice_counter',
    null,
    'set_next_number',
    null,
    jsonb_build_object('next_number', p_next_number)
  );
end $$;

create function public.set_invoice_next_number(p_next_number bigint) returns void
language sql set search_path='' as $$
  select private.set_invoice_next_number(p_next_number);
$$;

revoke all on function private.set_invoice_next_number(bigint) from public, anon, authenticated;
revoke all on function public.set_invoice_next_number(bigint) from public, anon, authenticated;
grant execute on function private.set_invoice_next_number(bigint) to authenticated;
grant execute on function public.set_invoice_next_number(bigint) to authenticated;
