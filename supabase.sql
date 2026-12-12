-- =====================================================================
--  Colégio Santa Maria Gaspar — base de dados online (Supabase)
--  Como usar: Supabase → SQL Editor → New query → colar TUDO → Run.
--  ANTES de correr, troque o e-mail na secção 1 pelo e-mail da conta
--  do colégio (a mesma que vai criar em Authentication → Users).
--  Pode correr o script outra vez sem perder dados.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- 1) Contas da escola autorizadas (computadores do colégio)
-- ---------------------------------------------------------------------
create table if not exists public.contas_escola (email text primary key);
alter table public.contas_escola enable row level security;

insert into public.contas_escola (email) values ('EMAIL-DA-CRECHE@exemplo.com')   -- <<< TROCAR
on conflict do nothing;

create or replace function public.e_escola() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.contas_escola where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

-- ---------------------------------------------------------------------
-- 2) Todos os dados do colégio: uma linha por registo
-- ---------------------------------------------------------------------
create table if not exists public.registos (
  colecao       text        not null,
  id            text        not null,
  dados         jsonb       not null default '{}'::jsonb,
  apagado       boolean     not null default false,
  atualizado_em timestamptz not null default clock_timestamp(),
  primary key (colecao, id)
);
create index if not exists registos_atualizado_idx on public.registos (atualizado_em);
create index if not exists registos_crianca_idx on public.registos (colecao, (dados ->> 'criancaId'));

create or replace function public._registos_carimbo() returns trigger
language plpgsql as $$ begin new.atualizado_em := clock_timestamp(); return new; end $$;
drop trigger if exists registos_carimbo on public.registos;
create trigger registos_carimbo before insert or update on public.registos
  for each row execute function public._registos_carimbo();

alter table public.registos enable row level security;
drop policy if exists escola_tudo on public.registos;
create policy escola_tudo on public.registos for all to authenticated
  using (public.e_escola()) with check (public.e_escola());
-- Os pais (e qualquer pessoa sem conta) NÃO têm acesso direto à tabela.
-- Só conseguem usar as funções pais_* abaixo, que devolvem apenas os dados dos seus filhos.

-- ---------------------------------------------------------------------
-- 3) Sessões e proteção contra tentativas de PIN
-- ---------------------------------------------------------------------
create table if not exists public.sessoes_pais (
  token     uuid primary key default gen_random_uuid(),
  telefone  text not null,
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default now() + interval '90 days'
);
create table if not exists public.tentativas_pais (
  telefone      text primary key,
  falhas        int not null default 0,
  bloqueado_ate timestamptz
);
alter table public.sessoes_pais enable row level security;
alter table public.tentativas_pais enable row level security;

-- ---------------------------------------------------------------------
-- 4) Funções da app dos pais
-- ---------------------------------------------------------------------
create or replace function public._pais_hash(p_tel text, p_pin text) returns text
language sql immutable set search_path = public, extensions as $$
  select encode(extensions.digest(p_tel || ':' || p_pin, 'sha256'), 'hex');
$$;

create or replace function public._pais_acesso(p_tel text) returns jsonb
language sql stable security definer set search_path = public as $$
  select dados from public.registos
   where colecao = 'acessosPais' and not apagado and dados ->> 'telefone' = p_tel limit 1;
$$;

-- PIN em vigor: o mais recente entre o definido pela escola e o mudado pelo pai
create or replace function public._pais_pin(p_tel text) returns text
language plpgsql stable security definer set search_path = public as $$
declare a jsonb := public._pais_acesso(p_tel); p jsonb;
begin
  select dados into p from public.registos where colecao = 'pinsPais' and id = p_tel and not apagado;
  if p is not null and coalesce(p ->> 'definidoEm', '') > coalesce(a ->> 'pinDefinidoEm', '') then return p ->> 'pinHash'; end if;
  return a ->> 'pinHash';
end $$;

