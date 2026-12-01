// Datas criadas no portal (v21): só a equipe cria e muda; a casa e as artistas da data veem; outras contas não.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
// Datas sempre no futuro (os dias passados são recusados pelo banco): os testes não vencem com o calendário.
const D1 = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10), D2 = new Date(Date.now() + 31 * 864e5).toISOString().slice(0, 10);
const db = new PGlite();
const q = (s, p) => db.query(s, p);
await db.exec(`
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb, encrypted_password text default 'hash', email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('tq.uid', true), '')::uuid $$;
grant usage on schema auth to authenticated, anon; grant execute on function auth.uid() to authenticated, anon;
`);
await db.exec(readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8'));
await db.exec(readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8')); // idempotente
const novo = async (email, tipo) => (await q(`insert into auth.users (email, raw_user_meta_data, email_confirmed_at) values ($1, $2, now()) returning id`, [email, { tipo, nome: email.split('@')[0] }])).rows[0].id;
const art = await novo('art@x.com', 'artista'), art2 = await novo('art2@x.com', 'artista'), casa = await novo('casa@x.com', 'casa'), casa2 = await novo('casa2@x.com', 'casa'), eq = await novo('eq@x.com', 'artista');
await q(`update perfis set tipo = 'equipe' where id = $1`, [eq]);
const como = async (uid, fn) => { await db.exec(`set role authenticated; select set_config('tq.uid', '${uid}', false);`); try { return await fn(); } finally { await db.exec(`reset role; select set_config('tq.uid', '', false);`); } };
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) process.exitCode = 1; };
const tenta = async (fn) => { try { await fn(); return null; } catch (e) { return e.message; } };
const cid = (await q(`insert into cadastros_casas (user_id, dados) values ($1, '{"nome":"Casa Um"}') returning id`, [casa])).rows[0].id;

let id;
await como(eq, async () => {
  id = (await q(`insert into datas_portal (dia, produto, casa_id, casa_nome, cidade, artistas) values ('${D1}', 'Descubra', $1, 'Casa Um', 'Recife/PE', $2) returning id, criado_por`,
    [cid, JSON.stringify([{ nome: 'Ana', user_id: art, ordem: 1 }, { nome: 'Banda sem conta', ordem: 2 }])])).rows[0].id;
  ok(!!id, 'equipe cria a data com casa e artistas');
  await q(`update datas_portal set abertura = '20:00' where id = $1`, [id]);
  ok((await q(`select abertura::text from datas_portal where id = $1`, [id])).rows[0].abertura === '20:00:00', 'equipe muda o horário');
  const tur = await q(`insert into datas_portal (dia, produto, casa_id, casa_nome, artistas) values ('${D2}', 'Turnê', null, 'Casa Dois', '[{"nome":"Ana"}]') returning id`);
  ok(!!tur.rows[0]?.id && /check|violates/i.test(await tenta(() => q(`update datas_portal set produto = 'Raiz' where id = $1`, [tur.rows[0].id])) || ''), 'v32: Turnê e Noite Tranquilo são formatos válidos; formato desconhecido não entra');
});
await como(casa, async () => { ok((await q(`select id from datas_portal`)).rows.length === 1, 'a casa da data vê a data'); });
await como(art, async () => { ok((await q(`select id from datas_portal`)).rows.length === 1, 'a artista da data vê a data'); });
await como(casa2, async () => { ok((await q(`select id from datas_portal`)).rows.length === 0, 'outra casa não vê'); });
await como(art2, async () => { ok((await q(`select id from datas_portal`)).rows.length === 0, 'outra artista não vê'); });
await como(art, async () => {
  ok(!!(await tenta(() => q(`insert into datas_portal (dia, produto, casa_nome) values ('${D2}', 'Descubra', 'X')`))), 'artista não cria data');
  await q(`update datas_portal set status = 'cancelada' where id = $1`, [id]);
});
ok((await q(`select status from datas_portal where id = $1`, [id])).rows[0].status === 'confirmada', 'artista não cancela a data');
await como(eq, async () => {
  ok(!!(await tenta(() => q(`insert into datas_portal (dia, produto, casa_nome) values ('${D2}', 'Show', 'X')`))), 'formato só Apresenta ou Descubra');
  ok(!!(await tenta(() => q(`insert into datas_portal (dia, produto, casa_nome, link_ingressos) values ('${D2}', 'Descubra', 'X', 'javascript:alert(1)')`))), 'link de ingressos só https');
  // contrato para a artista na data do portal
  await q(`insert into contratos (user_id, evento_id, titulo, texto) values ($1, $2, 'Contrato Ana', $3)`, [art, 'p:' + id, 'x'.repeat(60)]);
  ok((await q(`select count(*)::int n from contratos where evento_id = $1`, ['p:' + id])).rows[0].n === 1, 'equipe gera contrato ligado à data do portal');
});
ok((await q(`select count(*)::int n from auditoria where tabela = 'datas_portal'`)).rows[0].n >= 2, 'criar e mudar data fica no histórico de alterações');

