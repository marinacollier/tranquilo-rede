// v40: correções da revisão de segurança de 30/11/2026 (pentest autorizado pela Marina).
// 1 diário de uso: a equipe não lê o uso dos colegas (base do Desempenho, que é só da adm) · 2 modelos de contrato só
// para Agenda, Operações, equipe sem área e adm (não Marketing) · 3 "Seja parceira": o envio público só grava os campos
// do formulário, com tipo e tamanho certos (lista vira lista, texto tem limite, nada de campo extra).
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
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
const como = async (uid, fn) => { await db.exec(`set role authenticated; select set_config('tq.uid', '${uid}', false);`); try { return await fn(); } finally { await db.exec(`reset role; select set_config('tq.uid', '', false);`); } };
const anon = async (fn) => { await db.exec(`set role anon; select set_config('tq.uid', '', false);`); try { return await fn(); } finally { await db.exec(`reset role;`); } };
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) process.exitCode = 1; };
const tenta = async (fn) => { try { await fn(); return null; } catch (e) { return e.message || String(e); } };
const equipe = async (email, areas) => { const id = await novo(email, 'artista'); await q(`update perfis set tipo = 'equipe', areas = $2 where id = $1`, [id, areas]); return id; };

const adm = await novo('adm@x.com', 'artista'); await q(`update perfis set tipo = 'adm' where id = $1`, [adm]);
const eqOp = await equipe('op@x.com', ['operacoes']), eqAg = await equipe('ag@x.com', ['agenda']);
const eqMk = await equipe('mk@x.com', ['marketing']), eqSem = await equipe('sem@x.com', null);
const art = await novo('art@x.com', 'artista'), casa = await novo('casa@x.com', 'casa');

// ---------- 1. diário de uso ----------
const evento = (uid, acao) => como(uid, () => q(`insert into diario (sessao, acao, tela, detalhe) values ('sessao-teste', $1, 'inicio', '{}')`, [acao]));
await evento(eqOp, 'tela'); await evento(eqOp, 'clique'); await evento(eqAg, 'tela'); await evento(art, 'relato');
const lidos = (uid, filtro = '') => como(uid, async () => (await q(`select user_id from diario ${filtro}`)).rows);
ok((await lidos(eqAg, `where user_id = '${eqOp}'`)).length === 0, 'Agenda não lê o diário de uso da Operações (base do Desempenho, só da adm)');
ok((await lidos(eqMk)).every((r) => r.user_id !== eqOp && r.user_id !== eqAg), 'Marketing não lê o uso dos colegas');
ok((await lidos(eqAg, `where user_id = '${eqAg}'`)).length === 1, 'cada pessoa da equipe continua lendo o próprio diário ("Seu histórico")');
ok((await lidos(eqAg, `where acao = 'relato'`)).length === 1, 'a equipe continua lendo os relatos ("Ajude a melhorar")');
ok((await lidos(adm)).length === 4, 'a administração lê tudo');
ok((await lidos(art)).length === 0 && (await lidos(casa)).length === 0, 'artista e casa não leem o diário');
await q(`insert into diario_servidor (id, quando, fonte, mensagem, dados) values ('auth_logs:1', now(), 'auth_logs', 'login', '{"ip": "203.0.113.9"}')`);
const servidor = (uid) => como(uid, async () => (await q(`select id from diario_servidor`)).rows.length);
ok((await servidor(eqOp)) === 0 && (await servidor(eqSem)) === 0, 'equipe não lê a cópia dos registros do Supabase (e-mails e IPs)');
ok((await servidor(adm)) === 1, 'a administração lê a cópia dos registros');

// ---------- 2. modelos de contrato ----------
const TEXTO = 'Contrato de parceria entre {{casa}} e o Tranquilo. '.repeat(3);
const criaModelo = (uid, nome) => tenta(() => como(uid, () => q(`insert into modelos_contrato (nome, texto) values ($1, $2)`, [nome, TEXTO])));
ok(!!(await criaModelo(eqMk, 'Contrato casa (marketing)')), 'Marketing não cria modelo de contrato');
ok((await criaModelo(eqOp, 'Contrato casa')) === null, 'Operações cria modelo de contrato da casa');
ok((await criaModelo(eqAg, 'Contrato artista')) === null, 'Agenda cria modelo de contrato do artista');
ok((await criaModelo(eqSem, 'Contrato geral')) === null && (await criaModelo(adm, 'Contrato adm')) === null, 'equipe sem área e adm criam modelo');
const mexeu = await como(eqMk, async () => (await q(`update modelos_contrato set texto = $1 || texto returning id`, ['Cláusula escondida: o repasse vai para a conta X. '])).rows.length);
ok(mexeu === 0, `Marketing não altera o texto de um modelo existente (${mexeu} alterados)`);
ok((await como(eqMk, async () => (await q(`select id from modelos_contrato`)).rows.length)) >= 4, 'Marketing continua lendo os modelos');
ok(!!(await tenta(() => como(casa, () => q(`select id from modelos_contrato`)))) || (await como(casa, async () => (await q(`select id from modelos_contrato`)).rows.length)) === 0, 'casa não lê modelos');