create or replace function public._pais_sessao(p_token uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_tel text; a jsonb;
begin
  select telefone into v_tel from public.sessoes_pais where token = p_token and expira_em > now();
  if v_tel is null then raise exception 'SESSAO_EXPIRADA'; end if;
  a := public._pais_acesso(v_tel);
  if a is null or coalesce((a ->> 'ativo')::boolean, true) = false then raise exception 'SESSAO_EXPIRADA'; end if;
  return v_tel;
end $$;

create or replace function public._pais_filhos(p_tel text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(public._pais_acesso(p_tel) -> 'criancaIds', '[]'::jsonb);
$$;

create or replace function public.pais_entrar(p_telefone text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_tel text := right(regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g'), 9);
        a jsonb; t record; v_token uuid;
begin
  select * into t from public.tentativas_pais where telefone = v_tel;
  if t.bloqueado_ate is not null and t.bloqueado_ate > now() then
    return jsonb_build_object('erro', 'Demasiadas tentativas. Tente de novo daqui a 15 minutos.');
  end if;
  a := public._pais_acesso(v_tel);
  if a is null or coalesce((a ->> 'ativo')::boolean, true) = false
     or public._pais_pin(v_tel) is distinct from public._pais_hash(v_tel, coalesce(p_pin, '')) then
    insert into public.tentativas_pais (telefone, falhas) values (v_tel, 1)
      on conflict (telefone) do update set falhas = tentativas_pais.falhas + 1,
        bloqueado_ate = case when tentativas_pais.falhas + 1 >= 5 then now() + interval '15 minutes' else null end;
    return jsonb_build_object('erro', 'Telefone ou PIN incorretos.');
  end if;
  delete from public.tentativas_pais where telefone = v_tel;
  delete from public.sessoes_pais where expira_em < now();
  insert into public.sessoes_pais (telefone) values (v_tel) returning token into v_token;
  return jsonb_build_object('token', v_token, 'nome', a ->> 'nome');
end $$;

create or replace function public.pais_sair(p_token uuid) returns jsonb
language sql security definer set search_path = public as $$
  delete from public.sessoes_pais where token = p_token returning jsonb_build_object('ok', true);
$$;

create or replace function public.pais_dados(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_tel text := public._pais_sessao(p_token); v_ids jsonb := public._pais_filhos(v_tel); a jsonb := public._pais_acesso(v_tel);
begin
  return jsonb_build_object(
    'encarregado', jsonb_build_object('nome', a ->> 'nome', 'telefone', v_tel),
    'escola', (select jsonb_build_object('nome', dados ->> 'nome', 'telefone', dados ->> 'telefone', 'whatsapp', dados ->> 'whatsapp',
                 'morada', dados ->> 'morada', 'moeda', dados ->> 'moeda', 'iban', dados ->> 'iban', 'indicativo', dados ->> 'indicativo')
               from public.registos where colecao = 'config' and id = 'config'),
    'criancas', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nome', dados ->> 'nome', 'turma', dados ->> 'turma',
                 'dataNasc', dados ->> 'dataNasc', 'cartao', dados -> 'cartao' ->> 'codigo', 'alergias', dados -> 'saude' ->> 'alergias',
                 'transporte', coalesce((dados -> 'transporte' ->> 'usa')::boolean, false),
                 'saude', coalesce(dados -> 'saude', '{}'::jsonb), 'seguro', coalesce(dados -> 'seguro', '{}'::jsonb),
                 'autorizados', coalesce(dados ->> 'autorizados', ''), 'foto', coalesce(dados ->> 'foto', ''),
                 'autorizaSite', dados -> 'autorizaSite') order by dados ->> 'nome')
               from public.registos where colecao = 'criancas' and not apagado and v_ids ? id), '[]'::jsonb),
    'cobrancas', coalesce((select jsonb_agg(dados order by dados ->> 'vencimento' desc) from public.registos
               where colecao = 'cobrancas' and not apagado and v_ids ? (dados ->> 'criancaId')
                 and coalesce((dados ->> 'anulada')::boolean, false) = false), '[]'::jsonb),
    'faturas', coalesce((select jsonb_agg(d order by d ->> 'data' desc) from (select dados d from public.registos
               where colecao = 'faturas' and not apagado and v_ids ? (dados ->> 'criancaId') order by dados ->> 'data' desc limit 60) s), '[]'::jsonb),
    'movimentos', coalesce((select jsonb_agg(d order by d ->> 'data' desc, d ->> 'hora' desc) from (select dados d from public.registos
               where colecao = 'movimentosCarteira' and not apagado and v_ids ? (dados ->> 'criancaId')) s), '[]'::jsonb),
    'presencas', coalesce((select jsonb_agg(d order by d ->> 'data' desc) from (select dados d from public.registos
               where colecao = 'presencas' and not apagado and v_ids ? (dados ->> 'criancaId') order by dados ->> 'data' desc limit 90) s), '[]'::jsonb),
    'notificacoes', coalesce((select jsonb_agg(d order by d ->> 'data' desc, d ->> 'hora' desc) from (select dados d from public.registos
               where colecao = 'notificacoes' and not apagado and v_ids ? (dados ->> 'criancaId') order by dados ->> 'data' desc, dados ->> 'hora' desc limit 150) s), '[]'::jsonb),
    'preferencias', coalesce((select jsonb_object_agg(id, dados) from public.registos
               where colecao = 'preferenciasPais' and not apagado and v_ids ? id), '{}'::jsonb),
    'eventos', coalesce((select jsonb_agg(dados order by dados ->> 'data') from public.registos
               where colecao = 'eventos' and not apagado and dados ->> 'data' >= to_char(current_date - 60, 'YYYY-MM-DD')), '[]'::jsonb),
    'pedidos', coalesce((select jsonb_agg(d order by d ->> 'data' desc, d ->> 'hora' desc) from (select dados d from public.registos
               where colecao = 'pedidosPerfil' and not apagado and v_ids ? (dados ->> 'criancaId') order by dados ->> 'data' desc limit 30) s), '[]'::jsonb),
    'respostas', coalesce((select jsonb_agg(dados) from public.registos
               where colecao = 'respostasEventos' and not apagado and v_ids ? (dados ->> 'criancaId')), '[]'::jsonb),
    'ementa', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'data', dados ->> 'data', 'refeicao', dados ->> 'refeicao', 'prato', dados ->> 'prato',
                 'descricao', dados ->> 'descricao', 'preco', (dados ->> 'preco')::numeric, 'disponivel', coalesce((dados ->> 'disponivel')::boolean, true),
                 'alergenios', coalesce(dados -> 'alergenios', '[]'::jsonb)) order by dados ->> 'data', dados ->> 'ordem')
               from public.registos where colecao = 'ementa' and not apagado
                 and dados ->> 'data' between to_char(current_date - 1, 'YYYY-MM-DD') and to_char(current_date + 14, 'YYYY-MM-DD')), '[]'::jsonb),
    'academico', (select jsonb_build_object(
        'anoLetivo', c.dados ->> 'anoLetivo', 'trimestre', coalesce((c.dados ->> 'trimestreAtual')::int, 1), 'escalas', c.dados -> 'escalas',
        'turmas', coalesce((select jsonb_agg(jsonb_build_object('nome', t.dados ->> 'nome', 'classe', t.dados ->> 'classe')) from public.registos t
                 where t.colecao = 'turmas' and not t.apagado and t.dados ->> 'anoLetivo' = c.dados ->> 'anoLetivo' and t.dados ->> 'nome' in (select k.dados ->> 'turma' from public.registos k where k.colecao = 'criancas' and not k.apagado and v_ids ? k.id)), '[]'::jsonb),
        'disciplinas', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'nome', d.dados ->> 'nome', 'classes', coalesce(d.dados -> 'classes', '[]'::jsonb),
                 'ordem', coalesce((d.dados ->> 'ordem')::numeric, 0))) from public.registos d
                 where d.colecao = 'disciplinas' and not d.apagado and coalesce((d.dados ->> 'ativa')::boolean, true)), '[]'::jsonb),
        'provas', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'turma', p.dados ->> 'turma', 'disciplinaId', p.dados ->> 'disciplinaId',
                 'trimestre', (p.dados ->> 'trimestre')::int, 'tipo', p.dados ->> 'tipo', 'data', p.dados ->> 'data', 'titulo', coalesce(p.dados ->> 'titulo', ''),
                 'anoLetivo', p.dados ->> 'anoLetivo')) from public.registos p
                 where p.colecao = 'provas' and not p.apagado and p.dados ->> 'anoLetivo' = c.dados ->> 'anoLetivo' and p.dados ->> 'turma' in (select k.dados ->> 'turma' from public.registos k where k.colecao = 'criancas' and not k.apagado and v_ids ? k.id)), '[]'::jsonb),
        'notas', coalesce((select jsonb_agg(jsonb_build_object('provaId', n.dados ->> 'provaId', 'criancaId', n.dados ->> 'criancaId', 'valor', (n.dados ->> 'valor')::numeric))
                 from public.registos n where n.colecao = 'notasProvas' and not n.apagado and v_ids ? (n.dados ->> 'criancaId')), '[]'::jsonb))
      from public.registos c where c.colecao = 'config' and c.id = 'config'),
    'produtos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nome', dados ->> 'nome', 'categoria', dados ->> 'categoria',
                 'precoVenda', (dados ->> 'precoVenda')::numeric, 'descricao', dados ->> 'descricao', 'alergenios', coalesce(dados -> 'alergenios', '[]'::jsonb),
                 'disponivel', coalesce((dados ->> 'controlaStock')::boolean, true) = false or coalesce((dados ->> 'quantidade')::numeric, 0) > 0) order by dados ->> 'categoria', dados ->> 'nome')
               from public.registos where colecao = 'produtos' and not apagado and coalesce((dados ->> 'venda')::boolean, false)
                 and coalesce((dados ->> 'precoVenda')::numeric, 0) > 0), '[]'::jsonb)
  );
