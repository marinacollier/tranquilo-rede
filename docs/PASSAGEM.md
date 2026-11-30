# Passagem de sessão: repositório na org tranquilomusica (30/11/2026)

Documento para a próxima sessão do Claude Code, aberta com `tranquilomusica/tranquilo-rede`.
Leia também o `CLAUDE.md` (regras de trabalho com a Marina). Nada aqui é segredo: senhas, tokens e e-mails pessoais
NUNCA entram no repositório (ele é público).

## Onde estamos
- O repositório saiu de `marinacollier/tranquilo-rede` e foi para `tranquilomusica/tranquilo-rede` (mantido público:
  GitHub Pages gratuito e minutos de Actions ilimitados). Os segredos do Actions (`SUPABASE_ACCESS_TOKEN`, `SITE_SECRET`)
  vão junto na transferência: confira em Settings → Secrets and variables → Actions.
- Endereços (30/11/2026): **produção na raiz**, **homolog em `/homolog`** (com a faixa "HOMOLOG · teste" no topo); `/prd` só
  redireciona para a raiz. Hoje em `https://tranquilomusica.github.io/tranquilo-rede/`; com o domínio, em `https://rede.tranquilomusica.com.br/`.
  O endereço antigo `marinacollier.github.io/tranquilo-rede` não funciona mais (o GitHub não redireciona Pages).
- A Marina tem acesso de Owner na Vercel (DNS de tranquilomusica.com.br) e no GitHub da org. A conta compartilhada
  `tranquilocomunicacao` (Owner, 2FA, no 1Password da empresa) fica como reserva.
- Ambientes Supabase: homolog `edespqdbxhthzcmygake` (src/config.js) e produção `cgujgstuviuolzcpkakl` (src/config.prd.js).
- Publicação: push na `main` → workflow `atualizar.yml` → `scripts/publicar.sh` (gera pacotes com `SITE_SECRET` e faz push
  forçado do `gh-pages` com homolog na raiz e produção em `/prd`).

## O que falta, em ordem
1. **Trocar os endereços antigos no código** (`marinacollier.github.io/tranquilo-rede` → domínio novo ou org):
   `src/conta.js` (2 links de campanha, só fallback), `scripts/aplicar-emails.mjs` (site_url de produção),
   `scripts/producao.mjs`, `scripts/verificar-prd.mjs` (SITE), `supabase/verificar.mjs`,
   `.github/workflows/testar-producao.yml`, `README.md`, comentário em `scripts/publicar.sh`.
   A lista de redirecionamentos do Supabase já aceita `tranquilomusica.github.io` e `rede.tranquilomusica.com.br`.
2. **DNS na Vercel (a Marina faz):**
   - TXT `google._domainkey` com a chave DKIM do Google Admin;
   - TXT `_dmarc`: trocar o e-mail do Jimmy pelo da Marina em `rua=` e `ruf=`;
   - CNAME `rede` → `tranquilomusica.github.io` (se já existir um registro `rede`, ver antes de apagar).
   Conferir com o workflow "Auditar site do Tranquilo" (`auditar-site.yml`).
3. **Ligar o domínio:** variável de repositório `SITE_DOMINIO = rede.tranquilomusica.com.br` ANTES da próxima publicação
   (sem ela o push forçado do gh-pages apaga o CNAME), depois Settings → Pages → Custom domain + Enforce HTTPS.
   `publicar.sh` sempre põe a PRODUÇÃO na raiz e o homolog em `/homolog`; com `SITE_DOMINIO`, grava o CNAME do domínio.
4. **Supabase:** rodar `aplicar-emails.yml` com `alvo=prd` e `alvo=homolog` depois de ajustar o `site_url`
   (produção: `https://rede.tranquilomusica.com.br/`; homolog: `https://rede.tranquilomusica.com.br/homolog/`). O script
   escolhe sozinho: usa o domínio se ele já responde com HTTPS; senão, o github.io da org.
5. **Testes:** `npm test`, a suíte e2e (tests/e2e) e o `verificar-prd.yml` (conta de equipe temporária, apagada no fim).
   Depois, a Marina clica em "Iniciar autenticação" do DKIM no Google Admin.
6. **Habilitação do time (Gui, Bruno, Isa)** remarcada para 01/12, já no endereço novo. Decks:
   Habilitação do time e Guia por acesso (artifacts da Marina). Atualizar o link no evento e no deck.

## Cuidados
- Toda mudança vale para homolog e produção. Produção só tem casos reais; o Notion é só leitura.
- "Começo do relógio" (`INICIO_MODELO` em src/conta.js) está em 2026-11-30.
- Logs do Actions são públicos: e-mails vão em base64 com `::add-mask::` e o log é apagado depois.
- Pendências com o Jimmy (call na semana de 30/11): Notion (integração/token), 1Password, GTM/GA4, Meta, Nextags,
  lista de serviços pagos. Só tirar o Jimmy como Owner depois de tudo validado.