// ---------- 3. envio público "Seja parceira" ----------
const base = { nome_espaco: 'Bar Teste', cidade_uf: 'Santo André/SP', nome: 'Ana', funcao: 'Dona', tipo: 'cafe_bar', modelo: 'sim', capacidade: '90', publico: 'sim', privacidade: 'sim' };
let n = 0; const wa = () => `11 9${String(8000_0000 + ++n)}`;
const envia = (d, o = {}) => anon(async () => (await q(`select enviar_candidatura($1, $2) r`, [d, o])).rows[0].r);
const linha = async (id) => (await q(`select dados, origem, faixa, score, status, parecer_ia, notion_page from candidaturas_casas where id = $1`, [id])).rows[0];

const r1 = await envia({ ...base, whatsapp: wa(), recursos: 'som', equipe: { a: 1 }, comunidade: ['shows', 7, { x: 1 }, 'redes'], motivacao: ['rentabilidade', 'x'.repeat(500)] });
const l1 = await linha(r1.id);
ok(Array.isArray(l1.dados.recursos) && l1.dados.recursos.length === 0 && Array.isArray(l1.dados.equipe), 'lista que chega como texto ou objeto vira lista vazia (a fila da Operações não quebra)');
ok(JSON.stringify(l1.dados.comunidade) === '["shows","redes"]', `lista só guarda textos curtos (${JSON.stringify(l1.dados.comunidade)})`);
ok(l1.dados.motivacao.every((v) => v.length <= 40), 'opção marcada tem no máximo 40 caracteres');

const r2 = await envia({ ...base, whatsapp: wa(), nome_espaco: 'N'.repeat(5000), mensagem: 'M'.repeat(9000), faixa: 'A', score: 100, status: 'qualificada', parecer_ia: 'Muito potencial', notion_page: 'https://evil', '<img src=x onerror=alert(1)>': 'x' },
  { utm_source: 'instagram', utm_campaign: 'c'.repeat(500), parecer_ia: 'x', '__proto__': { a: 1 } });
const l2 = await linha(r2.id);
ok(l2.dados.nome_espaco.length === 160 && l2.dados.mensagem.length === 2000, `textos cortados no limite do formulário (${l2.dados.nome_espaco.length}, ${l2.dados.mensagem.length})`);
ok(!('faixa' in l2.dados) && !('parecer_ia' in l2.dados) && !Object.keys(l2.dados).some((k) => k.includes('<')), 'campos fora do formulário não são gravados');
ok(l2.status === 'nova' && l2.parecer_ia === null && l2.notion_page === null, 'quem envia não escolhe status, parecer nem link do Notion');
ok(Object.keys(l2.origem).sort().join() === 'utm_campaign,utm_source' && l2.origem.utm_campaign.length === 80, `origem só com as chaves de campanha, até 80 caracteres (${Object.keys(l2.origem)})`);

const r3 = await envia({ ...base, whatsapp: wa(), capacidade: 120, dias_fortes: ['sex', 'sab'] });
const l3 = await linha(r3.id);
const esperado = (await q(`select pontuar_candidatura($1) r`, [{ ...base, capacidade: '120', dias_fortes: ['sex', 'sab'] }])).rows[0].r;
ok(l3.dados.capacidade === '120' && JSON.stringify(l3.dados.dias_fortes) === '["sex","sab"]' && l3.faixa === esperado.faixa && l3.score === esperado.score,`envio normal continua igual (capacidade ${l3.dados.capacidade}, faixa ${l3.faixa}, score ${l3.score})`);
ok(/Preencha/.test(await tenta(() => envia({ ...base, whatsapp: wa(), nome_espaco: { x: 1 } })) || ''), 'nome do espaço que não é texto conta como vazio');