end $$;

create or replace function public._pais_verificar_filho(p_tel text, p_crianca text) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public._pais_filhos(p_tel) ? p_crianca) then raise exception 'SEM_PERMISSAO'; end if;
end $$;

create or replace function public._pais_preferencias(p_crianca text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select dados from public.registos where colecao = 'preferenciasPais' and id = p_crianca and not apagado),
                  jsonb_build_object('id', p_crianca, 'bloqueados', '[]'::jsonb, 'limiteDiario', 0));
$$;

create or replace function public.pais_bloquear(p_token uuid, p_crianca text, p_produto text, p_bloquear boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_tel text := public._pais_sessao(p_token); d jsonb; arr jsonb;
begin
  perform public._pais_verificar_filho(v_tel, p_crianca);
  d := public._pais_preferencias(p_crianca);
  select coalesce(jsonb_agg(x), '[]'::jsonb) into arr
    from jsonb_array_elements_text(coalesce(d -> 'bloqueados', '[]'::jsonb)) x where x <> p_produto;
  if p_bloquear then arr := arr || to_jsonb(p_produto); end if;
  d := jsonb_set(d, '{bloqueados}', arr);
  insert into public.registos (colecao, id, dados, apagado) values ('preferenciasPais', p_crianca, d, false)
    on conflict (colecao, id) do update set dados = excluded.dados, apagado = false;
  return d;
end $$;

create or replace function public.pais_limite(p_token uuid, p_crianca text, p_valor numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_tel text := public._pais_sessao(p_token); d jsonb;
begin
  perform public._pais_verificar_filho(v_tel, p_crianca);
  d := jsonb_set(public._pais_preferencias(p_crianca), '{limiteDiario}', to_jsonb(greatest(coalesce(p_valor, 0), 0)));
  insert into public.registos (colecao, id, dados, apagado) values ('preferenciasPais', p_crianca, d, false)
    on conflict (colecao, id) do update set dados = excluded.dados, apagado = false;
  return d;
end $$;

create or replace function public.pais_marcar_lidas(p_token uuid, p_ids text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_tel text := public._pais_sessao(p_token); v_ids jsonb := public._pais_filhos(v_tel); n int;
begin
  update public.registos set dados = jsonb_set(dados, '{lida}', 'true'::jsonb)
   where colecao = 'notificacoes' and id = any(p_ids) and v_ids ? (dados ->> 'criancaId')
     and coalesce((dados ->> 'lida')::boolean, false) = false;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'marcadas', n);
end $$;

create or replace function public.pais_responder_evento(p_token uuid, p_evento text, p_crianca text, p_resposta text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_tel text := public._pais_sessao(p_token); d jsonb;
begin
  perform public._pais_verificar_filho(v_tel, p_crianca);
  if p_resposta not in ('Vai', 'Não vai') then raise exception 'RESPOSTA_INVALIDA'; end if;
  d := jsonb_build_object('id', p_evento || '_' || p_crianca, 'eventoId', p_evento, 'criancaId', p_crianca, 'resposta', p_resposta,
                          'data', to_char(current_date, 'YYYY-MM-DD'), 'por', public._pais_acesso(v_tel) ->> 'nome');
  insert into public.registos (colecao, id, dados, apagado) values ('respostasEventos', d ->> 'id', d, false)
    on conflict (colecao, id) do update set dados = excluded.dados, apagado = false;
  return d;
end $$;

create or replace function public.pais_mudar_pin(p_token uuid, p_atual text, p_novo text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_tel text := public._pais_sessao(p_token);
begin
  if public._pais_pin(v_tel) is distinct from public._pais_hash(v_tel, coalesce(p_atual, '')) then
    return jsonb_build_object('erro', 'O PIN atual está errado.');
  end if;
  if p_novo !~ '^\d{6}$' then return jsonb_build_object('erro', 'O novo PIN deve ter 6 números.'); end if;
  insert into public.registos (colecao, id, dados, apagado) values ('pinsPais', v_tel,
    jsonb_build_object('id', v_tel, 'telefone', v_tel, 'pinHash', public._pais_hash(v_tel, p_novo),
                       'definidoEm', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')), false)
    on conflict (colecao, id) do update set dados = excluded.dados, apagado = false;
  return jsonb_build_object('ok', true);
end $$;

-- Os pais atualizam a ficha do filho (saúde, seguro, autorizados a recolher).
-- Fica um pedido: saúde e seguro são aplicados sozinhos pelo sistema da escola;
-- os autorizados a recolher só depois de a secretaria confirmar.
create or replace function public.pais_atualizar_perfil(p_token uuid, p_crianca text, p_tipo text, p_dados jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_tel text := public._pais_sessao(p_token); d jsonb; v_agora timestamp := now() at time zone 'Africa/Luanda';
begin
  perform public._pais_verificar_filho(v_tel, p_crianca);
  if p_tipo not in ('saude', 'seguro', 'autorizados', 'foto', 'site') then raise exception 'TIPO_INVALIDO'; end if;
  if p_dados is null or length(p_dados::text) > (case when p_tipo = 'foto' then 80000 else 6000 end) then raise exception 'DADOS_INVALIDOS'; end if;
  if p_tipo = 'foto' and coalesce(p_dados ->> 'foto', '') !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$' then raise exception 'FOTO_INVALIDA'; end if;
  d := jsonb_build_object('id', gen_random_uuid()::text, 'criancaId', p_crianca, 'tipo', p_tipo, 'dados', p_dados,
         'por', public._pais_acesso(v_tel) ->> 'nome', 'telefone', v_tel,
         'data', to_char(v_agora, 'YYYY-MM-DD'), 'hora', to_char(v_agora, 'HH24:MI'), 'estado', 'Pendente');
  insert into public.registos (colecao, id, dados, apagado) values ('pedidosPerfil', d ->> 'id', d, false);
  return d;
end $$;

-- ---------------------------------------------------------------------
-- 5) Site público do colégio
--    site_dados: só o conteúdo marcado como publicado (sem dados de alunos).
--    site_mensagem: sugestões e reclamações do site entram na caixa de reclamações.
-- ---------------------------------------------------------------------
create table if not exists public.site_envios (id bigserial primary key, telefone text, criado_em timestamptz not null default now());
alter table public.site_envios enable row level security;

create or replace function public.site_dados() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'escola', (select jsonb_build_object('nome', dados ->> 'nome', 'telefone', dados ->> 'telefone', 'whatsapp', dados ->> 'whatsapp',
                 'email', dados ->> 'email', 'morada', dados ->> 'morada', 'indicativo', dados ->> 'indicativo')
               from public.registos where colecao = 'config' and id = 'config'),
    'site', (select dados from public.registos where colecao = 'siteConteudo' and id = 'site-config' and not apagado),
    'itens', coalesce((select jsonb_agg(dados - 'autorizado' - 'criancaId' order by dados ->> 'tipo', coalesce(dados ->> 'ordem', '0'), dados ->> 'data' desc)
               from public.registos where colecao = 'siteConteudo' and id <> 'site-config' and not apagado
                 and coalesce((dados ->> 'publicado')::boolean, false)), '[]'::jsonb),
    'eventos', coalesce((select jsonb_agg(jsonb_build_object('titulo', dados ->> 'titulo', 'tipo', dados ->> 'tipo', 'data', dados ->> 'data',
                 'horaInicio', dados ->> 'horaInicio', 'local', dados ->> 'local') order by dados ->> 'data')
               from public.registos where colecao = 'eventos' and not apagado and coalesce((dados ->> 'noSite')::boolean, false)
                 and dados ->> 'data' >= to_char(current_date, 'YYYY-MM-DD')), '[]'::jsonb));
$$;

create or replace function public.site_mensagem(p_tipo text, p_nome text, p_telefone text, p_assunto text, p_texto text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_tel text := left(regexp_replace(coalesce(p_telefone, ''), '[^0-9+ ]', '', 'g'), 20); d jsonb; v_agora timestamp := now() at time zone 'Africa/Luanda';
begin
  if p_tipo not in ('Sugestão', 'Reclamação') then return jsonb_build_object('erro', 'Tipo inválido.'); end if;
  if length(trim(coalesce(p_nome, ''))) < 2 or length(trim(coalesce(p_texto, ''))) < 5 then return jsonb_build_object('erro', 'Escreva o seu nome e a mensagem.'); end if;
  -- limites contra abusos: 3 mensagens por telefone por hora e 60 por hora no total
  if (select count(*) from public.site_envios where criado_em > now() - interval '1 hour') >= 60
     or (v_tel <> '' and (select count(*) from public.site_envios where telefone = v_tel and criado_em > now() - interval '1 hour') >= 3) then
    return jsonb_build_object('erro', 'Recebemos muitas mensagens. Tente mais tarde ou ligue-nos.');
  end if;
  insert into public.site_envios (telefone) values (v_tel);
  d := jsonb_build_object('id', 'site_' || gen_random_uuid()::text, 'data', to_char(v_agora, 'YYYY-MM-DD'), 'encarregado', left(trim(p_nome), 100),
         'telefone', v_tel, 'canal', 'Site', 'tipoMensagem', p_tipo, 'assunto', left(coalesce(nullif(trim(p_assunto), ''), p_tipo), 150),
         'descricao', left(trim(p_texto), 2000), 'estado', 'Aberta', 'resposta', '');
  insert into public.registos (colecao, id, dados, apagado) values ('reclamacoes', d ->> 'id', d, false);
  return jsonb_build_object('ok', true);
end $$;

-- Fotos da galeria e das novidades (pasta pública "site" no Storage do Supabase)
do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public) values ('site', 'site', true) on conflict (id) do nothing;
    execute 'drop policy if exists site_escola_insere on storage.objects';
    execute 'drop policy if exists site_escola_altera on storage.objects';
    execute 'drop policy if exists site_escola_apaga on storage.objects';
    execute 'create policy site_escola_insere on storage.objects for insert to authenticated with check (bucket_id = ''site'' and public.e_escola())';
    execute 'create policy site_escola_altera on storage.objects for update to authenticated using (bucket_id = ''site'' and public.e_escola())';
    execute 'create policy site_escola_apaga on storage.objects for delete to authenticated using (bucket_id = ''site'' and public.e_escola())';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 6) Permissões: os pais (anon) só podem chamar as funções pais_*
-- ---------------------------------------------------------------------
revoke all on public.registos, public.sessoes_pais, public.tentativas_pais, public.contas_escola, public.site_envios from anon;
revoke execute on all functions in schema public from public, anon;
grant execute on function public.e_escola() to authenticated;
grant execute on function public.pais_entrar(text, text), public.pais_sair(uuid), public.pais_dados(uuid),
  public.pais_bloquear(uuid, text, text, boolean), public.pais_limite(uuid, text, numeric),
  public.pais_marcar_lidas(uuid, text[]), public.pais_responder_evento(uuid, text, text, text),
  public.pais_mudar_pin(uuid, text, text), public.pais_atualizar_perfil(uuid, text, text, jsonb),
  public.site_dados(), public.site_mensagem(text, text, text, text, text) to anon, authenticated;
grant select, insert, update, delete on public.registos to authenticated;
