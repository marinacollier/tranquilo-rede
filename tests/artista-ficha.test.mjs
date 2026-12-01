// v41: área do artista sem curadoria e sem aprovação (decisão da Marina com a Isa, 01/12/2026).
// 1 a ficha muda a qualquer momento e não volta para fila · 2 dados sensíveis só para o artista, a Agenda e a adm
// 3 acesso na Ingresse marcado pela Agenda e lido pelo artista · 4 encerrada continua travada.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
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
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) process.exitCode = 1; };
const tenta = async (fn) => { try { await fn(); return null; } catch (e) { return e.message || String(e); } };
const um = async (s, p) => (await q(s, p)).rows[0];
const equipe = async (email, areas) => { const id = await novo(email, 'artista'); await q(`update perfis set tipo = 'equipe', areas = $2 where id = $1`, [id, areas]); return id; };

const adm = await novo('adm@teste.invalid', 'artista'); await q(`update perfis set tipo = 'adm' where id = $1`, [adm]);
const ag = await equipe('ag@teste.invalid', ['agenda']), op = await equipe('op@teste.invalid', ['operacoes']), mk = await equipe('mk@teste.invalid', ['marketing']), sem = await equipe('sem@teste.invalid', null);
const art = await novo('art@teste.invalid', 'artista'), outra = await novo('outra@teste.invalid', 'artista');

// ---------- 1. ficha sem fila de aprovação ----------
const PUB = { nome_artistico: 'Ana Teste', integrantes: '2', instrumentos: '2', vozes: '1', ingresse_emails: 'ana@teste.invalid' };
await como(art, () => q(`insert into inscricoes_artistas (user_id, dados, status) values ($1, $2, 'aprovada')`, [art, { ...PUB, ct_documento: '111.444.777-35', pg_pix: 'pix-ana' }]));
let i = await um(`select status::text s, dados from inscricoes_artistas where user_id = $1`, [art]);
ok(i.s === 'rascunho', `artista não se autoaprova (status ${i.s})`);
ok(!('ct_documento' in i.dados) && !('pg_pix' in i.dados) && i.dados.nome_artistico === 'Ana Teste', 'CPF e Pix não ficam na ficha que toda a equipe lê');
await como(art, () => q(`update inscricoes_artistas set status = 'em_curadoria' where user_id = $1`, [art]));
await como(ag, () => q(`update inscricoes_artistas set status = 'aprovada' where user_id = $1`, [art]));
ok(!(await tenta(() => como(art, () => q(`update inscricoes_artistas set dados = dados || '{"nome_artistico":"Ana Nova","vozes":"2"}' where user_id = $1`, [art])))), 'ficha já enviada (e aprovada) muda direto, sem pedir ajuste');
i = await um(`select status::text s, dados->>'nome_artistico' n from inscricoes_artistas where user_id = $1`, [art]);
ok(i.s === 'aprovada' && i.n === 'Ana Nova', `mudança na ficha não volta para fila de aprovação (status ${i.s})`);
await como(outra, () => q(`insert into inscricoes_artistas (user_id, dados, status) values ($1, '{"nome_artistico":"Bia"}', 'rascunho')`, [outra]));
await como(outra, () => q(`update inscricoes_artistas set status = 'em_curadoria' where user_id = $1`, [outra]));
ok(!(await tenta(() => como(outra, () => q(`update inscricoes_artistas set dados = '{"nome_artistico":"Bia Nova"}' where user_id = $1`, [outra])))), 'ficha "com a curadoria" (status antigo) também muda direto');
await como(outra, () => q(`update inscricoes_artistas set status = 'aprovada' where user_id = $1`, [outra]));
ok((await um(`select status::text s from inscricoes_artistas where user_id = $1`, [outra])).s === 'em_curadoria', 'artista continua sem mudar o próprio status');

