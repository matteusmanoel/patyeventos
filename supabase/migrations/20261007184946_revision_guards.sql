create or replace function private.save_rental(p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare rid uuid:=coalesce(nullif(p_payload->>'id','')::uuid,gen_random_uuid()); old_r public.rentals; x jsonb; iid uuid; pos integer:=0;
 before_document jsonb;archive_offset bigint; sub numeric:=0; disc numeric; total_value numeric; plan numeric:=0; valid_charges numeric; net_receipts numeric; typ text:=coalesce(p_payload->>'discount_type','fixed'); dv numeric:=coalesce((p_payload->>'discount_value')::numeric,0);
begin
 perform private.require_operator();
 perform pg_advisory_xact_lock(hashtextextended(rid::text,0));
 select * into old_r from public.rentals where id=rid for update;
 if found then
  before_document:=private.rental_data(rid);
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
 if (select coalesce(sum(amount),0) from public.installments where rental_id=rid and active)<>total_value then raise exception 'Parcelas duplicadas ou plano inválido';end if;
 perform private.audit('rentals',rid,'save',before_document,private.rental_data(rid));
 return private.rental_data(rid);
end $$;
drop function public.issue_invoice(uuid,uuid);
drop function private.issue_invoice(uuid,uuid);
create function private.issue_invoice(p_installment_id uuid,p_request_id uuid,p_expected_version integer default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare i public.installments;r public.rentals;c public.customers;co public.company_settings;v public.invoices;n bigint;doc jsonb;
begin
 perform private.require_operator();
 select * into v from public.invoices where request_id=p_request_id;
 if found then if v.installment_id<>p_installment_id then raise exception 'Solicitação já utilizada em outra parcela';end if; return to_jsonb(v);end if;
 select * into strict i from public.installments where id=p_installment_id;
 select * into strict r from public.rentals where id=i.rental_id for update;
 -- Recheck after serialization: protects concurrent repeated requests and double clicks.
 select * into v from public.invoices where request_id=p_request_id;
 if found then if v.installment_id<>p_installment_id then raise exception 'Solicitação já utilizada';end if;return to_jsonb(v);end if;
 select * into strict i from public.installments where id=p_installment_id;
 if p_expected_version is not null and p_expected_version<>r.version then raise exception 'A locação foi alterada. Atualize a prévia antes de emitir' using errcode='40001';end if;
 if not i.active or r.status<>'confirmed' then raise exception 'Confirme a locação antes de emitir';end if;
 select * into v from public.invoices where installment_id=i.id and status='issued';
 if found then return to_jsonb(v);end if;
 select * into c from public.customers where id=r.customer_id;
 if c.id is null or trim(c.name)='' or length(c.tax_id_normalized) not in (11,14) or trim(c.address)='' then raise exception 'Complete nome, CPF/CNPJ e endereço do cliente';end if;
 if trim(r.event_name)='' or r.event_date is null then raise exception 'Informe nome e data do evento';end if;
 if i.due_date is null then raise exception 'Informe o vencimento da parcela';end if;
 if (select coalesce(sum(amount),0) from public.installments where rental_id=r.id and active)<>r.total then raise exception 'Plano de parcelas inválido';end if;
 select * into strict co from public.company_settings where id=1;
 if trim(co.name)='' or trim(co.address)='' or trim(co.tax_id)='' then raise exception 'Complete nome, CPF/CNPJ e endereço da empresa nas configurações';end if;
 select next_number into n from public.invoice_counter where id=1 for update;
 if n is null then raise exception 'O administrador deve configurar o próximo número de fatura';end if;
 doc:=jsonb_build_object('company',to_jsonb(co),'customer',to_jsonb(c),'rental',to_jsonb(r),
 'lines',(select jsonb_agg(to_jsonb(l) order by position) from public.rental_lines l where rental_id=r.id),
 'installment',jsonb_build_object('position',i.position,'count',(select count(*) from public.installments where rental_id=r.id and active),'amount',i.amount,'due_date',i.due_date));
 insert into public.invoices(rental_id,installment_id,number,amount,due_date,snapshot,request_id) values(r.id,i.id,n,i.amount,i.due_date,doc,p_request_id) returning * into v;
 update public.invoice_counter set next_number=n+1 where id=1;
 perform private.audit('invoices',v.id,'issue',null,to_jsonb(v));return to_jsonb(v);
end $$;
create function public.issue_invoice(p_installment_id uuid,p_request_id uuid,p_expected_version integer default null) returns jsonb language sql set search_path='' as $$ select private.issue_invoice(p_installment_id,p_request_id,p_expected_version); $$;
revoke all on function public.issue_invoice(uuid,uuid,integer),private.issue_invoice(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.issue_invoice(uuid,uuid,integer),private.issue_invoice(uuid,uuid,integer) to authenticated;
