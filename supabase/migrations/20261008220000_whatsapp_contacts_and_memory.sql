-- WhatsApp contact book and n8n Postgres Chat Memory.
-- Not public.customers: a chat contact is not a billing customer.
-- paty_memoria_agente matches @langchain PostgresChatMessageHistory
-- (id, session_id, message jsonb). The n8n node creates this shape if missing.

create table public.whatsapp_contacts (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique check (phone ~ '^\d{10,15}$'),
  push_name text not null default '' check (length(push_name) <= 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index whatsapp_contacts_phone_idx on public.whatsapp_contacts (phone);

create table public.paty_memoria_agente (
  id serial primary key,
  session_id varchar(255) not null,
  message jsonb not null
);

create index paty_memoria_agente_session_idx on public.paty_memoria_agente (session_id);

alter table public.whatsapp_contacts enable row level security;
alter table public.paty_memoria_agente enable row level security;

revoke all on public.whatsapp_contacts from anon, authenticated;
revoke all on public.paty_memoria_agente from anon, authenticated;
revoke all on sequence public.paty_memoria_agente_id_seq from anon, authenticated;