// ---------- 2. dados sensíveis ----------
const SENS = { ct_documento: '111.444.777-35', ct_endereco: 'Rua A, 1', ct_cep: '01001-000', repr_cpf: '529.982.247-25', repr_rg: '12.345.678-9', pg_titular: 'Ana Teste', pg_pix: 'pix-ana', viajantes_docs: [{ cpf: '111.444.777-35', rg: '1', nascimento: '01/01/1990' }], estranho: 'nao-guarda' };
await como(art, () => q(`insert into artistas_sensiveis (user_id, dados) values ($1, $2)`, [art, SENS]));
const s0 = await um(`select dados from artistas_sensiveis where user_id = $1`, [art]);
ok(s0.dados.pg_pix === 'pix-ana' && s0.dados.viajantes_docs?.[0]?.rg === '1' && !('estranho' in s0.dados), 'guarda só as chaves sensíveis conhecidas');
ok((await como(art, () => q(`select * from artistas_sensiveis`))).rows.length === 1, 'artista lê os próprios dados sensíveis');
ok((await como(outra, () => q(`select * from artistas_sensiveis`))).rows.length === 0, 'outro artista não lê');
ok((await como(ag, () => q(`select * from artistas_sensiveis`))).rows.length === 1, 'Agenda lê (contrato e logística)');
ok((await como(adm, () => q(`select * from artistas_sensiveis`))).rows.length === 1, 'administração lê');
ok((await como(sem, () => q(`select * from artistas_sensiveis`))).rows.length === 1, 'equipe sem área marcada lê (vê tudo, como antes)');
ok((await como(op, () => q(`select * from artistas_sensiveis`))).rows.length === 0, 'Operações não lê CPF/RG/banco');
ok((await como(mk, () => q(`select * from artistas_sensiveis`))).rows.length === 0, 'Marketing não lê CPF/RG/banco');
ok((await como(op, () => q(`select dados from inscricoes_artistas where user_id = $1`, [art]))).rows.length === 1, 'Operações lê a ficha (handoff), sem os sensíveis');
ok((await como(mk, () => q(`select dados from inscricoes_artistas where user_id = $1`, [art]))).rows.length === 1, 'Marketing lê a ficha (handoff), sem os sensíveis');
await como(ag, () => q(`update artistas_sensiveis set dados = '{"pg_pix":"desvio"}' where user_id = $1`, [art]));
ok((await um(`select dados->>'pg_pix' p from artistas_sensiveis where user_id = $1`, [art])).p === 'pix-ana', 'equipe não troca o Pix do artista');
ok(!!(await tenta(() => como(outra, () => q(`insert into artistas_sensiveis (user_id, dados) values ($1, '{}')`, [art])))), 'ninguém cria dados sensíveis em nome de outro');
ok(!!(await tenta(() => como(op, () => q(`insert into artistas_sensiveis (user_id, dados) values ($1, '{}')`, [op])))), 'conta da equipe não cria ficha sensível');
ok(!!(await tenta(() => como(art, () => q(`delete from artistas_sensiveis where user_id = $1`, [art])))) || (await um(`select count(*)::int n from artistas_sensiveis`)).n === 1, 'ninguém apaga os dados sensíveis');
await como(art, () => q(`update artistas_sensiveis set dados = dados || '{"pg_pix":"pix-novo"}' where user_id = $1`, [art]));
ok((await um(`select dados->>'pg_pix' p from artistas_sensiveis where user_id = $1`, [art])).p === 'pix-novo', 'artista atualiza o Pix');
await como(adm, () => q(`update inscricoes_artistas set dados = dados || '{"pg_banco":"Banco X"}' where user_id = $1`, [art]));
ok(!('pg_banco' in (await um(`select dados from inscricoes_artistas where user_id = $1`, [art])).dados), 'nem a adm grava dado bancário na ficha aberta');

// ---------- 3. Ingresse ----------
ok(!!(await tenta(() => como(art, () => q(`update inscricoes_artistas set ingresse_acesso = '{"emails":["ana@teste.invalid"]}' where user_id = $1`, [art])))) === false
  && (await um(`select ingresse_acesso from inscricoes_artistas where user_id = $1`, [art])).ingresse_acesso === null, 'artista não marca sozinho que já tem acesso na Ingresse');
ok(/Agenda/.test(await tenta(() => como(mk, () => q(`update inscricoes_artistas set ingresse_acesso = '{"emails":["ana@teste.invalid"]}' where user_id = $1`, [art]))) || ''), 'Marketing não marca o acesso na Ingresse');
ok(/Agenda/.test(await tenta(() => como(op, () => q(`update inscricoes_artistas set ingresse_acesso = '{"emails":["ana@teste.invalid"]}' where user_id = $1`, [art]))) || ''), 'Operações não marca o acesso na Ingresse');
await como(ag, () => q(`update inscricoes_artistas set ingresse_acesso = '{"emails":["ANA@teste.invalid"],"por":"forjado"}' where user_id = $1`, [art]));
const ia = (await como(art, () => q(`select ingresse_acesso from inscricoes_artistas where user_id = $1`, [art]))).rows[0].ingresse_acesso;
ok(ia?.emails?.[0] === 'ana@teste.invalid' && ia.por === ag && !!ia.em, 'Agenda marca o acesso (quem e quando ficam do banco) e o artista lê');
ok((await um(`select dados->>'nome_artistico' n from inscricoes_artistas where user_id = $1`, [art])).n === 'Ana Nova', 'marcar a Ingresse não mexe na ficha');
await como(art, () => q(`update inscricoes_artistas set dados = dados || '{"ingresse_emails":"ana@teste.invalid, bia@teste.invalid"}' where user_id = $1`, [art]));
ok((await um(`select ingresse_acesso->'emails'->>0 e from inscricoes_artistas where user_id = $1`, [art])).e === 'ana@teste.invalid', 'artista muda os e-mails sem apagar o que a equipe já liberou');

