-- Executes against migrated database, all fixtures rolled back. No pgTAP dependency.
begin;
insert into auth.users(id) values('11111111-2222-4333-8444-555555555555');
insert into public.authorized_operators(user_id) values('11111111-2222-4333-8444-555555555555');
update public.invoice_counter set next_number=coalesce(next_number,1) where id=1;
select set_config('request.jwt.claim.sub','11111111-2222-4333-8444-555555555555',true);
select set_config('request.jwt.claims','{"sub":"11111111-2222-4333-8444-555555555555","role":"authenticated"}',true);
set local role authenticated;
create function pg_temp.check_true(p_ok boolean,p_label text) returns void language plpgsql as $$ begin if p_ok is distinct from true then raise exception 'TEST FAILED: %',p_label;end if;end $$;
create function pg_temp.expect_error(p_sql text,p_label text) returns void language plpgsql as $$
begin
 begin execute p_sql;exception when others then return;end;
 raise exception 'TEST FAILED (expected rejection): %',p_label;
end $$;
do $$
declare c uuid;r jsonb;i1 uuid;i2 uuid;v jsonb;v2 jsonb;pay jsonb;replacement jsonb;backup jsonb;req uuid:=gen_random_uuid();pid uuid;before_n bigint;
begin
 perform pg_temp.check_true(public.is_authorized_operator(),'explicit operator authorized');
 perform pg_temp.check_true(not has_table_privilege('authenticated','public.invoices','UPDATE'),'direct invoice edits denied');
 perform pg_temp.check_true(not has_table_privilege('authenticated','public.authorized_operators','INSERT'),'operator cannot authorize accounts');
 perform pg_temp.check_true(not has_function_privilege('anon','public.save_rental(jsonb)','EXECUTE'),'anonymous cannot call finance');
 update public.company_settings set name='Teste Paty',tax_id='12345678901',address='Rua teste, 10' where id=1;
 insert into public.customers(name,tax_id,address) values('Cliente de teste','99999999999','Rua cliente, 20') returning id into c;
 r:=public.save_rental(jsonb_build_object('customer_id',c,'event_name','Evento de teste','event_date','2026-11-01','discount_type','percent','discount_value',10,
 'lines',jsonb_build_array(jsonb_build_object('description','Cadeiras','kind','rental','unit','unidade','quantity',3,'unit_price',100)),
 'installments',jsonb_build_array(jsonb_build_object('amount',150,'due_date','2026-10-10'),jsonb_build_object('amount',120,'due_date','2026-10-20'))));
 perform pg_temp.check_true((r->>'total')::numeric=270,'discount is calculated in database');
 perform pg_temp.expect_error(format('select public.save_rental(%L::jsonb)',(r||jsonb_build_object('version',0,'lines',r->'rental_lines'))::text),'stale version rejects');
 r:=public.confirm_rental((r->>'id')::uuid);
 i1:=(r->'installments'->0->>'id')::uuid;i2:=(r->'installments'->1->>'id')::uuid;
 perform pg_temp.expect_error(format('select public.issue_invoice(%L::uuid,gen_random_uuid(),%s)',i1,(r->>'version')::integer-1),'stale preview cannot issue');
 perform pg_temp.expect_error(format('select public.save_rental(%L::jsonb)',(r||jsonb_build_object('lines',r->'rental_lines','installments',jsonb_build_array(jsonb_build_object('id',i1,'amount',135,'due_date','2026-10-10'),jsonb_build_object('id',i1,'amount',135,'due_date','2026-10-20'))))::text),'duplicate installment IDs rejected atomically');
 select next_number into before_n from public.invoice_counter where id=1;
 v:=public.issue_invoice(i1,req);v2:=public.issue_invoice(i1,req);
 perform pg_temp.check_true(v->>'id'=v2->>'id','invoice request idempotent');
 perform pg_temp.check_true((select next_number from public.invoice_counter where id=1)=before_n+1,'only one number consumed');
 perform pg_temp.check_true(v->'snapshot'->'rental'->>'total'='270.00','snapshot preserves total');
 perform pg_temp.expect_error(format('select public.save_rental(%L::jsonb)',jsonb_set(jsonb_set(r||jsonb_build_object('lines',r->'rental_lines'),'{installments,0,amount}','151'::jsonb),'{installments,1,amount}','119'::jsonb)::text),'issued installments cannot be edited');
 update public.customers set name='Novo nome' where id=c;
 perform pg_temp.check_true((select snapshot->'customer'->>'name' from public.invoices where id=(v->>'id')::uuid)='Cliente de teste','customer edits do not mutate invoice');
 req:=gen_random_uuid();pay:=public.record_payment((v->>'id')::uuid,100,'2026-10-07','PIX',req);
 perform pg_temp.check_true(public.record_payment((v->>'id')::uuid,100,'2026-10-07','PIX',req)->>'id'=pay->>'id','payment retry idempotent');
 perform pg_temp.expect_error(format('select public.record_payment(%L::uuid,51,%L::date,%L)',v->>'id','2026-10-07','PIX'),'overpayment denied');
 perform pg_temp.expect_error(format('select public.cancel_invoice(%L::uuid,%L)',v->>'id','Teste'),'cancel paid invoice denied');
 pay:=public.correct_payment((pay->>'id')::uuid,90,'Corrigir valor digitado');pid:=(pay->>'id')::uuid;
 perform pg_temp.check_true((select sum(amount) from public.payment_entries where invoice_id=(v->>'id')::uuid)=90,'correction preserves signed ledger');
 perform pg_temp.expect_error(format('select public.correct_payment(%L::uuid,80,%L)',(select id from public.payment_entries where invoice_id=(v->>'id')::uuid and kind='correction' limit 1),'Teste'),'negative ledger cannot be corrected');
 req:=gen_random_uuid();perform public.record_refund((v->>'id')::uuid,10,'2026-10-07','Devolução real',req);
 perform public.record_refund((v->>'id')::uuid,10,'2026-10-07','Devolução real',req);
 perform pg_temp.check_true((select sum(amount) from public.refunds where invoice_id=(v->>'id')::uuid)=10,'refund retry idempotent');
 perform pg_temp.expect_error(format('select public.record_refund(%L::uuid,81,%L::date,%L)',v->>'id','2026-10-07','Teste'),'refund exceeds net payment denied');
 req:=gen_random_uuid();replacement:=public.replace_invoice((v->>'id')::uuid,140,'2026-10-10','Substituir valor',req);
 perform pg_temp.check_true(public.replace_invoice((v->>'id')::uuid,140,'2026-10-10','Substituir valor',req)->>'id'=replacement->>'id','replacement retry idempotent');
 perform pg_temp.check_true((select status from public.invoices where id=(v->>'id')::uuid)='cancelled','replaced invoice cancelled');
 perform pg_temp.check_true((select sum(amount) from public.payment_entries where invoice_id=(v->>'id')::uuid)-(select sum(amount) from public.refunds where invoice_id=(v->>'id')::uuid)=0,'replacement removes source net receipt');
 perform pg_temp.check_true((select sum(amount) from public.payment_entries where invoice_id=(replacement->>'id')::uuid)=80,'replacement preserves net payment');
 perform pg_temp.check_true((select sum(amount) from public.installments where rental_id=(r->>'id')::uuid and active)=270,'replacement preserves plan total');
 perform pg_temp.expect_error(format('select public.cancel_rental(%L::uuid,%L)',r->>'id','Cliente desistiu'),'unsettled cancellation denied');
 backup:=public.export_backup();perform pg_temp.check_true(backup->>'format'='paty-eventos-v1' and jsonb_array_length(backup->'invoices')>=2,'backup includes document history');
 perform pg_temp.check_true((select count(*) from public.audit_events where entity='invoices' and entity_id=(v->>'id')::uuid)>=2,'issuance and replacement audited');
end $$;
reset role;
select set_config('request.jwt.claim.sub','11111111-2222-4333-8444-000000000000',true);
set local role authenticated;
do $$ begin
 perform pg_temp.check_true(not public.is_authorized_operator(),'unlisted account rejected');
 perform pg_temp.check_true((select count(*) from public.customers)=0,'RLS hides customers from unlisted account');
 perform pg_temp.expect_error('select public.export_backup()','unlisted account cannot export');
end $$;
rollback;
