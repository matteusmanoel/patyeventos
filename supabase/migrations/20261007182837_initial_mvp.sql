-- Paty Eventos: all finance writes are transactional APIs, never direct client DML.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;
create table public.authorized_operators (
 user_id uuid primary key references auth.users(id), created_at timestamptz not null default now()
);
create table public.company_settings (
 id smallint primary key default 1 check(id=1), name text not null default 'Paty Eventos',
 tax_id text not null default '', address text not null default '', phone text not null default '',
 email text not null default '', pix text not null default '', bank_details text not null default '',
 logo_url text not null default '/brand/paty-eventos-logo-original.png', terms text not null default '',
 updated_at timestamptz not null default now()
);
insert into public.company_settings(id,terms) values(1,'Este documento descreve os itens, serviços e valores propostos ou contratados para o evento identificado. O pagamento seguirá os valores e vencimentos apresentados. Local e horários de entrega, montagem e retirada serão combinados com a Paty Eventos. Alterações nos itens, serviços ou datas deverão ser confirmadas com a empresa e poderão atualizar os valores e o plano de pagamento.');
create table public.categories(id uuid primary key default gen_random_uuid(),name text not null unique check(length(trim(name))>0));
create table public.catalog_items (
 id uuid primary key default gen_random_uuid(), code text not null unique, name text not null check(length(trim(name))>0),
 original_name text not null default '', kind text not null check(kind in ('rental','service')),
 category_id uuid references public.categories(id), unit text not null default 'unidade',
 unit_price numeric(14,2) not null default 0 check(unit_price>=0), physical_quantity numeric(14,3) check(physical_quantity>=0),
 dimensions text, notes text not null default '', active boolean not null default true,
 review_flags jsonb not null default '[]', source jsonb, created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index catalog_category_idx on public.catalog_items(category_id);
create index catalog_name_idx on public.catalog_items(lower(name));
create table public.customers (
 id uuid primary key default gen_random_uuid(),name text not null check(length(trim(name))>0), tax_id text not null default '',
 tax_id_normalized text generated always as (regexp_replace(tax_id,'[^0-9]','','g')) stored,
 phone text not null default '',address text not null default '',notes text not null default '',active boolean not null default true,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create unique index customer_tax_unique on public.customers(tax_id_normalized) where tax_id_normalized<>'';
create index customer_name_idx on public.customers(lower(name));
create table public.rentals (
 id uuid primary key default gen_random_uuid(),customer_id uuid references public.customers(id),
 event_name text not null default '',event_date date,event_location text not null default '',setup_at timestamptz,teardown_at timestamptz,
 notes text not null default '',terms text not null default '',status text not null default 'draft' check(status in ('draft','confirmed','cancelled')),
 version integer not null default 1,subtotal numeric(14,2) not null default 0,discount_type text not null default 'fixed' check(discount_type in ('fixed','percent')),
 discount_value numeric(14,4) not null default 0 check(discount_value>=0),discount_amount numeric(14,2) not null default 0,
 total numeric(14,2) not null default 0 check(total>=0),confirmed_at timestamptz,cancelled_at timestamptz,cancellation_reason text,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index rentals_customer_idx on public.rentals(customer_id);
create index rentals_event_idx on public.rentals(event_date);
create table public.rental_lines (
 id uuid primary key default gen_random_uuid(),rental_id uuid not null references public.rentals(id),catalog_item_id uuid references public.catalog_items(id),
 position integer not null,description text not null check(length(trim(description))>0),kind text not null check(kind in ('rental','service')),unit text not null,
 unit_price numeric(14,2) not null check(unit_price>=0),quantity numeric(14,3) not null check(quantity>0),
 line_total numeric(14,2) generated always as(round(unit_price*quantity,2)) stored,
 check(unit not in ('unidade','un','un.','pacote') or quantity=trunc(quantity))
);
create index lines_rental_idx on public.rental_lines(rental_id);
create index lines_catalog_idx on public.rental_lines(catalog_item_id);
create table public.installments (
 id uuid primary key default gen_random_uuid(),rental_id uuid not null references public.rentals(id),position integer not null check(position>0),
 amount numeric(14,2) not null check(amount>0),due_date date,active boolean not null default true,created_at timestamptz not null default now(),unique(rental_id,position)
);
create index installments_rental_idx on public.installments(rental_id);
create table public.invoice_counter(id smallint primary key check(id=1),next_number bigint check(next_number>0));
insert into public.invoice_counter values(1,null);
create table public.invoices (
 id uuid primary key default gen_random_uuid(),rental_id uuid not null references public.rentals(id),installment_id uuid not null references public.installments(id),
 number bigint not null unique,amount numeric(14,2) not null check(amount>0),due_date date,
 status text not null default 'issued' check(status in ('issued','cancelled')), snapshot jsonb not null,request_id uuid not null unique,
 issued_at timestamptz not null default now(),cancelled_at timestamptz,cancellation_reason text,replaces_invoice_id uuid references public.invoices(id)
);
create unique index one_valid_invoice on public.invoices(installment_id) where status='issued';
create index invoices_rental_idx on public.invoices(rental_id);
create index invoices_replaces_idx on public.invoices(replaces_invoice_id);
create table public.payment_entries (
 id uuid primary key default gen_random_uuid(),invoice_id uuid not null references public.invoices(id),rental_id uuid not null references public.rentals(id),
 request_id uuid unique,amount numeric(14,2) not null check(amount<>0),kind text not null check(kind in ('payment','correction','transfer_in','transfer_out')),
 paid_on date not null,method text not null,reason text,parent_id uuid references public.payment_entries(id),
 created_at timestamptz not null default now(),created_by uuid references auth.users(id)
);
create index payments_invoice_idx on public.payment_entries(invoice_id);
create index payments_rental_idx on public.payment_entries(rental_id);
create index payments_parent_idx on public.payment_entries(parent_id);
create index payments_author_idx on public.payment_entries(created_by);
create table public.refunds (
 id uuid primary key default gen_random_uuid(),rental_id uuid not null references public.rentals(id),invoice_id uuid not null references public.invoices(id),
 request_id uuid unique,payment_entry_id uuid references public.payment_entries(id),amount numeric(14,2) not null check(amount>0),refunded_on date not null,reason text not null check(length(trim(reason))>0),
 created_at timestamptz not null default now(),created_by uuid references auth.users(id)
);
create index refunds_invoice_idx on public.refunds(invoice_id);
create index refunds_rental_idx on public.refunds(rental_id);
create index refunds_payment_idx on public.refunds(payment_entry_id);
create index refunds_author_idx on public.refunds(created_by);
create table public.audit_events (
 id uuid primary key default gen_random_uuid(),entity text not null,entity_id uuid,operation text not null,before_data jsonb,after_data jsonb,
 reason text,created_at timestamptz not null default now(),created_by uuid references auth.users(id)
);
create index audit_entity_idx on public.audit_events(entity,entity_id,created_at);
create index audit_author_idx on public.audit_events(created_by);
create function private.is_operator() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.authorized_operators where user_id=auth.uid());
$$;
create function private.require_operator() returns void language plpgsql security definer set search_path='' as $$
begin if not private.is_operator() then raise exception 'Acesso não autorizado' using errcode='42501'; end if; end $$;
create function private.audit(p_entity text,p_id uuid,p_operation text,p_before jsonb,p_after jsonb,p_reason text default null)
 returns void language sql security definer set search_path='' as $$
 insert into public.audit_events(entity,entity_id,operation,before_data,after_data,reason,created_by)
 values(p_entity,p_id,p_operation,p_before,p_after,p_reason,auth.uid());
$$;
create function private.audit_mutation() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' then new.updated_at:=now(); end if;
 perform private.audit(tg_table_name,case when tg_table_name='company_settings' then null else (to_jsonb(new)->>'id')::uuid end,tg_op,
 case when tg_op='UPDATE' then to_jsonb(old) else null end,to_jsonb(new));return new;
end $$;
create trigger audit_customers before insert or update on public.customers for each row execute function private.audit_mutation();
create trigger audit_catalog before insert or update on public.catalog_items for each row execute function private.audit_mutation();
create trigger audit_settings before insert or update on public.company_settings for each row execute function private.audit_mutation();
create function private.net_paid(p_invoice_id uuid) returns numeric language sql stable set search_path='' as $$
 select coalesce((select sum(amount) from public.payment_entries where invoice_id=p_invoice_id),0)-coalesce((select sum(amount) from public.refunds where invoice_id=p_invoice_id),0);
$$;
create function private.rental_data(p_id uuid) returns jsonb language sql stable set search_path='' as $$
 select to_jsonb(r)||jsonb_build_object('rental_lines',coalesce((select jsonb_agg(to_jsonb(l) order by position) from public.rental_lines l where rental_id=r.id),'[]'::jsonb),
 'installments',coalesce((select jsonb_agg(to_jsonb(i) order by position) from public.installments i where rental_id=r.id and active),'[]'::jsonb)) from public.rentals r where r.id=p_id;
$$;
create function private.save_rental(p_payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare rid uuid:=coalesce(nullif(p_payload->>'id','')::uuid,gen_random_uuid()); old_r public.rentals; x jsonb; iid uuid; pos integer:=0;
 sub numeric:=0; disc numeric; total_value numeric; plan numeric:=0; valid_charges numeric; net_receipts numeric; typ text:=coalesce(p_payload->>'discount_type','fixed'); dv numeric:=coalesce((p_payload->>'discount_value')::numeric,0);
begin
 perform private.require_operator();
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
 update public.installments i set position=position+1000000 where rental_id=rid and active and not exists(select 1 from public.invoices v where v.installment_id=i.id and v.status='issued');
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
create function private.confirm_rental(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.rentals;
begin perform private.require_operator();select * into strict r from public.rentals where id=p_id for update;
 if r.status='cancelled' then raise exception 'Locação cancelada';end if;
 if r.total<=0 or not exists(select 1 from public.rental_lines where rental_id=p_id) then raise exception 'Inclua itens e um total positivo';end if;
 update public.rentals set status='confirmed',confirmed_at=coalesce(confirmed_at,now()),version=version+1,updated_at=now() where id=p_id;
 perform private.audit('rentals',p_id,'confirm',to_jsonb(r),private.rental_data(p_id));return private.rental_data(p_id);
end $$;
create function private.issue_invoice(p_installment_id uuid,p_request_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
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
create function private.configure_invoice_counter(p_next_number bigint) returns void language plpgsql security definer set search_path='' as $$
begin perform private.require_operator();perform 1 from public.invoice_counter where id=1 for update;
 if p_next_number<=0 or p_next_number is null then raise exception 'Número deve ser positivo';end if;
 if exists(select 1 from public.invoices) or (select next_number from public.invoice_counter where id=1) is not null then raise exception 'Contador já configurado. Alteração somente pelo administrador técnico';end if;
 update public.invoice_counter set next_number=p_next_number where id=1;
 perform private.audit('invoice_counter',null,'configure',null,jsonb_build_object('next_number',p_next_number));
end $$;
create function private.record_payment(p_invoice_id uuid,p_amount numeric,p_date date,p_method text,p_request_id uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare v public.invoices;e public.payment_entries;
begin perform private.require_operator();select * into strict v from public.invoices where id=p_invoice_id;
 perform 1 from public.rentals where id=v.rental_id for update;select * into strict v from public.invoices where id=p_invoice_id;
 select * into e from public.payment_entries where request_id=p_request_id;
 if found then if e.invoice_id<>p_invoice_id then raise exception 'Solicitação já usada';end if;return to_jsonb(e);end if;
 if v.status<>'issued' then raise exception 'Fatura cancelada';end if;
 if p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2) or p_amount>v.amount-private.net_paid(v.id) then raise exception 'Valor deve ser positivo e não exceder o saldo';end if;
 if p_date is null or nullif(trim(p_method),'') is null then raise exception 'Informe data e forma de pagamento';end if;
 insert into public.payment_entries(request_id,invoice_id,rental_id,amount,kind,paid_on,method,created_by) values(p_request_id,v.id,v.rental_id,p_amount,'payment',p_date,p_method,auth.uid()) returning * into e;
 perform private.audit('payment_entries',e.id,'receive',null,to_jsonb(e));return to_jsonb(e);
end $$;
create function private.record_refund(p_invoice_id uuid,p_amount numeric,p_date date,p_reason text,p_request_id uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare v public.invoices;f public.refunds;
begin perform private.require_operator();select * into strict v from public.invoices where id=p_invoice_id;perform 1 from public.rentals where id=v.rental_id for update;
 select * into f from public.refunds where request_id=p_request_id;
 if found then if f.invoice_id<>p_invoice_id then raise exception 'Solicitação já usada';end if;return to_jsonb(f);end if;
 if p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2) or p_amount>private.net_paid(v.id) then raise exception 'Reembolso excede os recebimentos ainda não devolvidos';end if;
 if p_date is null or nullif(trim(p_reason),'') is null then raise exception 'Informe data e motivo';end if;
 insert into public.refunds(request_id,invoice_id,rental_id,amount,refunded_on,reason,created_by) values(p_request_id,v.id,v.rental_id,p_amount,p_date,p_reason,auth.uid()) returning * into f;
 perform private.audit('refunds',f.id,'refund',null,to_jsonb(f),p_reason);return to_jsonb(f);
end $$;
create function private.correct_payment(p_id uuid,p_amount numeric,p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$
declare e public.payment_entries;v public.invoices;n public.payment_entries;
begin perform private.require_operator();select * into strict e from public.payment_entries where id=p_id;
 perform 1 from public.rentals where id=e.rental_id for update;select * into strict v from public.invoices where id=e.invoice_id;
 if e.kind not in ('payment','transfer_in') or e.amount<=0 or exists(select 1 from public.payment_entries where parent_id=e.id) then raise exception 'Lançamento já corrigido ou transferido';end if;
 if v.status<>'issued' then raise exception 'Fatura cancelada';end if;
 if nullif(trim(p_reason),'') is null or p_amount is null or p_amount<0 or p_amount<>round(p_amount,2) then raise exception 'Informe valor válido e motivo';end if;
 if private.net_paid(v.id)-e.amount+p_amount<0 or private.net_paid(v.id)-e.amount+p_amount>v.amount then raise exception 'Correção incompatível com saldo ou reembolso';end if;
 insert into public.payment_entries(invoice_id,rental_id,amount,kind,paid_on,method,reason,parent_id,created_by)
 values(e.invoice_id,e.rental_id,-e.amount,'correction',e.paid_on,e.method,p_reason,e.id,auth.uid());
 if p_amount>0 then insert into public.payment_entries(invoice_id,rental_id,amount,kind,paid_on,method,reason,parent_id,created_by)
 values(e.invoice_id,e.rental_id,p_amount,'payment',e.paid_on,e.method,p_reason,e.id,auth.uid()) returning * into n;end if;
 perform private.audit('payment_entries',e.id,'correct',to_jsonb(e),to_jsonb(n),p_reason);return to_jsonb(n);
end $$;
create function private.transfer_payment(p_id uuid,p_target_invoice_id uuid,p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$
declare e public.payment_entries;v public.invoices;n public.payment_entries;
begin perform private.require_operator();select * into strict e from public.payment_entries where id=p_id;
 perform 1 from public.rentals where id=e.rental_id for update;select * into strict v from public.invoices where id=p_target_invoice_id;
 if e.invoice_id=v.id or e.rental_id<>v.rental_id or v.status<>'issued' then raise exception 'Transferência exige outra fatura válida da mesma locação';end if;
 if e.kind not in ('payment','transfer_in') or e.amount<=0 or exists(select 1 from public.payment_entries where parent_id=e.id) then raise exception 'Lançamento já corrigido ou transferido';end if;
 if nullif(trim(p_reason),'') is null then raise exception 'Informe motivo';end if;
 if e.amount>private.net_paid(e.invoice_id) or e.amount>v.amount-private.net_paid(v.id) then raise exception 'Transferência excede saldo';end if;
 insert into public.payment_entries(invoice_id,rental_id,amount,kind,paid_on,method,reason,parent_id,created_by)
 values(e.invoice_id,e.rental_id,-e.amount,'transfer_out',e.paid_on,e.method,p_reason,e.id,auth.uid());
 insert into public.payment_entries(invoice_id,rental_id,amount,kind,paid_on,method,reason,parent_id,created_by)
 values(v.id,e.rental_id,e.amount,'transfer_in',e.paid_on,e.method,p_reason,e.id,auth.uid()) returning * into n;
 perform private.audit('payment_entries',e.id,'transfer',to_jsonb(e),to_jsonb(n),p_reason);return to_jsonb(n);
end $$;
create function private.cancel_invoice(p_id uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare v public.invoices;
begin perform private.require_operator();select * into strict v from public.invoices where id=p_id;perform 1 from public.rentals where id=v.rental_id for update;
 if nullif(trim(p_reason),'') is null then raise exception 'Informe motivo';end if;
 if private.net_paid(p_id)<>0 then raise exception 'Regularize ou transfira recebimentos antes do cancelamento';end if;
 update public.invoices set status='cancelled',cancelled_at=now(),cancellation_reason=p_reason where id=p_id and status='issued';
 perform private.audit('invoices',p_id,'cancel',to_jsonb(v),(select to_jsonb(i) from public.invoices i where id=p_id),p_reason);
end $$;
create function private.replace_invoice(p_id uuid,p_amount numeric,p_due_date date,p_reason text,p_request_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare v public.invoices;n public.invoices;paid numeric;delta numeric;pending public.installments;current_i public.installments;issued_sum numeric;
begin
 perform private.require_operator();select * into strict v from public.invoices where id=p_id;perform 1 from public.rentals where id=v.rental_id for update;
 select * into n from public.invoices where request_id=p_request_id;
 if found then if n.replaces_invoice_id is distinct from p_id then raise exception 'Solicitação já usada';end if;return to_jsonb(n);end if;
 select * into strict v from public.invoices where id=p_id;
 if v.status<>'issued' or nullif(trim(p_reason),'') is null then raise exception 'Fatura inválida ou motivo ausente';end if;
 paid:=private.net_paid(v.id);
 if p_amount is null or p_amount<=0 or p_amount<>round(p_amount,2) or p_amount<paid or p_due_date is null then raise exception 'Valor deve cobrir os recebimentos; informe vencimento';end if;
 select * into strict current_i from public.installments where id=v.installment_id;
 delta:=p_amount-current_i.amount;
 select coalesce(sum(amount),0) into issued_sum from public.invoices where rental_id=v.rental_id and status='issued' and id<>v.id;
 if issued_sum+p_amount>(select total from public.rentals where id=v.rental_id) then raise exception 'Cobranças excedem o total contratado';end if;
 if delta<>0 then
  select i.* into pending from public.installments i where i.rental_id=v.rental_id and i.active and i.id<>v.installment_id
  and not exists(select 1 from public.invoices z where z.installment_id=i.id and z.status='issued') order by i.position desc limit 1;
  if pending.id is null then
   if delta>0 then raise exception 'Ajuste a locação e seu plano antes de aumentar a cobrança';end if;
   insert into public.installments(rental_id,position,amount,due_date) values(v.rental_id,(select max(position)+1 from public.installments where rental_id=v.rental_id and active),-delta,p_due_date);
  elsif pending.amount-delta>0 then update public.installments set amount=amount-delta where id=pending.id;
  else raise exception 'Reorganize as parcelas ainda não emitidas antes de substituir';end if;
 end if;
 -- Cancellation, replacement and transfer are one transaction, avoiding dependent dead ends.
 update public.invoices set status='cancelled',cancelled_at=now(),cancellation_reason=p_reason where id=v.id;
 update public.installments set amount=p_amount,due_date=p_due_date where id=v.installment_id;
 n:=jsonb_populate_record(null::public.invoices,private.issue_invoice(v.installment_id,p_request_id));
 update public.invoices set replaces_invoice_id=v.id where id=n.id returning * into n;
 if paid>0 then
  insert into public.payment_entries(invoice_id,rental_id,amount,kind,paid_on,method,reason,created_by)
  values(v.id,v.rental_id,-paid,'transfer_out',current_date,'Transferência na substituição',p_reason,auth.uid());
  insert into public.payment_entries(invoice_id,rental_id,amount,kind,paid_on,method,reason,created_by)
  values(n.id,v.rental_id,paid,'transfer_in',current_date,'Transferência na substituição',p_reason,auth.uid());
 end if;
 update public.rentals set version=version+1,updated_at=now() where id=v.rental_id;
 perform private.audit('invoices',v.id,'replace',to_jsonb(v),to_jsonb(n),p_reason);return to_jsonb(n);
end $$;
create function private.cancel_rental(p_id uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare r public.rentals;paid numeric;charges numeric;
begin perform private.require_operator();select * into strict r from public.rentals where id=p_id for update;
 if nullif(trim(p_reason),'') is null then raise exception 'Informe motivo';end if;
 select coalesce(sum(amount),0) into paid from public.payment_entries where rental_id=p_id;
 paid:=paid-coalesce((select sum(amount) from public.refunds where rental_id=p_id),0);
 select coalesce(sum(amount),0) into charges from public.invoices where rental_id=p_id and status='issued';
 -- Kept charges (e.g. manually agreed fee) must equal settled net receipts.
 if paid<>charges or exists(select 1 from public.invoices where rental_id=p_id and status='issued' and private.net_paid(id)<>amount) then
 raise exception 'Regularize cobranças e recebimentos. Cobranças mantidas devem estar quitadas';end if;
 update public.rentals set status='cancelled',cancelled_at=now(),cancellation_reason=p_reason,version=version+1,updated_at=now() where id=p_id;
 perform private.audit('rentals',p_id,'cancel',to_jsonb(r),private.rental_data(p_id),p_reason);
end $$;
create function private.export_backup() returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb:=jsonb_build_object('format','paty-eventos-v1','exported_at',now());t text;data jsonb;
begin perform private.require_operator();
 foreach t in array array['company_settings','categories','catalog_items','customers','rentals','rental_lines','installments','invoice_counter','invoices','payment_entries','refunds','audit_events'] loop
 execute format('select coalesce(jsonb_agg(to_jsonb(x)),''[]''::jsonb) from public.%I x',t) into data;result:=result||jsonb_build_object(t,data);
 end loop;return result;
end $$;
-- Public RPC entry points remain invoker; privileged implementations are in unexposed private schema.
create function public.is_authorized_operator() returns boolean language sql stable set search_path='' as $$ select private.is_operator(); $$;
create function public.save_rental(p_payload jsonb) returns jsonb language sql set search_path='' as $$ select private.save_rental(p_payload); $$;
create function public.get_rental(p_id uuid) returns jsonb language plpgsql set search_path='' as $$ begin perform private.require_operator();return private.rental_data(p_id);end $$;
create function public.confirm_rental(p_id uuid) returns jsonb language sql set search_path='' as $$ select private.confirm_rental(p_id); $$;
create function public.issue_invoice(p_installment_id uuid,p_request_id uuid) returns jsonb language sql set search_path='' as $$ select private.issue_invoice(p_installment_id,p_request_id); $$;
create function public.configure_invoice_counter(p_next_number bigint) returns void language sql set search_path='' as $$ select private.configure_invoice_counter(p_next_number); $$;
create function public.record_payment(p_invoice_id uuid,p_amount numeric,p_date date,p_method text,p_request_id uuid default null) returns jsonb language sql set search_path='' as $$ select private.record_payment(p_invoice_id,p_amount,p_date,p_method,p_request_id); $$;
create function public.correct_payment(p_id uuid,p_amount numeric,p_reason text) returns jsonb language sql set search_path='' as $$ select private.correct_payment(p_id,p_amount,p_reason); $$;
create function public.transfer_payment(p_id uuid,p_target_invoice_id uuid,p_reason text) returns jsonb language sql set search_path='' as $$ select private.transfer_payment(p_id,p_target_invoice_id,p_reason); $$;
create function public.record_refund(p_invoice_id uuid,p_amount numeric,p_date date,p_reason text,p_request_id uuid default null) returns jsonb language sql set search_path='' as $$ select private.record_refund(p_invoice_id,p_amount,p_date,p_reason,p_request_id); $$;
create function public.cancel_invoice(p_id uuid,p_reason text) returns void language sql set search_path='' as $$ select private.cancel_invoice(p_id,p_reason); $$;
create function public.replace_invoice(p_id uuid,p_amount numeric,p_due_date date,p_reason text,p_request_id uuid) returns jsonb language sql set search_path='' as $$ select private.replace_invoice(p_id,p_amount,p_due_date,p_reason,p_request_id); $$;
create function public.cancel_rental(p_id uuid,p_reason text) returns void language sql set search_path='' as $$ select private.cancel_rental(p_id,p_reason); $$;
create function public.export_backup() returns jsonb language sql set search_path='' as $$ select private.export_backup(); $$;
-- Explicit grants, RLS on every exposed table, no direct financial or audit writes.
do $$ declare t text;begin
 foreach t in array array['authorized_operators','company_settings','categories','catalog_items','customers','rentals','rental_lines','installments','invoice_counter','invoices','payment_entries','refunds','audit_events'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon, authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('create policy operator_read on public.%I for select to authenticated using ((select private.is_operator()))',t);
 end loop;
 foreach t in array array['company_settings','categories','catalog_items','customers'] loop
 execute format('grant insert, update on public.%I to authenticated',t);
 execute format('create policy operator_insert on public.%I for insert to authenticated with check ((select private.is_operator()))',t);
 execute format('create policy operator_update on public.%I for update to authenticated using ((select private.is_operator())) with check ((select private.is_operator()))',t);
 end loop;
end $$;
revoke all on all functions in schema private from public,anon,authenticated;
grant execute on function private.is_operator(),private.require_operator(),private.rental_data(uuid) to authenticated;
grant execute on function private.save_rental(jsonb),private.confirm_rental(uuid),private.issue_invoice(uuid,uuid),private.configure_invoice_counter(bigint),private.record_payment(uuid,numeric,date,text,uuid),private.correct_payment(uuid,numeric,text),private.transfer_payment(uuid,uuid,text),private.record_refund(uuid,numeric,date,text,uuid),private.cancel_invoice(uuid,text),private.replace_invoice(uuid,numeric,date,text,uuid),private.cancel_rental(uuid,text),private.export_backup() to authenticated;
do $$ declare f record;begin
 for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('is_authorized_operator','save_rental','get_rental','confirm_rental','issue_invoice','configure_invoice_counter','record_payment','correct_payment','transfer_payment','record_refund','cancel_invoice','replace_invoice','cancel_rental','export_backup') loop
 execute format('revoke all on function %s from public,anon,authenticated',f.sig);
 execute format('grant execute on function %s to authenticated',f.sig);
 end loop;
end $$;