// v22: áreas da equipe
const adm = await novo('adm2@x.com', 'artista'); await q(`update perfis set tipo = 'adm' where id = $1`, [adm]);
await como(eq, async () => { ok(!!(await tenta(() => q(`select definir_areas($1, array['agenda'])`, [eq]))), 'equipe não define as próprias áreas'); });
await como(adm, async () => { await q(`select definir_areas($1, array['agenda','marketing'])`, [eq]); });
ok(JSON.stringify((await q(`select areas from perfis where id = $1`, [eq])).rows[0].areas) === '["agenda","marketing"]', 'adm define as áreas da equipe');
ok(!!(await tenta(() => q(`update perfis set areas = array['financeiro'] where id = $1`, [eq]))), 'só áreas conhecidas');
// v22: a própria conta de equipe não muda as áreas direto na tabela; o convite aceito leva as áreas para a conta.
await como(eq, async () => { await tenta(() => q(`update perfis set areas = null where id = $1`, [eq])); });
ok(JSON.stringify((await q(`select areas from perfis where id = $1`, [eq])).rows[0].areas) === '["agenda","marketing"]', 'equipe não apaga as próprias áreas pela tabela');
const eq2 = await novo('eq2@x.com', 'artista');
await q(`update perfis set tipo = 'equipe' where id = $1`, [eq2]);
await q(`insert into convites (email, tipo, nome, areas) values ('eq2@x.com', 'equipe', 'Eq Dois', array['operacoes'])`);
await q(`update convites set aceito_em = now() where email = 'eq2@x.com'`);
ok(JSON.stringify((await q(`select areas from perfis where id = $1`, [eq2])).rows[0].areas) === '["operacoes"]', 'convite aceito leva a área para a conta de equipe');
// v24: disponibilidade do artista
await como(art, async () => { await q(`insert into disponibilidade_artista (dia, situacao) values ('${D1}', 'disponivel')`); });
await como(eq, async () => { ok((await q(`select user_id from disponibilidade_artista where dia = '${D1}'`)).rows.length === 1, 'equipe vê a disponibilidade da artista'); });
await como(art2, async () => {
  ok((await q(`select * from disponibilidade_artista`)).rows.length === 0, 'outra artista não vê a disponibilidade de ninguém');
  ok(!!(await tenta(() => q(`insert into disponibilidade_artista (user_id, dia, situacao) values ($1, '${D2}', 'disponivel')`, [art]))), 'artista não marca dia por outra');
});
await como(casa, async () => { ok(!!(await tenta(() => q(`insert into disponibilidade_artista (dia, situacao) values ('${D2}', 'disponivel')`))), 'casa não usa a disponibilidade de artista'); });
await como(art, async () => { ok(!!(await tenta(() => q(`insert into disponibilidade_artista (dia, situacao) values ('2020-01-01', 'disponivel')`))), 'artista não marca dia passado'); });
// v25: depois de enviada, a casa e a artista preenchem campos vazios; o que já tinha resposta não muda direto.
await db.exec(`set session_replication_role = replica`);   // só para montar o cenário: casa já habilitada
await q(`update cadastros_casas set status = 'habilitada', dados = '{"nome":"Casa Um","luz":"sim","cidade_uf":"Recife/PE","endereco":"Rua A, 1","dono_nome":"Dona Um","whatsapp":"81999990000","capacidade_sentado":80}' where id = $1`, [cid]);
await db.exec(`set session_replication_role = origin`);
await como(casa, async () => {
  await q(`update cadastros_casas set dados = dados || '{"som":"mesa 8 canais"}' where id = $1`, [cid]);
  ok(/Solicitar atualização/.test((await tenta(() => q(`update cadastros_casas set dados = dados || '{"luz":"nao"}' where id = $1`, [cid]))) || ''), 'casa enviada não muda o que já tinha resposta');
});
const dCasa = (await q(`select dados, status::text s from cadastros_casas where id = $1`, [cid])).rows[0];
ok(dCasa.dados.som === 'mesa 8 canais' && dCasa.dados.luz === 'sim' && dCasa.s === 'habilitada', 'casa habilitada preenche campo vazio e continua habilitada');
await q(`insert into inscricoes_artistas (user_id, dados, status) values ($1, '{"nome_artistico":"Ana","release":""}', 'em_curadoria') on conflict (user_id) do update set dados = excluded.dados, status = excluded.status`, [art]);
await como(art, async () => {
  await q(`update inscricoes_artistas set dados = dados || '{"release":"Texto novo de release"}' where user_id = $1`, [art]);
  // v41 (01/12/2026): sem curadoria no portal, o que já tinha resposta também muda direto.
  ok(!(await tenta(() => q(`update inscricoes_artistas set dados = dados || '{"generos":"MPB"}' where user_id = $1`, [art]))), 'artista muda o que já tinha resposta (v41: sem fila de aprovação)');
  ok(!!(await tenta(() => q(`update inscricoes_artistas set dados = dados || '{"x":"1"}', status = 'aprovada' where user_id = $1`, [art]))) || (await q(`select status::text s from inscricoes_artistas where user_id = $1`, [art])).rows[0].s === 'em_curadoria', 'preencher vazio não muda o status da inscrição');
});
const dArt = (await q(`select dados, status::text s from inscricoes_artistas where user_id = $1`, [art])).rows[0];
ok(dArt.dados.release === 'Texto novo de release' && dArt.dados.nome_artistico === 'Ana' && dArt.dados.generos === 'MPB' && dArt.s === 'em_curadoria', 'artista preenche e muda a ficha e o status antigo fica como estava');
// v26: Operações edita a Ficha da casa direto; Agenda e equipe sem área não.
const op = await novo('op@x.com', 'artista'); await q(`update perfis set tipo = 'equipe', areas = array['operacoes'] where id = $1`, [op]);
await como(op, async () => { await q(`update cadastros_casas set dados = dados || '{"palco":"pela operacoes"}' where id = $1`, [cid]); });
ok((await q(`select dados->>'palco' p from cadastros_casas where id = $1`, [cid])).rows[0].p === 'pela operacoes', 'Operações edita a Ficha da casa direto');
await como(eq, async () => { await q(`update cadastros_casas set dados = dados || '{"palco":"pela agenda"}' where id = $1`, [cid]); });
ok((await q(`select dados->>'palco' p from cadastros_casas where id = $1`, [cid])).rows[0].p === 'pela operacoes', 'Agenda/Marketing não editam a Ficha da casa');
// v27: dias fixos da semana. O dono da casa e a artista marcam; a equipe lê; ninguém marca pelos outros.
await q(`update perfis set vinculo_nome = 'Casa Um' where id = $1`, [casa]);
await como(casa, async () => { await q(`insert into disponibilidade_semanal (casa_ref, dias) values ('Casa Um', '{1,5,5}')`); });
ok(JSON.stringify((await q(`select dias from disponibilidade_semanal where casa_ref = 'Casa Um'`)).rows[0]?.dias) === '[1,5]', 'dono da casa marca os dias da semana (sem repetir)');
await como(art, async () => {
  await q(`insert into disponibilidade_semanal (user_id, dias) values ($1, '{0,6}')`, [art]);
  ok(!!(await tenta(() => q(`insert into disponibilidade_semanal (casa_ref, dias) values ('Casa Um', '{2}')`))), 'artista não marca pela casa');
  ok((await q(`select * from disponibilidade_semanal`)).rows.length === 1, 'artista vê só a própria semana');
});
await como(art2, async () => { ok(!!(await tenta(() => q(`insert into disponibilidade_semanal (user_id, dias) values ($1, '{3}')`, [art]))), 'artista não marca pela outra'); });
await como(casa2, async () => { ok((await q(`select * from disponibilidade_semanal`)).rows.length === 0, 'outra casa não vê'); });
await como(eq, async () => { ok((await q(`select * from disponibilidade_semanal`)).rows.length === 2, 'equipe vê a semana de todos'); });
ok(!!(await tenta(() => q(`insert into disponibilidade_semanal (user_id, dias) values ($1, '{7}')`, [art2]))), 'só dias de 0 a 6');
// v31: line-up com vários artistas, sem repetir, mínimo 1; tirar artista cancela o contrato dele que espera assinatura.
const art3 = await novo('art3@x.com', 'artista');
let lid;
await como(eq, async () => {
  lid = (await q(`insert into datas_portal (dia, produto, casa_id, casa_nome, artistas) values ('2026-12-27', 'Descubra', $1, 'Casa Um', $2) returning id`,
    [cid, JSON.stringify([{ nome: 'Ana', user_id: art, ordem: 1 }, { nome: 'Bia', user_id: art2, ordem: 2 }, { nome: 'Caio', user_id: art3, ordem: 3 }])])).rows[0].id;
  ok(!!lid, 'line-up com 3 artistas (padrão do Descubra)');
  ok(/duas vezes/.test(await tenta(() => q(`update datas_portal set artistas = artistas || '[{"nome":" ana "}]' where id = $1`, [lid])) || ''), 'mesmo nome duas vezes no line-up não salva');
  ok(/duas vezes/.test(await tenta(() => q(`update datas_portal set artistas = artistas || $2::jsonb where id = $1`, [lid, JSON.stringify([{ nome: 'Outro nome', user_id: art }])])) || ''), 'mesma conta duas vezes no line-up não salva');
  ok(/pelo menos 1/.test(await tenta(() => q(`update datas_portal set artistas = '[]' where id = $1`, [lid])) || ''), 'data confirmada sem artista não salva');
  ok(!(await tenta(() => q(`update datas_portal set artistas = artistas || '[{"nome":"Duda sem conta","ordem":4}]' where id = $1`, [lid]))), 'equipe adiciona um 4º artista');
  for (const [u, n] of [[art, 'Ana'], [art2, 'Bia'], [art3, 'Caio']]) await q(`insert into contratos (user_id, evento_id, titulo, texto) values ($1, $2, $3, $4)`, [u, 'p:' + lid, 'Contrato ' + n, 'x'.repeat(60)]);
  ok((await q(`select count(*)::int n from contratos where evento_id = $1`, ['p:' + lid])).rows[0].n === 3, 'um contrato para cada artista do line-up');
});
await como(art2, async () => { ok((await q(`select titulo from contratos where evento_id = $1`, ['p:' + lid])).rows.map((r) => r.titulo).join() === 'Contrato Bia', 'cada artista vê só o próprio contrato da data'); });
await q(`update contratos set conferido_em = now() where user_id = $1 and evento_id = $2`, [art3, 'p:' + lid]);
await como(eq, async () => {
  await q(`update datas_portal set artistas = $2 where id = $1`, [lid, JSON.stringify([{ nome: 'Ana', user_id: art, ordem: 1 }])]);
});
const st = Object.fromEntries((await q(`select user_id::text u, status from contratos where evento_id = $1`, ['p:' + lid])).rows.map((r) => [r.u, r.status]));
ok(st[art] === 'enviado' && st[art2] === 'cancelado', 'tirar a artista do line-up cancela o contrato dela que espera assinatura; quem fica não muda');
ok(st[art3] === 'enviado', 'contrato já conferido não é cancelado ao tirar a artista');
await como(art2, async () => { ok((await q(`select id from datas_portal where id = $1`, [lid])).rows.length === 0, 'quem saiu do line-up deixa de ver a data'); });
