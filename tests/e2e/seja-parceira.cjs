// "Seja uma casa parceira" (briefing do Thales, 30/11/2026): a casa preenche a página pública pelo celular, a origem da
// campanha vai junto, a nota A/B/C sai na hora e a candidata entra na fila de Operações (Gui). Quem não é de Operações
// nem adm não vê a fila. Modo demonstração.
const { chromium, devices } = require('playwright');
const B = process.env.BASE || 'http://localhost:8790/'; const res = []; const ok = (c, m) => { res.push((c ? 'OK    ' : 'FALHA ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch(); const erros = [];
  const antes = new Date(Date.now() - 864e5).toISOString();
  const U = (id, tipo, nome, extra = {}) => [id, { senha: 'segredo123', perfil: { id, email: id + '@teste.invalid', nome, tipo, codigo_acesso: null, vinculo_nome: null, criado_em: antes, tutorial_visto_em: antes, senha_definida: true, ...(extra.areas ? { areas: extra.areas } : {}) } }];
  const db = { sessao: null, insc: {}, reg: [], conv: {}, avisos: [], modContr: [], arqs: [], eqc: [], chk: [], contr: [], datasP: [], casas: {},
    usuarios: Object.fromEntries([U('gui', 'equipe', 'Gui Teste', { areas: ['operacoes'] }), U('isa', 'equipe', 'Isa Teste', { areas: ['agenda'] }), U('bruno', 'equipe', 'Bruno Teste', { areas: ['marketing'] }), U('adm', 'adm', 'Adm Teste')]) };
  // Celular: a página tem de funcionar no tamanho de um iPhone.
  const cel = await b.newContext({ ...devices['iPhone 13'] });
  await cel.route('**/config.js*', (r) => r.fulfill({ contentType: 'application/javascript', body: 'window.TQ_CONFIG = {};' }));
  await cel.addInitScript((d) => { try { if (!localStorage.getItem('tq-demo-v1')) localStorage.setItem('tq-demo-v1', d); } catch {} }, JSON.stringify(db));
  const p = await cel.newPage(); p.on('pageerror', (e) => erros.push(e.message));
  try {
    await p.goto(B + 'seja-parceira.html?utm_source=instagram&utm_medium=social&utm_campaign=sp'); await p.waitForSelector('#f');
    ok(/Seja uma casa parceira do Tranquilo/.test(await p.textContent('h1')), 'página pública abre sem login');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no celular, nada passa da largura da tela');
    ok(/Etapa 1 de 8/.test(await p.textContent('#progresso')), 'formulário em etapas, com progresso (1 de 8)');
    const seguir = async () => { await p.click('#avancar'); await p.waitForTimeout(250); };
    await seguir();
    ok(/Falta: Nome do espaço/.test(await p.textContent('#erro')) && (await p.$$('.q.falta')).length >= 3 && /Etapa 1 de 8/.test(await p.textContent('#progresso')), 'sem preencher, não avança e marca o que falta em cada campo');
    await p.fill('[name="nome_espaco"]', 'Café Sim Teste'); await p.fill('[name="cidade_uf"]', 'Santo André/SP'); await p.check('input[name="tipo"][value="cafe_bar"]');
    ok(!(await p.$('.q.falta input[name="nome_espaco"]')), 'o aviso some assim que a pessoa responde');
    await seguir();
    await p.fill('[name="nome"]', 'Ana Souza'); await p.fill('[name="funcao"]', 'Proprietária'); await p.fill('[name="email"]', 'Ana@CafeSim.com'); await p.fill('[name="whatsapp"]', '11 9888');
    await seguir(); ok(/DDD/.test(await p.textContent('#erro')), 'WhatsApp curto demais: pede o DDD');
    await p.fill('[name="whatsapp"]', '11 98888-7777'); await seguir();
    // "Não é o modelo": as etapas de detalhe somem e sobra só confirmar a privacidade.
    await p.check('input[name="modelo"][value="nao"]'); await p.waitForTimeout(150);
    ok(await p.$eval('#resto', (x) => x.classList.contains('oculto')) && /Etapa 3 de 4/.test(await p.textContent('#progresso')), '"não é o modelo" pula as perguntas de detalhe (3 de 4)');
    await p.check('input[name="modelo"][value="sim"]'); await p.waitForTimeout(150);
    ok(!(await p.$eval('#resto', (x) => x.classList.contains('oculto'))) && /Etapa 3 de 8/.test(await p.textContent('#progresso')), 'quem topa o modelo segue o formulário inteiro');
    await seguir();
    await p.fill('[name="capacidade"]', '90'); await p.check('input[name="publico"][value="sim"]');
    for (const v of ['som', 'mobiliario', 'experiencia']) await p.check(`input[name="recursos"][value="${v}"]`);
    await seguir();
    await p.check('input[name="equipe"][value="social"]'); await p.check('input[name="responsavel"][value="proprietario"]'); await seguir();
    await p.check('input[name="dias_fortes"][value="sex"]'); await p.check('input[name="dias_interesse"][value="qui"]');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'os 7 dias cabem numa linha no celular');
    await p.check('input[name="frequencia"][value="4-7"]'); await p.check('input[name="antecedencia"][value="2m"]'); await seguir();
    await p.check('input[name="implantacao"][value="progressivo"]');
    for (const v of ['frequentadores', 'whatsapp']) await p.check(`input[name="comunidade"][value="${v}"]`);
    await seguir();
    await p.click('#voltar'); await p.waitForTimeout(200);
    ok(await p.isChecked('input[name="implantacao"][value="progressivo"]'), 'voltar uma etapa mantém o que já foi respondido');
    await seguir();
    for (const v of ['rentabilidade', 'ociosos', 'consumidores']) await p.check(`input[name="motivacao"][value="${v}"]`);
    ok(await p.$eval('input[name="motivacao"][value="identidade"]', (x) => x.disabled), 'motivações: no máximo 3');
    // Rascunho: recarregar a página não perde o que foi respondido.
    await p.reload(); await p.waitForSelector('#f'); await p.waitForTimeout(300);
    ok(!(await p.$eval('#retomou', (x) => x.hidden)) && /Etapa 8 de 8/.test(await p.textContent('#progresso')) && (await p.inputValue('[name="nome_espaco"]')) === 'Café Sim Teste', 'recarregou: continua de onde parou');
    await p.click('#enviar'); await p.waitForTimeout(200);
    ok(/privacidade/.test(await p.textContent('#erro')), 'sem aceitar a privacidade, não envia');
    await p.check('input[name="privacidade"]'); await p.click('#enviar'); await p.waitForSelector('#fim:not(.oculto)', { timeout: 5000 });
    ok(/Obrigado pelo seu interesse/.test(await p.textContent('#fim')) && !(await p.evaluate(() => localStorage.getItem('tq-cand-rascunho'))), 'enviado: mostra o agradecimento do Thales e apaga o rascunho');
    const salvo = await p.evaluate(() => JSON.parse(localStorage.getItem('tq-demo-v1')).cand[0]);
    ok(salvo.faixa === 'A' && salvo.origem.utm_source === 'instagram' && salvo.origem.utm_campaign === 'sp', `nota e origem gravadas (${salvo.score} ${salvo.faixa}, ${salvo.origem.utm_source}/${salvo.origem.utm_campaign})`);
    // Portal: o Gui vê a candidata na fila, com WhatsApp pronto, e muda o status.
    const dados = await p.evaluate(() => localStorage.getItem('tq-demo-v1'));
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.route('**/config.js*', (r) => r.fulfill({ contentType: 'application/javascript', body: 'window.TQ_CONFIG = {};' }));
    await ctx.addInitScript((d) => { try { localStorage.setItem('tq-consentimento', 'tudo'); localStorage.setItem('tq-sem-trilha', '1'); localStorage.setItem('tq-tutorial-publico', '1'); if (!localStorage.getItem('tq-demo-v1')) localStorage.setItem('tq-demo-v1', d); } catch {} }, dados);
    const q = await ctx.newPage(); q.on('pageerror', (e) => erros.push(e.message)); q.on('dialog', (d) => d.accept());
    const entrar = async (uid) => { await q.goto(B); await q.waitForSelector('.cidade'); await q.click('#entrar'); await q.waitForSelector('#esenha'); await q.waitForTimeout(300); await q.fill('#email', uid + '@teste.invalid'); await q.fill('#esenha', 'segredo123'); await q.click('#eok'); await q.waitForTimeout(800); try { await q.click('[data-tour="pular"]', { timeout: 1500 }); } catch {} };
    const sair = async () => { await q.click('#sair'); await q.waitForTimeout(300); };
    const ir = (k) => q.evaluate((k) => { const a = TQConta.areaDe(k); if (a) { S.sub = S.sub || {}; S.sub[a] = k; S.aba = a; } else S.aba = k; render(); }, k);
    await entrar('gui'); await ir('candidatas'); await q.waitForSelector('details[data-dobra^="cand:"]', { timeout: 6000 });
    const t = await q.textContent('#app');
    ok(/Fila · 1/.test(t) && /Café Sim Teste/.test(t) && /Muito potencial/.test(await q.textContent('details[data-dobra^="cand:"] summary')) && !/· 100/.test(t), 'Gui: a candidata está na fila como "Muito potencial", sem número');
    await q.click('details[data-dobra^="cand:"] summary'); await q.waitForTimeout(200);
    ok(/Parecer: Vale a atenção do Gui agora/.test(await q.textContent('#app')) && /Topa assumir a operação local/.test(await q.textContent('#app')) && /origem: instagram · sp/.test(await q.textContent('#app')), 'Gui: lê o parecer em palavras e de onde veio');
    ok(/documento de como funciona a parceria/.test(decodeURIComponent(await q.$eval('details[data-dobra^="cand:"] a[href*="wa.me/5511988887777"]', (a) => a.href))), 'Gui: WhatsApp pronto, já com o envio do documento da parceria');
    ok(/WhatsApp: 11 98888-7777/.test(await q.textContent('#app')) && /e-mail: ana@cafesim\.com/i.test(await q.textContent('#app')), 'Gui: vê o WhatsApp e o e-mail da casa');
    await q.click('[data-cand-convidar]'); await q.waitForSelector('#ppForm', { timeout: 5000 });
    const pp = await q.evaluate(() => ({ email: document.getElementById('ppEmail')?.value, nome: document.getElementById('ppNome')?.value, cap: document.querySelector('[data-pp-campo="capacidade"]')?.value, resp: document.querySelector('[data-pp-campo="dono_nome"]')?.value, zap: document.querySelector('[data-pp-campo="whatsapp"]')?.value, qui: document.querySelector('[data-pp-dia="0|4"]')?.checked }));
    ok(pp.nome === 'Café Sim Teste' && /ana@cafesim\.com/i.test(pp.email || '') && pp.cap === '90' && pp.resp === 'Ana Souza' && pp.zap === '11 98888-7777' && pp.qui === true, `Gui: convite abre com a ficha já preenchida pela inscrição (${JSON.stringify(pp)})`);
    await q.evaluate(() => document.getElementById('dlg')?.close());
    await q.selectOption('[data-cand-status]', 'conversa'); await q.waitForTimeout(700);
    ok(/Em conversa/.test(await q.textContent('details[data-dobra^="cand:"] summary')), 'Gui: muda o status para "Em conversa"');
    await q.click('details[data-dobra="cand-links"] summary'); await q.waitForTimeout(150);
    ok(/utm_source=instagram&amp;utm_medium=social&amp;utm_campaign=bh|utm_source=instagram&utm_medium=social&utm_campaign=bh/.test(await q.innerHTML('details[data-dobra="cand-links"]')), 'links por canal prontos para o marketing');
    await sair();
    await entrar('isa'); await ir('hoje'); await q.waitForTimeout(600);
    ok(!/candidatas/.test(await q.evaluate(() => [...document.querySelectorAll('[data-sub]')].map((x) => x.dataset.sub).join(' '))), 'Isa (Agenda) não vê as candidatas');
    await sair();
    await entrar('bruno'); await ir('candidatas'); await q.waitForSelector('details[data-dobra^="cand:"]', { timeout: 6000 });
    ok(/Café Sim Teste/.test(await q.textContent('#app')) && await q.evaluate(() => TQConta.areaDe('candidatas')) === 'g_campanhas' && !(await q.$('[data-cand-status]')) && !(await q.$('[data-cand-convidar]')), 'Bruno (Marketing): vê as candidatas em Campanhas, só para leitura');
    await sair();
    await entrar('adm'); await ir('candidatas'); await q.waitForSelector('.dsp-grid', { timeout: 6000 });
    ok(/1\s*formulários recebidos/.test(await q.textContent('.dsp-grid')) && /1\s*em conversa/.test(await q.textContent('.dsp-grid')), 'adm: indicadores de recebidos e em conversa');
    await sair();
  } catch (e) { ok(false, 'quebrou: ' + e.message.split('\n')[0]); }
  ok(!erros.length, 'sem erro JS ' + erros.join(' | '));
  console.log(res.join('\n')); await b.close();
})();
