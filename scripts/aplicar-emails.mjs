// Aplica os e-mails da Rede Tranquilo (supabase/emails) no Supabase: assunto e texto em português.
// Roda no GitHub Actions com o segredo SUPABASE_ACCESS_TOKEN (precisa de permissão de escrita no projeto).
import { readFile } from 'node:fs/promises';

const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!token) { console.error('::error::SUPABASE_ACCESS_TOKEN não configurado.'); process.exit(1); }
const cfg = await readFile(new URL(process.env.ALVO === 'prd' ? '../src/config.prd.js' : '../src/config.js', import.meta.url), 'utf8');
const ref = cfg.match(/supabaseUrl:\s*"https:\/\/([^.]+)\./)?.[1];
const dir = new URL('../supabase/emails/', import.meta.url);
const assuntos = JSON.parse(await readFile(new URL('assuntos.json', dir), 'utf8'));
// Nome do arquivo → nome do modelo no Supabase.
const MODELOS = { confirmacao: 'confirmation', link: 'magic_link', convite: 'invite', senha: 'recovery', troca_email: 'email_change' };
const corpo = {};
for (const [arq, nome] of Object.entries(MODELOS)) {
  corpo[`mailer_subjects_${nome}`] = assuntos[arq];
  corpo[`mailer_templates_${nome}_content`] = await readFile(new URL(`${arq}.html`, dir), 'utf8');
}
// Limite de e-mails por hora do Supabase (o padrão de 30 trava convites em lote). O teto real passa a ser o do Gmail.
corpo.rate_limit_email_sent = Number(process.env.LIMITE_EMAILS_HORA || 500);
// Endereços para onde os links dos e-mails (troca de senha, convite, confirmação) podem voltar. Sem esta lista, o Supabase
// ignora o endereço pedido pelo site e manda sempre para o site_url (o portal dentro de tranquilomusica.com.br/rede ficava de fora).
// Repositório na org tranquilomusica (30/11/2026): o GitHub Pages serve em tranquilomusica.github.io até o domínio ligar.
corpo.uri_allow_list = ['https://tranquilomusica.github.io/tranquilo-rede/**', 'https://tranquilomusica.com.br/rede', 'https://tranquilomusica.com.br/rede/**',
  'https://www.tranquilomusica.com.br/rede', 'https://www.tranquilomusica.com.br/rede/**',
  // Subdomínio do portal (pedido da Marina, 21/11/2026): rede.tranquilomusica.com.br no GitHub Pages.
  'https://rede.tranquilomusica.com.br', 'https://rede.tranquilomusica.com.br/**'].join(',');
// Para onde os links dos e-mails voltam: produção na raiz, homolog em /homolog/. Usa o domínio próprio só se ele já
// estiver respondendo com HTTPS; senão, o endereço da org no GitHub Pages (rodar de novo depois de ligar o domínio).
const D = process.env.SITE_DOMINIO, noAr = D && await fetch(`https://${D}/config.js`, { cache: 'no-store' }).then((r) => r.ok).catch(() => false);
const BASE = noAr ? `https://${D}/` : 'https://tranquilomusica.github.io/tranquilo-rede/';
corpo.site_url = process.env.ALVO === 'prd' ? BASE : BASE + 'homolog/';
console.log(`site_url: ${corpo.site_url}${D && !noAr ? ` (o domínio ${D} ainda não responde com HTTPS)` : ''}`);
const enviar = () => fetch(`https://api.supabase.com/v1/projects/${ref}/config/auth`, {
  method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo),
});
let r = await enviar();
// Projeto ainda sem SMTP próprio (produção recém-criada): o Supabase não deixa mudar o limite; aplica o resto.
if (r.status === 401 || r.status === 400) { const t = await r.text(); if (/SMTP/i.test(t)) { delete corpo.rate_limit_email_sent; console.log('AVISO sem SMTP próprio neste projeto: limite de e-mails não alterado. Configure o SMTP no Supabase e rode de novo.'); r = await enviar(); } else { console.error(`::error::O Supabase recusou (HTTP ${r.status}): ${t.slice(0, 300)}`); process.exit(1); } }
if (!r.ok) { console.error(`::error::O Supabase recusou (HTTP ${r.status}): ${(await r.text()).slice(0, 300)}`); process.exit(1); }
console.log(`OK: limite de ${corpo.rate_limit_email_sent} e-mails por hora; ${corpo.uri_allow_list.split(',').length} endereços de retorno permitidos; ${Object.keys(MODELOS).length} e-mails em português aplicados (${Object.values(assuntos).join(' · ')}).`);
