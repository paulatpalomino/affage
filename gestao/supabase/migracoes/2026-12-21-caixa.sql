-- Affage · Gestão — atualização de 21/12/2026: saldo de caixa
-- Cole no SQL Editor do Supabase e clique em Run (uma vez basta; repetir não estraga nada).

create table if not exists public.caixa (
  id          bigint generated always as identity primary key,
  data        date not null default current_date,
  tipo        text not null check (tipo in ('Contagem', 'Aporte', 'Retirada')),
  valor       numeric(12,2) not null check (valor >= 0),
  descricao   text,
  criado_por  text default public.email_atual(),
  criado_em   timestamptz not null default now()
);

grant select, insert, delete on public.caixa to authenticated;
revoke all on public.caixa from anon;
alter table public.caixa enable row level security;

drop policy if exists caixa_ler on public.caixa;
create policy caixa_ler on public.caixa for select to authenticated using (public.eh_membro());
drop policy if exists caixa_lancar on public.caixa;
create policy caixa_lancar on public.caixa for insert to authenticated with check (public.eh_membro());
drop policy if exists caixa_excluir on public.caixa;
create policy caixa_excluir on public.caixa for delete to authenticated using (public.eh_membro());