// ---------- 4. encerrada ----------
await como(ag, () => q(`update inscricoes_artistas set status = 'encerrada', parecer = 'Encerramos nesta temporada.' where user_id = $1`, [outra]));
ok(/encerrada/i.test(await tenta(() => como(outra, () => q(`update inscricoes_artistas set dados = '{"nome_artistico":"Outra coisa"}' where user_id = $1`, [outra]))) || ''), 'participação encerrada continua travada');
ok(/encerrada/i.test(await tenta(() => como(outra, () => q(`insert into artistas_sensiveis (user_id, dados) values ($1, '{"pg_pix":"x"}')`, [outra]))) || ''), 'encerrada também não muda dados sensíveis');
ok(/Agenda/.test(await tenta(() => como(op, () => q(`update inscricoes_artistas set status = 'aprovada' where user_id = $1`, [outra]))) || ''), 'só a Agenda reativa');
await como(ag, () => q(`update inscricoes_artistas set status = 'aprovada', parecer = null where user_id = $1`, [outra]));
ok(!(await tenta(() => como(outra, () => q(`update inscricoes_artistas set dados = '{"nome_artistico":"Bia de volta"}' where user_id = $1`, [outra])))), 'reativada pela Agenda, a ficha volta a mudar');
ok((await um(`select count(*)::int n from auditoria where tabela = 'artistas_sensiveis'`)).n >= 2, 'mudanças nos dados sensíveis ficam no histórico de alterações (só a adm lê)');

// ---------- 5. contrato automático com os dados novos da ficha (src/contrato.js) ----------
const ctx = vm.createContext({ console, crypto: globalThis.crypto, TextEncoder });
vm.runInContext(readFileSync(new URL('../src/contrato.js', import.meta.url), 'utf8') + ';globalThis.T=TQContrato;', ctx);
const T = ctx.T;
const mod = T.campos('Contratada: [PREENCHER NOME COMPLETO OU RAZÃO SOCIAL], CPF/CNPJ [PREENCHER CPF/CNPJ], residente em [PREENCHER ENDEREÇO COMPLETO], CEP [PREENCHER CEP], '
  + 'representada por [PREENCHER NOME DO REPRESENTANTE LEGAL], CPF [PREENCHER CPF DO REPRESENTANTE], RG [PREENCHER RG DO REPRESENTANTE], e-mail [PREENCHER E-MAIL], '
  + 'WhatsApp [PREENCHER WHATSAPP], Pix [PREENCHER CHAVE PIX], titular [PREENCHER TITULAR DA CONTA], banco [PREENCHER BANCO], agência [PREENCHER AGÊNCIA], conta [PREENCHER CONTA], '
  + 'artista {{artista}}, pessoas no palco [PREENCHER PESSOAS NO PALCO], restrições [PREENCHER RESTRIÇÕES ALIMENTARES].');
const FICHA = { nome_artistico: 'Ana Teste', ct_nome: 'Ana Maria Teste', ct_documento: '111.444.777-35', ct_endereco: 'Rua A, 1, São Paulo/SP', ct_cep: '01001-000', repr_nome: 'Bia Representante',
  repr_cpf: '529.982.247-25', repr_rg: '12.345.678-9', ct_email: 'ana@teste.invalid', whatsapp: '(11) 90000-0000', pg_pix: 'ana@teste.invalid', pg_titular: 'Ana Maria Teste', pg_banco: 'Banco X',
  pg_agencia: '0001', pg_conta: '123-4', integrantes: '2', restricoes_alimentares: ['vegano', 'sem_gluten'], alergias: 'amendoim' };
const v = T.doCadastro(mod.campos, 'artista', FICHA, { email: 'conta@teste.invalid' });
const por = (rot) => v[mod.campos.find((c) => c.rotulo.toLowerCase() === rot.toLowerCase())?.chave];
ok(por('Nome completo ou razão social') === 'Ana Maria Teste', 'contrato: nome completo ou razão social');
ok(por('CPF/CNPJ') === '111.444.777-35', 'contrato: CPF/CNPJ da parte contratada');
ok(por('Endereço completo') === 'Rua A, 1, São Paulo/SP' && por('CEP') === '01001-000', 'contrato: endereço e CEP');
ok(por('Nome do representante legal') === 'Bia Representante' && por('CPF do representante') === '529.982.247-25' && por('RG do representante') === '12.345.678-9', 'contrato: representante legal (nome, CPF e RG) sem trocar com o CPF da parte');
ok(por('E-mail') === 'ana@teste.invalid' && por('WhatsApp') === '(11) 90000-0000', 'contrato: e-mail para assinatura e telefone da ficha');
ok(por('Chave PIX') === 'ana@teste.invalid' && por('Titular da conta') === 'Ana Maria Teste' && por('Banco') === 'Banco X' && por('Agência') === '0001' && por('Conta') === '123-4', 'contrato: Pix, titular e dados bancários');
ok(por('Pessoas no palco') === '2' && /vegano.*glúten.*amendoim/.test(por('Restrições alimentares') || ''), 'contrato: formação e restrições alimentares');
const semSens = T.doCadastro(mod.campos, 'artista', { nome_artistico: 'Ana Teste', ct_nome: 'Ana Maria Teste', whatsapp: '(11) 90000-0000' }, { email: 'conta@teste.invalid' });
ok(!semSens[mod.campos.find((c) => c.rotulo === 'CPF/CNPJ').chave] && semSens[mod.campos.find((c) => /^E-mail$/i.test(c.rotulo)).chave] === 'conta@teste.invalid', 'quem não lê os sensíveis: CPF fica em branco para o artista conferir; e-mail cai no da conta');
