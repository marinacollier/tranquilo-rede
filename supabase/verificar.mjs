// Verificação somente leitura do Supabase em produção (roda no GitHub Actions).
// Não cria contas nem envia e-mails: só confere se tabelas, funções, login por e-mail e o site estão no lugar.
import { readFile, writeFile } from 'node:fs/promises';

const cfgTxt = await readFile(new URL('../src/config.js', import.meta.url), 'utf8');
const url = cfgTxt.match(/supabaseUrl:\s*"([^"]+)"/)?.[1];
const chave = cfgTxt.match(/supabaseAnonKey:\s*"([^"]+)"/)?.[1];
const H = { apikey: chave, Authorization: chave.startsWith('eyJ') ? `Bearer ${chave}` : undefined };
Object.keys(H).forEach((k) => H[k] === undefined && delete H[k]);
const res = [];
const reg = (nome, ok, detalhe) => { res.push({ nome, ok, detalhe }); console.log(`${ok ? 'OK   ' : 'FALHA'} ${nome}: ${detalhe}`); };

async function pedir(caminho, init = {}) {
  try {
    const r = await fetch(url + caminho, { ...init, headers: { ...H, 'Content-Type': 'application/json', ...(init.headers || {}) } });
    const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
    return { status: r.status, corpo: j };
  } catch (e) { return { status: 0, corpo: String(e) }; }
}
const codigo = (c) => (typeof c === 'object' && c ? `${c.code || ''} ${c.message || ''}`.trim() : String(c).slice(0, 160));

// 1. API no ar e chave aceita
// (a chave publicável não lê o catálogo /rest/v1/ — isso exige a chave secreta —, então testamos numa tabela)
const raiz = await pedir('/rest/v1/perfis?select=id&limit=1');
// 42501 = a chave foi aceita e o banco negou a leitura ao visitante (o esperado desde o schema v3); chave errada não traz esse código.
const aceita = raiz.status === 200 || /42501/.test(codigo(raiz.corpo));
reg('API REST e chave publicável', aceita, `HTTP ${raiz.status} ${aceita ? 'chave aceita' : codigo(raiz.corpo)}`);

// 2. Tabelas: existir é o que importa (sem login, as regras de acesso podem negar a leitura, o que é esperado)
for (const t of ['perfis', 'inscricoes_artistas', 'cadastros_casas', 'checklist', 'registros_noite', 'chaves_internas', 'admins_iniciais', 'convites', 'avisos_cidade', 'diario', 'diario_servidor', 'notas_internas', 'documentos', 'lembretes']) {
  const r = await pedir(`/rest/v1/${t}?select=*&limit=1`);
  const falta = /PGRST205|42P01|Could not find the table/i.test(codigo(r.corpo));
  const vazou = r.status === 200 && Array.isArray(r.corpo) && r.corpo.length > 0;
  reg(`tabela ${t}`, !falta && !vazou && r.status !== 0, falta ? 'não existe' : vazou ? 'ATENÇÃO: visitante sem login conseguiu ler linhas' : `existe e está protegida (HTTP ${r.status})`);
}

// 3. Funções
for (const f of ['pre_curadoria', 'pendencias_casa', 'eh_equipe', 'eh_adm', 'meu_acesso', 'codigos_acesso']) {
  const corpo = f === 'pre_curadoria' || f === 'pendencias_casa' ? JSON.stringify({ d: {} }) : '{}';
  const r = await pedir(`/rest/v1/rpc/${f}`, { method: 'POST', body: corpo });
  const falta = /PGRST202|Could not find the function/i.test(codigo(r.corpo));
  reg(`função ${f}`, !falta && r.status !== 0, falta ? 'não existe' : `existe (HTTP ${r.status})`);
}

