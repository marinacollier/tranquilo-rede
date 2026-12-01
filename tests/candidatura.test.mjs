// "Seja uma casa parceira" (30/11/2026): a régua A/B/C do navegador (src/candidatura.js) é igual à do banco
// (pontuar_candidatura); o envio público funciona sem conta, valida, limita abuso e não deixa ninguém de fora ler a fila.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(readFileSync(new URL('../src/candidatura.js', import.meta.url), 'utf8'), ctx);
const C = ctx.window.TQCandidatura;
const db = new PGlite(); const q = (s, p) => db.query(s, p);
await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb, encrypted_password text default 'hash', email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('tq.uid', true), '')::uuid $$;
grant usage on schema auth to authenticated, anon; grant execute on function auth.uid() to authenticated, anon;`);
await db.exec(readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8'));
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) process.exitCode = 1; };
const tenta = async (fn) => { try { await fn(); return null; } catch (e) { return e.message; } };

const base = { nome_espaco: 'Café Teste', cidade_uf: 'Santo André/SP', nome: 'Ana', funcao: 'Dona', whatsapp: '11 98888-7777', email: 'Ana@Cafe.com', privacidade: 'sim' };
const casos = [
  { ...base, tipo: 'cafe_bar', capacidade: '90', modelo: 'sim', publico: 'sim', recursos: ['som', 'mobiliario', 'experiencia'], responsavel: 'proprietario', equipe: ['social'], frequencia: '4-7', antecedencia: '2m', implantacao: 'progressivo', comunidade: ['frequentadores', 'whatsapp', 'redes'] },
  { ...base, cidade_uf: 'Maringá/PR', tipo: 'eventos', capacidade: '400', modelo: 'desenvolver', publico: 'avaliar', recursos: ['nenhum'], responsavel: 'contratar', frequencia: '1-3', antecedencia: 'menos', implantacao: 'resultado', comunidade: ['nenhuma'] },
  { ...base, tipo: 'casa_shows', capacidade: '120', modelo: 'nao', publico: 'sim', frequencia: '8-11', antecedencia: '3m', implantacao: 'consolidada' },
  { ...base, tipo: 'cafe_bar', capacidade: '70', modelo: 'sim', publico: 'nao', frequencia: '4-7' },
  { ...base, cidade_uf: 'Florianópolis/SC', tipo: 'casa_shows', capacidade: '55', modelo: 'sim', publico: 'possivelmente', recursos: ['som', 'luz', 'forn_som'], responsavel: 'produtor', equipe: ['produtor', 'social'], frequencia: '12-18', antecedencia: '1m', implantacao: 'consolidada', comunidade: ['shows'] },
];
for (const [i, d] of casos.entries()) {
  const js = C.pontuar(d), sql = (await q(`select pontuar_candidatura($1) r`, [d])).rows[0].r;
  ok(js.score === sql.score && js.faixa === sql.faixa && js.naRede === sql.rede, `caso ${i + 1}: navegador e banco dão a mesma nota (${js.score} ${js.faixa} · banco ${sql.score} ${sql.faixa})`);
}
ok(C.pontuar(casos[0]).faixa === 'A' && C.pontuar(casos[1]).faixa === 'C', 'café engajado na rede = A; espaço grande sem estrutura = C');
ok(C.pontuar(casos[2]).faixa === 'C' && C.pontuar(casos[3]).faixa === 'C', 'eliminatórias: "não é o modelo" e "preciso de público maior" vão para C');
ok(C.faltando({ ...base, tipo: 'cafe_bar', modelo: 'nao' }).length === 0, 'quem não quer o modelo envia sem responder o resto');
ok(C.faltando({ ...base, email: '', tipo: 'cafe_bar', modelo: 'nao' }).includes('Seu e-mail') && C.faltando({ ...base, email: 'ana@', tipo: 'cafe_bar', modelo: 'nao' }).includes('E-mail válido'), 'e-mail é pedido e precisa ser válido');
ok(C.faltando({ ...base, tipo: 'cafe_bar', modelo: 'sim' }).includes('Capacidade em pé'), 'quem quer o modelo precisa da capacidade e do resto');

await db.exec(`set role anon`);
const r1 = (await q(`select enviar_candidatura($1, $2) r`, [casos[0], { utm_source: 'instagram', utm_campaign: 'sp' }])).rows[0].r;
ok(r1.ok === true && !('score' in r1), 'sem conta: envia e recebe só "recebido" (a nota fica para a equipe)');
ok(/WhatsApp/.test(await tenta(() => q(`select enviar_candidatura($1)`, [casos[0]])) || ''), 'mesmo WhatsApp em menos de 1 hora é recusado');
ok(/privacidade/.test(await tenta(() => q(`select enviar_candidatura($1)`, [{ ...casos[1], whatsapp: '21 97777-6666', privacidade: '' }])) || ''), 'sem aceitar o aviso de privacidade, não envia');
ok(/Preencha/.test(await tenta(() => q(`select enviar_candidatura($1)`, [{ privacidade: 'sim' }])) || ''), 'faltando o mínimo, não envia');
ok(!!(await tenta(() => q(`select * from candidaturas_casas`))), 'sem conta não lê a fila');
await db.exec(`reset role`);
const linha = (await q(`select faixa, score, origem, dados from candidaturas_casas`)).rows[0];
ok(linha.dados.email === 'ana@cafe.com', 'o e-mail é gravado em minúsculas, para o convite');
ok(linha.faixa === 'A' && linha.origem.utm_source === 'instagram', `gravou com nota e origem (${linha.score} ${linha.faixa}, ${linha.origem.utm_source})`);
