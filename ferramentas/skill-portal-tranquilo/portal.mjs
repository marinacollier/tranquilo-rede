#!/usr/bin/env node
// Lê o portal da Rede Tranquilo com o LOGIN DA PRÓPRIA PESSOA (e-mail e senha do portal), sem chave de serviço.
// O banco só devolve o que a conta pode ver (Marketing: campanhas, datas, candidatas, fichas sem CPF/RG/banco).
// Uso: TQ_EMAIL=... TQ_SENHA=... node portal.mjs <resumo|campanhas|datas|candidatas|artistas> [--dias N] [--json] [--homolog]
// E-mail e senha só em variáveis de ambiente: nunca em arquivo, commit ou log. Só lê: não altera nada no portal.
// As chaves abaixo são as chaves públicas do site (as mesmas que qualquer navegador recebe), não são segredo.
const AMB = {
  prd: { url: 'https://cgujgstuviuolzcpkakl.supabase.co', chave: 'sb_publishable_eLt_Ci4uRbKus7mwRabYog_1BJznveZ' },
  homolog: { url: 'https://edespqdbxhthzcmygake.supabase.co', chave: 'sb_publishable_vypppvTtkVcdyJNet15Mbw_1iN_q8yU' },
};
const args = process.argv.slice(2);
const cmd = args.find((a) => !a.startsWith('--')) || 'resumo';
const JSONOUT = args.includes('--json');
const amb = AMB[args.includes('--homolog') ? 'homolog' : 'prd'];
const diasArg = Number(args[args.indexOf('--dias') + 1]);
const DIAS = args.includes('--dias') && diasArg > 0 ? diasArg : 30;
const { TQ_EMAIL: email, TQ_SENHA: senha } = process.env;
const sair = (m) => { console.error(m); process.exit(1); };
if (!email || !senha) sair('Defina TQ_EMAIL e TQ_SENHA (login do portal) nas variáveis de ambiente.');

