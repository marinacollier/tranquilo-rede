---
name: portal-tranquilo
description: Lê o portal da Rede Tranquilo (rede.tranquilomusica.com.br) com o login da própria pessoa do Marketing para trazer campanhas das casas (em dia, atrasadas, próximo passo), datas dos próximos dias com line-up, candidatas do Seja parceira e release dos artistas. Use quando pedirem situação das campanhas, briefing do dia, quais casas estão atrasadas, próximas datas ou dados do portal para montar campanha.
---

# Portal da Rede Tranquilo (leitura, Marketing)

Lê o portal com **o login do próprio usuário** (o mesmo e-mail e senha do site). Não usa chave de serviço: o portal só
devolve o que a conta pode ver. Para o Marketing isso significa campanhas, datas, candidatas e fichas dos artistas
**sem** CPF, RG ou dados bancários. Só lê, nunca altera nada.

## Antes de usar

1. Node 18 ou mais novo instalado (`node -v`).
2. O e-mail e a senha do portal ficam **só em variáveis de ambiente** da sessão, nunca em arquivo, nota, commit ou
   mensagem:
   ```bash
   export TQ_EMAIL="seu e-mail do portal"
   read -rs TQ_SENHA && export TQ_SENHA   # digita a senha sem aparecer na tela
   ```
   Se as variáveis não existirem, peça para a pessoa defini-las no terminal dela. Nunca peça a senha no chat.

## Comandos

Rode a partir da pasta desta skill:

| Pedido | Comando |
|---|---|
| Visão do dia (campanhas + datas dos próximos 30 dias) | `node portal.mjs resumo` |
| Só campanhas das casas | `node portal.mjs campanhas` |
| Datas dos próximos N dias | `node portal.mjs datas --dias 45` |
| Candidatas do Seja parceira | `node portal.mjs candidatas` |
| Quais artistas já mandaram release | `node portal.mjs artistas` |

- `--json` devolve os dados crus para cruzar com outras fontes (Ingresse, Shotgun, links UTM).
- `--homolog` lê o ambiente de teste em vez da produção.

## Como apresentar o resultado

- Comece pelo que pede ação: campanhas **atrasadas** primeiro, com o próximo passo de cada uma.
- Datas sem link de ingresso aparecem com ⚠️: avise.
- Fale de etapas e entregas, não de pessoas: a métrica serve para ajudar a casa ou o artista a avançar, nunca para
  ranquear ninguém. Para cada atraso, sugira como ajudar (lembrete, material pronto, conversa com a casa).
- Não copie e-mails, telefones ou documentos para fora do portal.

## Se der erro

- "Login recusado": e-mail ou senha errados. A pessoa pode redefinir a senha em "Esqueci minha senha" no site.
- "Não consegui ler …": a conta não tem acesso a esse dado. Fale com a Marina.
- Erro de rede atrás de proxy corporativo: rode com `NODE_USE_ENV_PROXY=1`.