// 3b. A pré-curadoria do banco real dá o mesmo resultado que a do site
await import('../src/regras.js');
const exemplo = { release: 'x'.repeat(250), foto: 'f', spotify: 's', youtube: 'y', contato_producao: 'c', ouvintes_mensais: '12000', seguidores_instagram: '6000', rider_tipo: 'circulavel', cidades_interesse: ['São Paulo', 'Belo Horizonte', 'Lisboa'], aceita_bonus: 'true', integrantes: '3' };
const pc = await pedir('/rest/v1/rpc/pre_curadoria', { method: 'POST', body: JSON.stringify({ d: exemplo }) });
const js = globalThis.TQRegras.preCuradoria(exemplo);
reg('pré-curadoria no banco real = site', pc.status === 200 && pc.corpo?.score === js.score && pc.corpo?.faixa === js.faixa, `banco ${pc.corpo?.score} (${pc.corpo?.faixa}) · site ${js.score} (${js.faixa})`);
const hc = await pedir('/rest/v1/rpc/pendencias_casa', { method: 'POST', body: JSON.stringify({ d: { responsavel: 'Ana', cidade: 'Recife' } }) });
const hj = globalThis.TQRegras.pendenciasCasa({ responsavel: 'Ana', cidade: 'Recife' });
reg('habilitação de casa no banco real = site', hc.status === 200 && JSON.stringify(hc.corpo?.habilitacao) === JSON.stringify(hj.habilitacao), `banco ${hc.corpo?.habilitacao?.length} pendências · site ${hj.habilitacao.length}`);
const eq = await pedir('/rest/v1/rpc/eh_adm', { method: 'POST', body: '{}' });
reg('visitante sem login não é adm', eq.corpo === false, `eh_adm() = ${JSON.stringify(eq.corpo)}`);

// 4. Login por e-mail
const aut = await pedir('/auth/v1/settings');
const a = aut.corpo || {};
reg('login por e-mail habilitado', aut.status === 200 && a.external?.email === true && !a.disable_signup, aut.status === 200 ? `email=${a.external?.email} cadastro_aberto=${!a.disable_signup} confirmacao_por_email=${!a.mailer_autoconfirm}` : `HTTP ${aut.status}`);

// Sem confirmação de e-mail, quem se cadastra primeiro com um e-mail convidado herdaria o convite (equipe/adm).
reg('confirmação de e-mail ligada', aut.status === 200 && a.mailer_autoconfirm !== true, aut.status === 200 ? `confirmacao_por_email=${!a.mailer_autoconfirm}` : `HTTP ${aut.status}`);

// 5. Site publicado com esta configuração e biblioteca acessível
const site = await fetch('https://tranquilomusica.github.io/tranquilo-rede/homolog/config.js', { cache: 'no-store' }).then((r) => r.text()).catch((e) => String(e));
reg('site publicado aponta para este Supabase', site.includes(url), site.includes(url) ? 'config.js do site confere' : site.slice(0, 120));
const lib = await fetch('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/+esm').then((r) => r.status).catch(() => 0);
reg('biblioteca supabase-js (CDN)', lib === 200, `HTTP ${lib}`);

