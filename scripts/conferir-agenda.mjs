// Auditoria da agenda pública (pedido da Marina, 04/12/2026: "não posso cuspir dado errado").
// Depois de cada publicação, relê o Notion pela API, SEM usar a lógica do build (normalizar/ehProposta), e compara com o
// public.json que foi ao ar (branch gh-pages): mesmas datas, mesmos dias, mesmos links, nenhuma a mais e nenhuma faltando.
// O log é público: só contagens, nunca nomes. Saída 1 quando não bate.
//   node scripts/conferir-agenda.mjs <caminho do public.json publicado>
import { readFile } from 'node:fs/promises';
import { consultarTudo, valor, EVENTOS_DS, diaEmSP } from './dados.mjs';

const token = process.env.NOTION_TOKEN;
if (!token) { console.log('PULADO sem NOTION_TOKEN'); process.exit(0); }
const publicado = JSON.parse(await readFile(process.argv[2], 'utf8'));
const hoje = publicado.hoje;

// Regra escrita de novo, de propósito, a partir do Notion cru: vai para a agenda pública a data futura que está confirmada
// (status operacional, ou artista confirmou e a casa liberou/fechou) e não é teste nem modelo.
const OPERACIONAL = ['Data confirmada', 'Pré-produção', 'Vendas abertas', 'Em andamento'];
const linkValido = (l) => (l && /^https?:\/\//i.test(l) && !/linkdesativado|linkinutilizado/.test(l) ? l : null);
const esperado = new Map();
for (const pg of await consultarTudo(token, EVENTOS_DS)) {
  if (pg.in_trash || pg.archived) continue;
  const P = pg.properties, v = (n) => valor(P[n]);
  const nome = v('Nome') || '', dia = diaEmSP(v('Data') || ''), st = v('Status'), sa = v('Situação artística da data');
  if (!dia || dia < hoje || /\bTESTE\b|\(teste\)|teste-e2e/i.test(nome) || /^novo evento \(modelo\)$/i.test(nome.trim())) continue;
  const casaOk = v('Liberação da casa') === 'Liberada' || v('Posição da casa') === '✅ Fechada';
  const confirmada = OPERACIONAL.includes(st) || (sa === 'Confirmada pelo artista' && casaOk && !['Cancelado', 'Adiado', 'Duplicado'].includes(st));
  if (confirmada && sa !== 'Não segue') esperado.set(pg.id.replace(/-/g, ''), { d: dia, l: linkValido(v('Link público de ingressos')) });
}

const noAr = new Map(publicado.agenda.map((x) => [x.id, x]));
const aMais = [...noAr.keys()].filter((id) => !esperado.has(id)).length;
const faltando = [...esperado.keys()].filter((id) => !noAr.has(id)).length;
const diaErrado = [...esperado].filter(([id, e]) => noAr.has(id) && noAr.get(id).d !== e.d).length;
const linkErrado = [...esperado].filter(([id, e]) => noAr.has(id) && (noAr.get(id).l || null) !== e.l).length;
const totalErros = aMais + faltando + diaErrado + linkErrado;
console.log(`${totalErros ? 'FALHA' : 'OK   '} agenda pública × Notion: ${noAr.size} no ar, ${esperado.size} confirmadas no Notion · ${aMais} a mais · ${faltando} faltando · ${diaErrado} com dia diferente · ${linkErrado} com link diferente`);
console.log(`      publicado em ${publicado.geradoEm} (fonte: ${publicado.fonte}); conferido em ${new Date().toISOString()}`);
if (publicado.fonte !== 'API do Notion') console.log('AVISO a publicação veio do retrato de data/, não da API: pode estar atrasada em relação ao Notion');
process.exit(totalErros ? 1 : 0);
