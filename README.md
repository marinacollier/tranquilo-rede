# Rede Tranquilo

Painel da rede Tranquilo, gerado a partir do Notion e publicado no GitHub Pages:
**https://rede.tranquilomusica.com.br/** (produção) · **https://rede.tranquilomusica.com.br/homolog/** (homolog, banco de teste)

## Perfis de acesso

| Perfil | O que vê |
|---|---|
| Público (sem código) | Agenda, artistas em circulação e cidades. Nenhum número de público. |
| Artista | As próprias datas, o público de cada noite e a faixa típica de cada praça, incluindo as praças onde ainda não tocou. |
| Casa | As próprias datas, o público por noite comparado com a cidade e a rede, e o roteiro da noite do método V0.1. |
| Equipe | Funil de eventos (metas por mês, etapas da negociação e projeção), operação da rodada dos 50, alertas, todas as datas, base de conhecimento e método. |
| Administração | Tudo da equipe, mais o painel "O que está dando certo" (cidade, modelo, casa e artista) e a lista de códigos para distribuir. |

Cada perfil recebe um pacote criptografado (AES-256-GCM) cuja chave sai do próprio código de acesso.
Sem o código, o arquivo é ilegível, mesmo o repositório sendo público.
Os códigos são derivados de `SITE_SECRET`: continuam iguais a cada atualização e só mudam se o segredo mudar.

## Atualização

- `data/eventos.psv` e `data/base.psv` são o retrato do Notion (bancos Eventos e Base de conhecimento).
- Toda noite, uma rotina do Claude lê o Notion pelo conector, atualiza o retrato (`scripts/mesclar.mjs`) e republica (`scripts/publicar.sh`).
- Alternativa sem Claude: crie uma integração no Notion, salve a chave como segredo `NOTION_TOKEN` e o segredo `SITE_SECRET` no repositório. O workflow `.github/workflows/atualizar.yml` passa a ler a API oficial às 03:00 e 06:00.
- Proteções: o build aborta com menos de 150 eventos, a mesclagem aborta se o retrato encolher mais de 20%, e o site mostra uma faixa vermelha quando os dados têm mais de 36 horas.

## Rodar localmente

```bash
SITE_SECRET=... ACESSOS_SAIDA=/tmp/acessos.tsv node scripts/build.mjs
python3 -m http.server -d dist 8000
```

## Contas por e-mail (Supabase)

Artistas e casas criam a própria conta. Desde 01/12/2026 não há curadoria nem aprovação no portal: o artista que entra
já foi validado pela curadoria (feita fora do portal) e já aceitou a proposta. Ele preenche a ficha por partes (formação
e rider, equipe e restrições, logística da turnê, Ingresse, dados para contrato e material de campanha) e muda quando
quiser, sem voltar para fila. Toda a equipe lê a ficha em Artistas › Fichas dos artistas; CPF, RG, endereço e dados
bancários ficam em `artistas_sensiveis` (banco v41) e só a Agenda e a administração leem.
Casas novas ou já parceiras se cadastram; a habilitação mínima (método V0.1) aponta o que bloqueia a
habilitação, o que bloqueia um match e o que só enriquece. Depois de vinculadas, artista e casa veem o
passo a passo de cada data (T-35 a pós-show) e a equipe acompanha na aba Prontidão.

Sem configuração, o site roda em **modo demonstração**: as contas ficam só no navegador de quem testa.

Para ligar de verdade (uma vez):
1. Crie um projeto grátis em supabase.com.
2. No SQL Editor, rode `supabase/schema.sql` inteiro e depois o SQL privado com os e-mails de administração e os códigos internos (não fica no repositório).
3. Em Authentication → URL Configuration, coloque `https://rede.tranquilomusica.com.br/` (produção) ou `…/homolog/` (homolog) em Site URL e em Redirect URLs.
4. Em Project Settings → API, copie a Project URL e a anon public key para `src/config.js` e faça push.

### Convites, primeiro acesso e "me avise"

- **Convites** (abas Convites e Pessoas): para artistas e casas que já trabalham com o Tranquilo. A equipe escolhe o nome na lista, coloca o e-mail e envia. A pessoa recebe um link de acesso, entra, cria a senha e já cai vinculada ao próprio histórico. O vínculo só vale depois que o e-mail é confirmado. Equipe convida artista e casa; só a administração convida equipe e administração.
- **Tutorial**: abre sozinho no primeiro acesso de cada perfil (artista, casa, equipe, administração e visitante), com Avançar, Voltar e Pular. Dá para rever na aba Conta e mandar por link: `#tutorial-artista`, `#tutorial-casa`, `#tutorial-equipe`, `#tutorial-adm`, `#tutorial-publico`.
- **Me avise de shows na minha cidade**: na página pública, sem senha. A aba Demanda soma os pedidos por cidade e destaca as cidades pedidas que ainda não têm data.
- **E-mail**: os links saem pelo Supabase. Sem um servidor de e-mail próprio (Authentication → Emails → SMTP), o Supabase só entrega para e-mails da equipe do projeto e poucos por hora. Por isso todo convite e todo tutorial também saem com a mensagem pronta para WhatsApp.
- Depois de atualizar o código, rode `supabase/schema.sql` de novo no SQL Editor (é idempotente) para criar as tabelas de convites e avisos.

Testes: `npm install && npm test` (permissões e regras rodam num Postgres local, sem precisar do Supabase).