// 6. Com o token do Supabase (segredo SUPABASE_ACCESS_TOKEN): ensaia o schema.sql inteiro numa transação desfeita
// no fim (rollback). Não muda nada no banco; se alguma parte falhar, mostra o erro exato que o SQL Editor daria.
const tok = process.env.SUPABASE_ACCESS_TOKEN, ref = url.match(/https:\/\/([^.]+)\./)?.[1];
if (tok && ref) {
  const q = async (query) => { const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, { method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) }); return { status: r.status, corpo: await r.text() }; };
  const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  const e = await q(`begin;\n${schema}\n;rollback;`);
  // Diagnóstico do segredo sem expor o valor: só o formato (token pessoal começa com sbp_ e tem 44 caracteres).
  if (e.status === 401) console.log(`DICA  SUPABASE_ACCESS_TOKEN salvo: começa com sbp_ = ${tok.startsWith('sbp_')}, ${tok.length} caracteres, espaço ou quebra de linha = ${/\s/.test(tok)}`);
  const soLeitura = /read-only transaction/.test(e.corpo);
  reg('schema.sql roda sem erro (ensaio desfeito)', e.status < 300, e.status < 300 ? 'todas as seções rodaram' : soLeitura ? 'o token salvo é só de leitura: não ensaia nem aplica o banco (crie um com escrita no banco)' : `HTTP ${e.status} ${e.corpo.slice(0, 600)}`);

  // 7. Versões do banco em produção: cada uma deixa uma marca (tabela, gatilho ou trecho de função).
  if (e.status !== 401) {
    const v = await q(`select
      exists (select 1 from pg_proc where proname = 'aplicar_convite_interno' and prosrc like '%atual.tipo in (''equipe'', ''adm'') and c.tipo not in%') as v14,
      exists (select 1 from pg_trigger where tgname = 'trg_encerrar_casa') as v15,
      exists (select 1 from pg_proc where proname = 'antes_casa' and (prosrc like '%if not eh_adm() and not exists%' or prosrc like '%eh_adm() or tem_area(''operacoes'')%' or prosrc like '%tem_area(''operacoes'')%')) as v16,   -- v26 e v35 reescreveram o trecho da v16
      to_regclass('public.auditoria') is not null as v17`);
    let linha = {}; try { linha = JSON.parse(v.corpo)[0] || {}; } catch {}
    // Documentos que abrem dentro do portal (v18): quais já têm conteúdo publicado.
    const docs = await q(`select m.slug, max(v.versao) filter (where v.tem_conteudo) versao from materiais m left join material_versoes v on v.material_id = m.id where m.ativo group by m.slug`);
    let ds = []; try { ds = JSON.parse(docs.corpo); } catch {}
    const ESPERADOS = ['guia-do-franqueado', 'comece-por-aqui', 'semana-social-media', 'semana-lideranca-local', 'briefing-anfitriao', 'briefing-fotografo', 'modelos-marketing', 'como-briefar-artistas'];
    const faltam = ESPERADOS.filter((sl) => !ds.some((d) => d.slug === sl && d.versao));
    reg('documentos dentro do portal publicados', docs.status < 300 && !faltam.length, docs.status >= 300 ? `HTTP ${docs.status}` : faltam.length ? `faltam ${faltam.length}: ${faltam.join(', ')}` : ESPERADOS.map((sl) => `${sl} ${ds.find((d) => d.slug === sl).versao}`).join(' · '));
    for (const k of ['v14', 'v15', 'v16', 'v17']) reg(`banco ${k} em produção`, linha[k] === true, v.status < 300 ? (linha[k] ? 'aplicado' : 'ainda não aplicado') : `HTTP ${v.status}`);
  }

  // 8. E-mail próprio (SMTP): sem ele, convite, confirmação e troca de senha não chegam a quem é de fora da equipe.
  // Mostra só servidor e porta; usuário, senha e remetente ficam fora do log público.
  const ra = await fetch(`https://api.supabase.com/v1/projects/${ref}/config/auth`, { headers: { Authorization: `Bearer ${tok}` } });
  const cfg = ra.status < 300 ? await ra.json() : {};
  const smtp = !!(cfg.smtp_host && cfg.smtp_port && cfg.smtp_user && cfg.smtp_admin_email);
  reg('e-mail próprio (SMTP) configurado', smtp, ra.status >= 300 ? `HTTP ${ra.status}` : smtp ? `${cfg.smtp_host}:${cfg.smtp_port}, remetente definido` : 'não configurado: só a equipe do projeto recebe e-mail');
  if (smtp) reg('limite de e-mails por hora', Number(cfg.rate_limit_email_sent) >= 200, `${cfg.rate_limit_email_sent} por hora`);
}

await writeFile('verificacao.json', JSON.stringify({ quando: new Date().toISOString(), url, resultados: res }, null, 2));
process.exitCode = res.every((r) => r.ok) ? 0 : 1;
