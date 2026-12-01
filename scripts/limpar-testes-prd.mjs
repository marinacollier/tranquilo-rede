// Produção só com dados reais (pedido da Marina, 30/11/2026: "nada de teste em prd, apaga tudo").
// Roda à mão no GitHub Actions (workflow "Limpar testes da produção"):
//   MODO=ver     mostra o que seria apagado (tabela, campo, quantidade e o nome curto; nunca e-mail: o log é público).
//   MODO=apagar  apaga tudo isso numa transação só (ou vai tudo, ou nada).
// O que conta como teste: nome com "TESTE", "(teste)" ou "teste-e2e" nos campos de nome/título; inscrições do
// "Seja parceira" de teste; contas com e-mail de teste (.invalid, teste-e2e, casa.teste@, artista.teste@).
// Contas de demonstração (casa/artista com e-mail "+") também saem, com tudo o que foi criado para elas.
// Contas reais NUNCA são apagadas pelo nome: as que têm "teste" no nome só aparecem na lista, para a Marina decidir.
// Diários de uso e históricos (diario, diario_servidor, auditoria) ficam: são registro, não dado da operação.
import { readFile } from 'node:fs/promises';

const tok = process.env.SUPABASE_ACCESS_TOKEN, MODO = process.env.MODO || 'ver';
if (!tok) { console.error('::error::Falta SUPABASE_ACCESS_TOKEN.'); process.exit(1); }
if (!['ver', 'apagar'].includes(MODO)) { console.error('::error::MODO deve ser ver ou apagar.'); process.exit(1); }
const cfg = await readFile(new URL('../src/config.prd.js', import.meta.url), 'utf8');
const ref = cfg.match(/https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1];
const sql = async (q) => {
  const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, { method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: q }) });
  const t = await r.text();
  if (!r.ok) throw new Error(`SQL HTTP ${r.status}: ${t.replace(/[^\s@"']+@[^\s@"']+/g, '[e-mail]').slice(0, 300)}`);
  return JSON.parse(t);
};
const RE = String.raw`(\mTESTE\M|\(teste\)|teste-e2e)`;
const curto = (s) => String(s ?? '').replace(/[^\s@"']+@[^\s@"']+/g, '[e-mail]').replace(/\d{4,}/g, '…').slice(0, 50);
const FICAM = ['diario', 'diario_servidor', 'auditoria', 'perfis', 'admins_iniciais', 'chaves_internas', 'config_interna'];

// 1. Campos de nome/título em todas as tabelas da operação.
const cols = await sql(`select table_name t, column_name c from information_schema.columns
  where table_schema = 'public' and data_type in ('text', 'character varying')
    and column_name ~ '(^|_)(nome|titulo|nome_espaco|casa_nome|vinculo_nome|artista_nome|evento_nome)($|_)'
    and table_name not in (${FICAM.map((x) => `'${x}'`).join(',')})
    and table_name in (select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE')
  order by 1, 2`);
const alvos = [];
for (const { t, c } of cols) {
  const r = await sql(`select count(*)::int n, (array_agg(${c}))[1:3] ex from public.${t} where ${c} ~* '${RE}'`);
  if (r[0].n) alvos.push({ t, onde: `${c} ~* '${RE}'`, rot: `${t}.${c}`, n: r[0].n, ex: r[0].ex });
}
// Inscrições do "Seja parceira" de teste (nome do espaço ou origem de teste).
const cand = await sql(`select count(*)::int n, (array_agg(dados->>'nome_espaco'))[1:3] ex from public.candidaturas_casas
  where dados->>'nome_espaco' ~* '${RE}' or origem->>'utm_source' ~* '^teste'`);
if (cand[0].n) alvos.push({ t: 'candidaturas_casas', onde: `dados->>'nome_espaco' ~* '${RE}' or origem->>'utm_source' ~* '^teste'`, rot: 'candidaturas_casas (Seja parceira)', n: cand[0].n, ex: cand[0].ex });

// 2. Contas com e-mail de teste (apagadas) e contas com "teste" no nome (só listadas).
const CONTA_TESTE = `(u.email ~* '(\\.invalid$|teste-e2e|^casa\\.teste@|^artista\\.teste@|^verificacao-)')`;
const contas = await sql(`select count(*)::int n, array_agg(coalesce(p.tipo::text, '?')) tipos from auth.users u left join public.perfis p on p.id = u.id where ${CONTA_TESTE}`);
// 2b. Contas de DEMONSTRAÇÃO (01/12/2026): casa ou artista criada com e-mail apelido "+" (ex.: o demo-real de 18/11, Café
// Maritaka e Analu Sampaio com e-mails da Marina). Saem com a Ficha, a inscrição, a disponibilidade, a equipe da casa,
// os contratos e as datas criadas para elas. Contas reais de casas e artistas não usam e-mail com "+".
const DEMO = `(u.email like '%+%@%' and p.tipo in ('casa', 'artista'))`;
const demos = await sql(`select p.tipo, p.nome, (select count(*) from public.datas_portal d where d.casa_id in (select c.id from public.cadastros_casas c where c.user_id = p.id) or d.criado_por = p.id)::int datas,
  (select count(*) from public.contratos c where c.user_id = p.id)::int contratos from auth.users u join public.perfis p on p.id = u.id where ${DEMO}`);
const soNome = await sql(`select coalesce(p.tipo::text, '?') tipo, p.nome from public.perfis p join auth.users u on u.id = p.id where p.nome ~* '${RE}' and not ${CONTA_TESTE}`);

console.log(`Produção (${MODO === 'ver' ? 'só olhando' : 'APAGANDO'}):`);
for (const a of alvos) console.log(`- ${a.rot}: ${a.n} · ex.: ${(a.ex || []).map(curto).join(' | ')}`);
console.log(`- contas com e-mail de teste: ${contas[0].n}${contas[0].n ? ` (${[...new Set(contas[0].tipos)].join(', ')})` : ''}`);
for (const x of demos) console.log(`- conta de demonstração (e-mail com +): ${x.tipo} · ${curto(x.nome)} · ${x.datas} data(s) · ${x.contratos} contrato(s)`);
for (const x of soNome) console.log(`- ATENÇÃO conta com "teste" no nome (NÃO apago, decida): ${x.tipo} · ${curto(x.nome)}`);
if (!alvos.length && !contas[0].n && !demos.length) { console.log('Nada de teste na produção.'); process.exit(0); }
if (MODO === 'ver') { console.log('Para apagar, rode de novo com modo = apagar.'); process.exit(0); }

// 3. Apaga tudo numa transação.
const corpo = ['begin;', "select set_config('tq.sistema', '1', true);",
  ...alvos.map((a) => `delete from public.${a.t} where ${a.onde};`),
  `create temp table demo_ids on commit drop as select u.id, p.nome from auth.users u join public.perfis p on p.id = u.id where ${DEMO};`,
  'delete from public.contratos where user_id in (select id from demo_ids);',
  'delete from public.datas_portal where criado_por in (select id from demo_ids) or casa_id in (select c.id from public.cadastros_casas c where c.user_id in (select id from demo_ids));',
  'delete from public.disponibilidade_semanal where user_id in (select id from demo_ids) or casa_ref in (select nome from demo_ids);',
  'delete from public.equipe_casa where casa_ref in (select nome from demo_ids);',
  'delete from public.inscricoes_artistas where user_id in (select id from demo_ids);',
  'delete from public.cadastros_casas where user_id in (select id from demo_ids);',
  'delete from auth.users where id in (select id from demo_ids);',
  `delete from auth.users u where ${CONTA_TESTE};`, 'commit;'].join('\n');
try { await sql(corpo); } catch (e) { console.error(`::error::Nada foi apagado (a transação voltou): ${e.message}`); process.exit(1); }
const depois = await sql(`select (select count(*) from public.candidaturas_casas where dados->>'nome_espaco' ~* '${RE}' or origem->>'utm_source' ~* '^teste')::int cand,
  (select count(*) from auth.users u where ${CONTA_TESTE})::int contas,
  (select count(*) from auth.users u join public.perfis p on p.id = u.id where ${DEMO})::int demos`);
console.log(`OK apagado. Restam: inscrições de teste ${depois[0].cand}, contas de teste ${depois[0].contas}, contas de demonstração ${depois[0].demos}.`);