const login = await fetch(`${amb.url}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: amb.chave, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: senha }) });
const sessao = await login.json().catch(() => ({}));
if (!login.ok || !sessao.access_token) sair(`Login recusado (${login.status}). Confira e-mail e senha do portal.`);
const H = { apikey: amb.chave, Authorization: `Bearer ${sessao.access_token}` };
async function ler(tabela, consulta) {
  const r = await fetch(`${amb.url}/rest/v1/${tabela}?${consulta}`, { headers: H });
  if (!r.ok) sair(`Não consegui ler ${tabela} (${r.status}). Sua conta pode não ter acesso a isso.`);
  return r.json();
}
const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10); // horário de Brasília
const ate = new Date(Date.now() + DIAS * 864e5).toISOString().slice(0, 10);
const br = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '–');

async function campanhas() {
  const cs = await ler('campanhas', 'select=id,titulo,casa_ref,importada_em&order=titulo');
  if (!cs.length) return [];
  const ids = cs.map((c) => c.id).join(',');
  const itens = await ler('campanha_itens', `select=id,campanha_id,dia,rotulo,acoes,ativo&campanha_id=in.(${ids})&order=dia`);
  const ativos = itens.filter((i) => i.ativo !== false);
  const feitos = ativos.length ? await ler('campanha_feitos', `select=item_id&item_id=in.(${ativos.map((i) => i.id).join(',')})`) : [];
  const feito = new Set(feitos.map((f) => f.item_id));
  return cs.map((c) => {
    const its = ativos.filter((i) => i.campanha_id === c.id);
    const passados = its.filter((i) => i.dia < hoje), atrasados = passados.filter((i) => !feito.has(i.id));
    const proximo = its.find((i) => i.dia >= hoje && !feito.has(i.id));
    const situacao = !its.length ? 'sem dias' : its.every((i) => feito.has(i.id)) ? 'concluída' : atrasados.length ? 'atrasada' : passados.length ? 'em dia' : 'não começou';
    return { titulo: c.titulo, casa: c.casa_ref, dias: its.length, feitos: its.filter((i) => feito.has(i.id)).length, atrasados: atrasados.length, situacao,
      proximo: proximo ? { dia: proximo.dia, acoes: (proximo.acoes || []).map((a) => `${a.canal || ''}: ${a.texto || ''}`.trim()) } : null };
  });
}
async function datas() {
  const ds = await ler('datas_portal', `select=id,dia,abertura,produto,casa_nome,cidade,artistas,status,link_ingressos&dia=gte.${hoje}&dia=lte.${ate}&order=dia`);
  return ds.filter((d) => d.status !== 'cancelada').map((d) => ({ dia: d.dia, cidade: d.cidade, casa: d.casa_nome, produto: d.produto, status: d.status || 'ativa',
    artistas: (d.artistas || []).map((a) => a.nome).filter(Boolean), ingressos: d.link_ingressos || null }));
}
async function candidatas() {
  const cs = await ler('candidaturas_casas', 'select=criado_em,cidade,status,faixa,score,dados,origem&order=criado_em.desc&limit=50');
  return cs.map((c) => ({ em: c.criado_em?.slice(0, 10), espaco: c.dados?.nome_espaco, cidade: c.cidade, status: c.status, faixa: c.faixa, score: c.score, origem: c.origem?.utm_source || null }));
}
async function artistas() {
  const as = await ler('inscricoes_artistas', 'select=dados,status,criado_em&order=criado_em.desc&limit=200');
  return as.filter((a) => a.status !== 'encerrada').map((a) => ({ nome: a.dados?.nome_artistico || a.dados?.nome || '?', release: !!String(a.dados?.release || '').trim(),  ingresse_emails: !!String(a.dados?.ingresse_emails || '').trim() }));
}

const out = [];
const p = (s = '') => out.push(s);
if (cmd === 'campanhas' || cmd === 'resumo') {
  const cs = await campanhas();
  if (JSONOUT && cmd === 'campanhas') { console.log(JSON.stringify(cs, null, 2)); process.exit(0); }
  p(`## Campanhas das casas (${cs.length})`);
  for (const c of cs.sort((a, b) => b.atrasados - a.atrasados)) p(`- **${c.titulo}** — ${c.situacao}: ${c.feitos}/${c.dias} dias feitos${c.atrasados ? `, ${c.atrasados} atrasado(s)` : ''}${c.proximo ? ` · próximo ${br(c.proximo.dia)}: ${c.proximo.acoes.join(' | ')}` : ''}`);
  p();
}
if (cmd === 'datas' || cmd === 'resumo') {
  const ds = await datas();
  if (JSONOUT && cmd === 'datas') { console.log(JSON.stringify(ds, null, 2)); process.exit(0); }
  p(`## Datas dos próximos ${DIAS} dias (${ds.length})`);
  for (const d of ds) p(`- ${br(d.dia)} · ${d.cidade || '?'} · ${d.casa || '?'} · ${d.produto || ''} · ${d.artistas.join(', ') || 'sem line-up'}${d.ingressos ? '' : ' · ⚠️ sem link de ingresso'}`);
  p();
}
if (cmd === 'candidatas') {
  const cs = await candidatas();
  if (JSONOUT) { console.log(JSON.stringify(cs, null, 2)); process.exit(0); }
  p(`## Candidatas do Seja parceira (últimas ${cs.length})`);
  for (const c of cs) p(`- ${br(c.em)} · ${c.espaco || '?'} · ${c.cidade || '?'} · ${c.status || 'nova'} · faixa ${c.faixa || '–'}${c.origem ? ` · veio de ${c.origem}` : ''}`);
}
if (cmd === 'artistas') {
  const as = await artistas();
  if (JSONOUT) { console.log(JSON.stringify(as, null, 2)); process.exit(0); }
  p(`## Release dos artistas (fotos: ver a ficha no portal) (${as.length})`);
  for (const a of as) p(`- ${a.nome}: release ${a.release ? '✅' : '❌'}`);
}
if (!['resumo', 'campanhas', 'datas', 'candidatas', 'artistas'].includes(cmd)) sair('Comandos: resumo, campanhas, datas, candidatas, artistas');
console.log(out.join('\n'));
