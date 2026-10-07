-- Follow-up hardening: consistent backup, finite numerics, retained installment positions.
alter table public.payment_entries drop constraint if exists payment_entries_created_by_fkey;
alter table public.refunds drop constraint if exists refunds_created_by_fkey;
alter table public.audit_events drop constraint if exists audit_events_created_by_fkey;
alter table public.installments alter column position type bigint;
alter table public.catalog_items add constraint catalog_items_finite_numbers check (unit_price is distinct from 'NaN'::numeric and physical_quantity is distinct from 'NaN'::numeric);
alter table public.rentals add constraint rentals_finite_numbers check (subtotal is distinct from 'NaN'::numeric and discount_value is distinct from 'NaN'::numeric and discount_amount is distinct from 'NaN'::numeric and total is distinct from 'NaN'::numeric);
alter table public.rental_lines add constraint rental_lines_finite_numbers check (unit_price is distinct from 'NaN'::numeric and quantity is distinct from 'NaN'::numeric);
alter table public.installments add constraint installments_finite_numbers check (amount is distinct from 'NaN'::numeric);
alter table public.invoices add constraint invoices_finite_numbers check (amount is distinct from 'NaN'::numeric);
alter table public.payment_entries add constraint payment_entries_finite_numbers check (amount is distinct from 'NaN'::numeric);
alter table public.refunds add constraint refunds_finite_numbers check (amount is distinct from 'NaN'::numeric);
create or replace function private.save_rental(p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare rid uuid:=coalesce(nullif(p_payload->>'id','')::uuid,gen_random_uuid()); old_r public.rentals; x jsonb; iid uuid; pos integer:=0;
 archive_offset bigint; sub numeric:=0; disc numeric; total_value numeric; plan numeric:=0; valid_charges numeric; net_receipts numeric; typ text:=coalesce(p_payload->>'discount_type','fixed'); dv numeric:=coalesce((p_payload->>'discount_value')::numeric,0);
begin
 perform private.require_operator();
 perform pg_advisory_xact_lock(hashtextextended(rid::text,0));
 select * into old_r from public.rentals where id=rid for update;
 if found then
  if old_r.status='cancelled' then raise exception 'Locação cancelada não pode ser editada';end if;
  if (p_payload->>'version')::integer is distinct from old_r.version then raise exception 'A locação foi alterada. Atualize a página e tente novamente' using errcode='40001';end if;
 end if;
 if jsonb_typeof(p_payload->'lines') is distinct from 'array' or jsonb_typeof(p_payload->'installments') is distinct from 'array' then raise exception 'Itens e parcelas devem ser listas';end if;
 for x in select value from jsonb_array_elements(p_payload->'lines') loop
  if coalesce((x->>'quantity')::numeric,0)<=0 or coalesce((x->>'unit_price')::numeric,-1)<0 then raise exception 'Quantidade ou preço inválido';end if;
  sub:=sub+round(round((x->>'unit_price')::numeric,2)*round((x->>'quantity')::numeric,3),2);
 end loop;
 if typ not in ('fixed','percent') or dv<0 or (typ='percent' and dv>100) then raise exception 'Desconto inválido';end if;
 disc:=round(case when typ='percent' then sub*dv/100 else dv end,2);total_value:=sub-disc;
 if total_value<0 then raise exception 'Desconto excede subtotal';end if;
 select coalesce(sum(amount),0) into valid_charges from public.invoices where rental_id=rid and status='issued';
 select coalesce(sum(amount),0) into net_receipts from public.payment_entries where rental_id=rid;
 net_receipts:=net_receipts-coalesce((select sum(amount) from public.refunds where rental_id=rid),0);
 if greatest(valid_charges,net_receipts)>total_value then raise exception 'Regularize faturas e recebimentos antes de reduzir o total';end if;
 for x in select value from jsonb_array_elements(p_payload->'installments') loop
  if coalesce((x->>'amount')::numeric,0)<=0 then raise exception 'Parcela deve ser positiva';end if;
  plan:=plan+round((x->>'amount')::numeric,2);
 end loop;
 if plan<>total_value then raise exception 'A soma das parcelas deve ser igual ao total da locação';end if;
 -- Every issued installment must remain with identical identity, order, amount and due date.
 if exists(select 1 from public.installments i where i.rental_id=rid and exists(select 1 from public.invoices v where v.installment_id=i.id and v.status='issued')
 and not exists(select 1 from jsonb_array_elements(p_payload->'installments') with ordinality a(value,n)
 where nullif(a.value->>'id','')::uuid=i.id and a.n=i.position and round((a.value->>'amount')::numeric,2)=i.amount and nullif(a.value->>'due_date','')::date is not distinct from i.due_date))
 then raise exception 'Parcelas emitidas estão protegidas';end if;
 insert into public.rentals(id,customer_id,event_name,event_date,event_location,setup_at,teardown_at,notes,terms,discount_type,discount_value,subtotal,discount_amount,total)
 values(rid,nullif(p_payload->>'customer_id','')::uuid,coalesce(p_payload->>'event_name',''),nullif(p_payload->>'event_date','')::date,
 coalesce(p_payload->>'event_location',''),nullif(p_payload->>'setup_at','')::timestamptz,nullif(p_payload->>'teardown_at','')::timestamptz,
 coalesce(p_payload->>'notes',''),coalesce(p_payload->>'terms',''),typ,dv,sub,disc,total_value)
 on conflict(id) do update set customer_id=excluded.customer_id,event_name=excluded.event_name,event_date=excluded.event_date,event_location=excluded.event_location,
 setup_at=excluded.setup_at,teardown_at=excluded.teardown_at,notes=excluded.notes,terms=excluded.terms,discount_type=excluded.discount_type,
 discount_value=excluded.discount_value,subtotal=excluded.subtotal,discount_amount=excluded.discount_amount,total=excluded.total,version=public.rentals.version+1,updated_at=now();
 delete from public.rental_lines where rental_id=rid;
 for x in select value from jsonb_array_elements(p_payload->'lines') loop
  pos:=pos+1;
  insert into public.rental_lines(rental_id,catalog_item_id,position,description,kind,unit,unit_price,quantity)
  values(rid,nullif(x->>'catalog_item_id','')::uuid,pos,x->>'description',coalesce(x->>'kind','rental'),coalesce(x->>'unit','unidade'),(x->>'unit_price')::numeric,(x->>'quantity')::numeric);
 end loop;
 -- Keep every historical installment referenced by a cancelled document too; retire by moving position.
 select greatest(coalesce(max(position),0),1000000) into archive_offset from public.installments where rental_id=rid;
 update public.installments i set position=position+archive_offset where rental_id=rid and active and not exists(select 1 from public.invoices v where v.installment_id=i.id and v.status='issued');
 pos:=0;
 for x in select value from jsonb_array_elements(p_payload->'installments') loop
  pos:=pos+1;iid:=coalesce(nullif(x->>'id','')::uuid,gen_random_uuid());
  if exists(select 1 from public.installments where id=iid and rental_id<>rid) then raise exception 'Parcela pertence a outra locação';end if;
  insert into public.installments(id,rental_id,position,amount,due_date) values(iid,rid,pos,(x->>'amount')::numeric,nullif(x->>'due_date','')::date)
  on conflict(id) do update set position=excluded.position,amount=excluded.amount,due_date=excluded.due_date;
 end loop;
 delete from public.installments i where rental_id=rid and position>1000000 and not exists(select 1 from public.invoices v where v.installment_id=i.id);
 -- Historical-only installments excluded from current plan and API via active field (below).
 update public.installments set active=(position<1000000) where rental_id=rid;
 perform private.audit('rentals',rid,'save',to_jsonb(old_r),private.rental_data(rid));
 return private.rental_data(rid);
end $$;
create or replace function private.export_backup() returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb:=jsonb_build_object('format','paty-eventos-v1','exported_at',now());t text;data jsonb;
begin perform private.require_operator();
 lock table public.company_settings,public.categories,public.catalog_items,public.customers,public.rentals,public.rental_lines,public.installments,public.invoice_counter,public.invoices,public.payment_entries,public.refunds,public.audit_events in share mode;
 foreach t in array array['company_settings','categories','catalog_items','customers','rentals','rental_lines','installments','invoice_counter','invoices','payment_entries','refunds','audit_events'] loop
 execute format('select coalesce(jsonb_agg(to_jsonb(x)),''[]''::jsonb) from public.%I x',t) into data;result:=result||jsonb_build_object(t,data);
 end loop;return result;
end $$;
