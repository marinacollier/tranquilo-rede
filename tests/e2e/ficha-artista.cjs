// Ficha do artista sem curadoria e sem aprovação (decisão da Marina com a Isa, 01/12/2026), no modo demonstração:
// o artista convidado vê e salva cada parte da ficha; a logística só é exigida na Turnê; os e-mails da Ingresse viram
// tarefa da Agenda e o aviso volta ao artista; Marketing e Operações leem a ficha sem CPF/RG/banco; o contrato puxa os dados.
// Dados fictícios (domínio .test e CPFs de exemplo válidos só no formato).
const { chromium } = require('playwright');
const B = process.env.BASE || 'http://localhost:8790/'; const res = []; const ok = (c, m) => { res.push((c ? 'OK    ' : 'FALHA ') + m); if (!c) process.exitCode = 1; };
const CPF = '111.444.777-35', CPF2 = '529.982.247-25';
const MODELO = `CONTRATO DE APRESENTAÇÃO ARTÍSTICA (teste)

Contratada: {{artista}}, [PREENCHER NOME COMPLETO OU RAZÃO SOCIAL], CPF/CNPJ [PREENCHER CPF/CNPJ], residente em [PREENCHER ENDEREÇO COMPLETO], CEP [PREENCHER CEP].
Contato: [PREENCHER E-MAIL], [PREENCHER WHATSAPP]. Pagamento por Pix na chave [PREENCHER CHAVE PIX], titular [PREENCHER TITULAR DA CONTA].
Apresentação em {{data}}, cidade de {{cidade}}. Cachê: R$ {{cache}}.
${'Cláusula de exemplo, para o texto ficar longo. '.repeat(30)}
E por estarem de acordo, assinam.`;
(async () => {
  const b = await chromium.launch(); const erros = [];
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route('**/config.js*', (r) => r.fulfill({ contentType: 'application/javascript', body: 'window.TQ_CONFIG = {}; window.TQ_INICIO_MODELO = "2000-01-01";' }));
  await ctx.addInitScript(() => { try { localStorage.setItem('tq-consentimento', 'tudo'); localStorage.setItem('tq-tutorial-publico', '1'); localStorage.setItem('tq-dp-aberto', '1'); } catch {} });
  const p = await ctx.newPage(); p.on('pageerror', (e) => erros.push(e.message)); p.on('dialog', (d) => d.accept());
  const pular = async () => { try { await p.waitForSelector('.tour-caixa', { timeout: 2500 }); await p.click((await p.$('[data-tour="pular"]')) ? '[data-tour="pular"]' : '[data-tour="avancar"]'); } catch {} };
  const db = () => p.evaluate(() => JSON.parse(localStorage.getItem('tq-demo-v1')));
  const como = async (perfil, monta) => {
    await p.evaluate(([pf, m]) => { const d = JSON.parse(localStorage.getItem('tq-demo-v1')) || { usuarios: {}, insc: {}, casas: {}, chk: [], reg: [], sessao: null };
      d.usuarios[pf.id] = { senha: 'demo123', perfil: { codigo_acesso: null, vinculo_nome: null, criado_em: new Date().toISOString(), senha_portal: true, senha_definida: true, tutorial_visto_em: new Date().toISOString(), ...(d.usuarios[pf.id]?.perfil || {}), ...pf } };
      if (m?.datasP) d.datasP = m.datasP;
      d.sessao = pf.id; localStorage.setItem('tq-demo-v1', JSON.stringify(d)); }, [perfil, monta]);
    await p.reload(); await p.waitForTimeout(700); await pular();
  };
  const ir = async (k) => { await p.evaluate((k) => { const a = TQConta.areaDe?.(k) || k; S.sub = S.sub || {}; if (a !== k) S.sub[a] = k; S.aba = a; render(); }, k); await p.waitForTimeout(150); };
  const app = () => p.textContent('#app');
  const abrirParte = (i) => p.evaluate((i) => { const d = document.querySelector(`#form details[data-parte="${i}"]`); if (d && !d.open) d.open = true; }, i);
  const salvarParte = async (i) => { await p.click(`#form [data-salvar-parte="${i}"]`); await p.waitForFunction((i) => /Feito|Atenção/.test(document.querySelector(`#form details[data-parte="${i}"] [data-parte-msg]`)?.textContent || ''), i, { timeout: 8000 }); return p.textContent(`#form details[data-parte="${i}"] [data-parte-msg]`); };
  const parteOk = (i) => p.evaluate((i) => document.querySelector(`#form details[data-parte="${i}"] [data-parte-n]`)?.classList.contains('ok'), i);
  const arquivo = (nome, tipo) => ({ name: nome, mimeType: tipo, buffer: Buffer.from('conteudo de teste') });
  const ANA = { id: 'u-ana', email: 'ana@ficha.test', nome: 'Ana Ficha', tipo: 'artista', vinculo_nome: 'Ana Ficha' };
  try {
    await p.goto(B); await p.waitForSelector('.cidade'); await p.keyboard.press('Escape');

    // ---------- 1. artista convidado: sem curadoria, ficha em 5 partes ----------
    await como(ANA);
    const abas = await p.$$eval('[data-aba]', (xs) => xs.map((x) => x.dataset.aba));
    ok(!abas.includes('curadoria') && !/curadoria|pré-curadoria/i.test(await app()), 'artista convidado: nada de curadoria no menu nem em Próximos passos');
    ok(/Complete a sua ficha/.test(await app()) && !(await p.$('#etapaConta .badge.b-crit')), 'Próximos passos começa pela ficha (sem esperar aprovação)');
    ok(!/🔒|Ainda não liberado/.test(await p.textContent('nav, .menu, #menu').catch(() => '')), 'nenhuma parte do menu travada esperando aprovação');
    await ir('disp_artista'); ok(/Onde e quando você pode tocar/.test(await app()) && !/Essa parte vem depois/.test(await app()), 'disponibilidade liberada desde o primeiro acesso');
    await ir('inscricao'); await p.waitForSelector('#form details[data-parte]');
    const titulos = await p.$$eval('#form details[data-parte] h3', (xs) => xs.map((x) => x.textContent));
    ok(titulos.join('|') === 'Formação musical e parte técnica|Equipe|Ingresse|Dados para contrato|Material para campanha', `ficha com as 5 partes na ordem (${titulos.join(' · ')})`);
    ok(!(await p.$('#enviar')) && !(await p.$('#medidor')) && !/Enviar para a curadoria|pré-curadoria|Força da inscrição/i.test(await app()), 'sem "Enviar para a curadoria" e sem nota de pré-curadoria');
    ok(!(await p.$('[data-k="ouvintes_mensais"]')) && !(await p.$('[data-k="seguidores_instagram"]')) && !(await p.$('[data-k="aceita_bonus"]')) && !(await p.$('[data-k="generos"]')), 'campos que saíram (ouvintes, seguidores, cachê, gêneros) não aparecem');
    ok(await p.inputValue('[data-k="nome_artistico"]') === 'Ana Ficha', 'nome artístico já vem do convite');

    // Parte 1: formação e técnica
    await abrirParte(0);
    ok(!!(await p.$('[data-rider-base-vazio], [data-rider-base]')) && /rider base ainda não foi publicado|Baixar o rider técnico base/.test(await p.textContent('#form details[data-parte="0"]')), 'rider base: link para baixar (ou o aviso de que ainda não foi publicado)');
    await p.setInputFiles('[data-enviar-arquivo="ficha_rider"]', arquivo('rider-ana.pdf', 'application/pdf'));
    await p.waitForFunction(() => /rider-ana\.pdf/.test(document.querySelector('[data-campo="_arq_rider"]')?.textContent || ''), null, { timeout: 8000 });
    ok(true, 'upload do rider do artista aparece na ficha');
    await abrirParte(0);
    await p.fill('[data-k="integrantes"]', '2'); await p.fill('[data-k="instrumentos"]', '3'); await p.fill('[data-k="vozes"]', '0'); await p.fill('[data-k="necessidades"]', 'Uma cadeira sem braço e um ponto de energia extra.');
    let m = await salvarParte(0);
    ok(/Feito: Parte salva/.test(m) && await parteOk(0), `parte 1 salva e completa (vozes = 0 vale: show instrumental) — ${m}`);

    // Parte 2: equipe (sem turnê: logística não é pendência)
    await abrirParte(1);
    ok(!!(await p.$('[data-sem-turne]')) && !(await p.$('[data-turne]')), 'sem turnê: logística aparece como opcional');
    await p.fill('[data-k="equipe_total"]', '3'); await p.fill('[data-k="equipe_funcoes"]', 'produtora');
    await p.check('[data-multi="restricoes_alimentares"][value="vegano"]'); await p.check('[data-multi="restricoes_alimentares"][value="sem_gluten"]'); await p.fill('[data-k="alergias"]', 'amendoim');
    m = await salvarParte(1);
    ok(/Feito: Parte salva/.test(m) && await parteOk(1), 'parte 2 (equipe) completa sem a logística, porque não é turnê');

    // Parte 3: Ingresse
    await abrirParte(2);
    ok(!!(await p.$('#form a[href="https://backstage.ingresse.com"]')) && /Google Authenticator/.test(await p.textContent('#form details[data-parte="2"]')), 'Ingresse: link do cadastro e passo a passo com o Google Authenticator');
    await p.fill('[data-k="ingresse_emails"]', 'ana@ficha.test, producao@ficha.test');
    m = await salvarParte(2);
    ok(/Feito: Parte salva/.test(m) && /Esperando a equipe liberar/.test(await p.textContent('#form details[data-parte="2"]')), 'e-mails da Ingresse salvos: aguardando a equipe liberar');

    // Parte 4: dados para contrato
    await abrirParte(3);
    await p.fill('[data-k="ct_documento"]', '123'); m = await salvarParte(3);
    ok(/Atenção/.test(m) && /CPF ou CNPJ/.test(m), 'CPF/CNPJ inválido é apontado ao salvar a parte');
    await abrirParte(3);
    for (const [k, v] of [['ct_nome', 'Ana Maria Ficha'], ['ct_documento', CPF], ['ct_endereco', 'Rua das Flores, 10, Recife/PE'], ['ct_cep', '50000-000'], ['ct_email', 'ana@ficha.test'], ['whatsapp', '(81) 90000-0000'], ['pg_titular', 'Ana Maria Ficha'], ['pg_pix', 'ana@ficha.test']]) await p.fill(`[data-k="${k}"]`, v);
    m = await salvarParte(3);
    ok(/Feito: Parte salva/.test(m) && await parteOk(3), 'parte 4 (dados para contrato) completa');

    // Parte 5: campanha
    await abrirParte(4);
    await p.fill('[data-k="release"]', 'Ana Ficha é cantora e compositora. '.repeat(8));
    await p.setInputFiles('[data-enviar-arquivo="ficha_fotos"]', arquivo('foto-ana.jpg', 'image/jpeg'));
    await p.waitForFunction(() => /foto-ana\.jpg/.test(document.querySelector('[data-campo="_arq_fotos"]')?.textContent || ''), null, { timeout: 8000 });
    await abrirParte(4); m = await salvarParte(4);
    ok(/Feito: Parte salva/.test(m) && /5 de 5 partes completas/.test(await p.textContent('[data-progresso]')), 'parte 5 (release e fotos) completa: 5 de 5');
    ok(/Ficha completa/.test(await p.textContent('#faltaEnviar')), 'aviso de ficha completa no fim da ficha');
    await p.click('#salvar'); await p.waitForFunction(() => /Ficha salva/.test(document.querySelector('#ferr')?.textContent || ''), null, { timeout: 8000 });
    let d = await db();
    ok(d.insc['u-ana'].dados.ct_nome === 'Ana Maria Ficha' && !('ct_documento' in d.insc['u-ana'].dados) && !('pg_pix' in d.insc['u-ana'].dados), 'na ficha aberta à equipe: nome completo sim; CPF e Pix não');
    ok(d.sens?.['u-ana']?.ct_documento === CPF && d.sens['u-ana'].pg_pix === 'ana@ficha.test', 'CPF e Pix guardados à parte (dados sensíveis)');
    ok((d.insc['u-ana'].dados.sensiveis_ok || []).includes('ct_documento') && (d.insc['u-ana'].dados.restricoes_alimentares || []).join() === 'vegano,sem_gluten', 'a equipe sabe que o CPF está preenchido (sem ver o valor) e lê as restrições alimentares');
    const st0 = d.insc['u-ana'].status;
    await p.fill('[data-k="necessidades"]', 'Mudou: duas cadeiras sem braço.').catch(async () => { await abrirParte(0); await p.fill('[data-k="necessidades"]', 'Mudou: duas cadeiras sem braço.'); });
    await p.click('#salvar'); await p.waitForTimeout(500); d = await db();
    ok(d.insc['u-ana'].dados.necessidades === 'Mudou: duas cadeiras sem braço.' && d.insc['u-ana'].status === st0 && !/curadoria|aprovação pendente/i.test(await app()), 'mudar a ficha depois de completa salva direto e não volta para fila de aprovação');
    await ir('passos'); ok(!!(await p.$('#fichaCompleta')) && /Ficha completa · sem contrato/.test(await p.textContent('#etapaConta')), 'Próximos passos: ficha completa, aguardando a data e o contrato');
    ok(!!(await p.$('[data-ingresse-espera]')), 'Próximos passos: Ingresse esperando a equipe liberar');

    // ---------- 2. turnê: a logística passa a ser exigida ----------
    const dia = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
    await como(ANA, { datasP: [{ id: 'dp-turne', dia, abertura: '20:00', produto: 'Turnê', casa_nome: 'Casa Turnê', cidade: 'Recife/PE', status: 'confirmada', artistas: [{ nome: 'Ana Ficha', user_id: 'u-ana', ordem: 1 }] }] });
    ok(!!(await p.$('[data-turne-aviso]')) && /Turnê: falta a logística/.test(await app()), 'com data de Turnê: Próximos passos pede a logística de quem viaja');
    await p.click('[data-ir-ficha="viajantes"]'); await p.waitForSelector('#form [data-turne]');
    ok(!(await parteOk(1)) && /Logística da turnê/.test(await p.textContent('#faltaEnviar')), 'na ficha, a parte Equipe deixa de estar completa até preencher a logística');
    const linhas = await p.$$('[data-viaj-linha]');
    ok(linhas.length === 3, `uma linha por pessoa da equipe (${linhas.length})`);
    const pessoa = async (i, nome, cpf, rg, nasc, cid) => { const l = `[data-viaj-linha="${i}"]`; await p.fill(`${l} [data-vj="nome"]`, nome); await p.fill(`${l} [data-vj="cpf"]`, cpf); await p.fill(`${l} [data-vj="rg"]`, rg); await p.fill(`${l} [data-vj="nascimento"]`, nasc); await p.fill(`${l} [data-vj="cidade"]`, cid); };
    await pessoa(0, 'Ana Maria Ficha', CPF, '1234567', '01/02/1990', 'Recife/PE');
    await pessoa(1, 'Bia Produtora', CPF2, '7654321', '03/04/1988', 'Olinda/PE');
    m = await salvarParte(1);
    ok(/Feito: Parte salva/.test(m) && await parteOk(1), 'logística preenchida: parte Equipe completa de novo');
    d = await db();
    ok(d.insc['u-ana'].dados.viajantes?.[1]?.nome === 'Bia Produtora' && !JSON.stringify(d.insc['u-ana'].dados).includes(CPF2) && d.sens['u-ana'].viajantes_docs?.[1]?.cpf === CPF2, 'nomes de quem viaja na ficha; CPF, RG e nascimento só nos dados sensíveis');
    await ir('passos'); ok(!(await p.$('[data-turne-aviso]')), 'Próximos passos sem o aviso de logística depois de preencher');

    // ---------- 3. Ingresse: tarefa da Agenda e aviso de volta ao artista ----------
    await como({ id: 'u-isa', email: 'isa@ficha.test', nome: 'Isa Agenda', tipo: 'equipe', areas: ['agenda'] });
    const iid = (await db()).insc['u-ana'].id;
    await ir('hoje'); await p.waitForSelector(`[data-abrir="ingresse:${iid}"]`, { timeout: 8000 });
    const hoje = await app();
    ok(/Dar acesso na Ingresse/.test(hoje) && /dar acesso na Ingresse a ana@ficha\.test, producao@ficha\.test nos eventos de Ana Ficha/.test(hoje), 'Para você da Agenda: "dar acesso na Ingresse a <e-mails> nos eventos de <artista>"');
    await p.click(`[data-abrir="ingresse:${iid}"]`); await p.waitForSelector('#dlg[open] [data-ingresse-marcar]');
    const dlgIsa = await p.textContent('#dlgIn');
    ok(dlgIsa.includes(CPF) && dlgIsa.includes('Bia Produtora') && dlgIsa.includes(CPF2), 'Agenda lê a ficha completa, com CPF e documentos de quem viaja');
    await p.click('[data-ingresse-marcar]'); await p.waitForFunction(() => /Acesso marcado/.test(document.querySelector('#derr')?.textContent || ''), null, { timeout: 8000 });
    ok(true, 'Agenda marca "Já dei o acesso na Ingresse"');
    await p.evaluate(() => document.querySelector('#dlg').close()); await ir('hoje');
    ok(!/nos eventos de Ana Ficha/.test(await app()), 'a tarefa sai do Para você depois de marcada');

    // ---------- 4. contrato automático com os dados novos (Agenda) ----------
    await ir('documentos'); await p.waitForSelector('#contrAuto');
    await p.click('#contrAuto details:has(#mcNome) summary'); await p.fill('#mcNome', 'Artista ficha nova'); await p.fill('#mcTexto', MODELO); await p.click('#mcOk');
    await p.waitForSelector('[data-ct-mod-editar]');
    const conta = await p.$eval('#ctConta', (s) => [...s.options].find((o) => /Ana Ficha/.test(o.textContent))?.value);
    await p.selectOption('#ctConta', conta); await p.selectOption('#ctMod', { label: 'Artista ficha nova' }); await p.click('#ctPrep');
    await p.waitForSelector('[data-ct-campo="cpf_cnpj"]');
    const val = (k) => p.inputValue(`[data-ct-campo="${k}"]`);
    ok(await val('nome_completo_ou_razao_social') === 'Ana Maria Ficha' && await val('cpf_cnpj') === CPF && await val('endereco_completo') === 'Rua das Flores, 10, Recife/PE' && await val('cep') === '50000-000', 'contrato puxa nome completo, CPF/CNPJ, endereço e CEP da ficha');
    ok(await val('e_mail') === 'ana@ficha.test' && await val('whatsapp') === '(81) 90000-0000' && await val('chave_pix') === 'ana@ficha.test' && await val('titular_da_conta') === 'Ana Maria Ficha', 'contrato puxa e-mail, telefone, Pix e titular da ficha');

    // ---------- 5. Marketing e Operações leem a ficha, sem CPF/RG/banco ----------
    for (const [pf, area] of [[{ id: 'u-bruno', email: 'bruno@ficha.test', nome: 'Bruno Mkt', tipo: 'equipe', areas: ['marketing'] }, 'Marketing'], [{ id: 'u-gui', email: 'gui@ficha.test', nome: 'Gui Op', tipo: 'equipe', areas: ['operacoes'] }, 'Operações']]) {
      await como(pf);
      const abasEq = await p.$$eval('[data-aba]', (xs) => xs.map((x) => x.dataset.aba));
      ok(abasEq.includes('g_artistas'), `${area}: menu tem Artistas (fichas para o handoff)`);
      await ir('fichas_artistas'); await p.waitForSelector('table[data-tbl="fichasArt"]');
      await p.click('table[data-tbl="fichasArt"] tbody tr:has-text("Ana Ficha")'); await p.waitForSelector('#dlg[open] #dlgIn');
      const t = await p.textContent('#dlgIn');
      ok(/Formação musical e parte técnica/.test(t) && /Bia Produtora/.test(t) && /amendoim/.test(t) && /Vegano/.test(t) && /rider-ana\.pdf/.test(t), `${area}: lê formação, rider, equipe, restrições e quem viaja`);
      ok(!t.includes(CPF) && !t.includes(CPF2) && !t.includes('Rua das Flores') && !/ana@ficha\.test<\/dd>.*Chave Pix/.test(t) && /só Agenda e administração veem/.test(t), `${area}: não vê CPF, RG, endereço nem dados bancários (só "preenchido")`);
      ok(!(await p.$('#dlgIn [data-ingresse-marcar]')) && !(await p.$('#dlgIn #parecer')) && !(await p.$('#dlgIn [data-decisao]')), `${area}: só leitura (sem marcar Ingresse nem mudar a situação)`);
      await p.evaluate(() => document.querySelector('#dlg').close());
    }

    // ---------- 6. o artista vê o aviso da Ingresse ----------
    await como(ANA);
    ok(!!(await p.$('[data-ingresse-ok]')) && /você já consegue acompanhar as vendas/i.test(await app()), 'artista vê "você já consegue acompanhar as vendas"');
    await ir('inscricao'); await abrirParte(2);
    ok(!!(await p.$('#form [data-ingresse-ok]')), 'o aviso também aparece na parte Ingresse da ficha');
    ok(!erros.length, 'sem erro JS ' + erros.join(' | '));
  } catch (e) { ok(false, 'erro no teste: ' + e.message.split('\n')[0]); if (process.argv[2]) await p.screenshot({ path: require('path').join(process.argv[2], 'ficha-artista-erro.png'), fullPage: true }).catch(() => {}); }
  console.log(res.join('\n')); await b.close();
})();
