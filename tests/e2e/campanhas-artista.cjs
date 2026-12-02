// Campanhas dos artistas na aba Campanhas (reunião com o Bruno, 02/12/2026), no modo demonstração: a campanha do artista
// (passos camp_* de src/regras.js, por formato) aparece para o Marketing e a administração, por data dos próximos 45 dias
// e por artista do line-up, com feitos/total, atrasados pelo D-n, situação e o link para a ficha. Só leitura.
const { chromium } = require('playwright');
const B = process.env.BASE || 'http://localhost:8790/'; const res = []; const ok = (c, m) => { res.push((c ? 'OK    ' : 'FALHA ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch(); const erros = [];
  const ctx = await b.newContext({ viewport: { width: 1280, height: 1400 } });
  await ctx.route('**/config.js*', (r) => r.fulfill({ contentType: 'application/javascript', body: 'window.TQ_CONFIG = {}; window.TQ_INICIO_MODELO = "2000-01-01";' }));
  await ctx.addInitScript(() => { try { localStorage.setItem('tq-consentimento', 'tudo'); localStorage.setItem('tq-sem-trilha', '1'); localStorage.setItem('tq-dp-aberto', '1'); localStorage.setItem('tq-tutorial-publico', '1'); } catch {} });
  const p = await ctx.newPage(); p.on('pageerror', (e) => erros.push(e.message)); p.on('dialog', (d) => d.accept());
  const pular = async () => { try { await p.waitForSelector('.tour-caixa', { timeout: 2500 }); await p.click((await p.$('[data-tour="pular"]')) ? '[data-tour="pular"]' : '[data-tour="avancar"]'); } catch {} };
  const ir = async (k) => { await p.evaluate((k) => { const a = TQConta.areaDe?.(k); if (a && a !== k) { S.sub = S.sub || {}; S.sub[a] = k; S.aba = a; } else S.aba = k; render(); }, k); await p.waitForTimeout(700); };
  // Mesmo "hoje" do portal (horário de Brasília).
  const dia = (n) => new Date(Date.now() - 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
  const linhas = () => p.$$eval('table[data-tbl="campArt"] tbody tr', (trs) => trs.map((tr) => ({ txt: tr.innerText, sit: tr.querySelector('[data-camp-art-sit]')?.dataset.campArtSit })));
  const semear = (sessao, areas) => p.evaluate(([sessao, areas, D]) => {
    const agora = new Date().toISOString(), u = {}, insc = {};
    const conta = (id, nome, tipo, extra = {}) => { u[id] = { senha: 'segredo123', perfil: { id, email: id + '@camp.teste', nome, tipo, codigo_acesso: null, vinculo_nome: ['equipe', 'adm'].includes(tipo) ? null : nome, criado_em: agora, senha_portal: true, ...extra } }; };
    conta('mk', 'Bruno (demo)', 'equipe', { areas });
    conta('adm', 'Adm (demo)', 'adm');
    conta('casa', 'Casa Campanha', 'casa');
    [['lia', 'Lia Moreno'], ['teo', 'Teo Atrasado']].forEach(([id, nome]) => { conta(id, nome, 'artista'); insc[id] = { id: 'i-' + id, user_id: id, status: 'aprovada', dados: { nome_artistico: nome, cidade_base: 'Recife', estado: 'PE', ...(id === 'teo' ? { whatsapp: '(81) 99999-0000' } : {}) }, criado_em: agora }; });
    const data = (id, n, produto, artistas, status = 'confirmada') => ({ id, dia: D[n], casa_id: 'c1', casa_nome: 'Casa Campanha', produto, cidade: 'Recife/PE', abertura: '19:00', status, criado_em: agora,
      artistas: artistas.map(([nome, user_id], i) => ({ nome, user_id, ordem: i + 1 })) });
    const datasP = [
      data('dA', 'a', 'Descubra', [['Lia Moreno', 'lia'], ['Nara Sem Conta', null], ['Teo Atrasado', 'teo']]),
      data('dB', 'b', 'Apresenta', [['Lia Moreno', 'lia']]),
      data('dC', 'c', 'Descubra', [['Lia Moreno', 'lia']]),               // fora dos 45 dias
      data('dD', 'd', 'Descubra', [['Teo Atrasado', 'teo']], 'cancelada'), // cancelada
    ];
    // A Lia marcou, nos passos da data A, o OK, os 15 convites e o anúncio (D-20, D-15 e D-14, todos já vencidos).
    const chk = ['camp_ok', 'camp_convites', 'camp_anuncio'].map((item) => ({ user_id: 'lia', evento_id: 'p:dA', item, feito: true, atualizado_em: agora }));
    localStorage.setItem('tq-demo-v1', JSON.stringify({ usuarios: u, insc, casas: { casa: { id: 'c1', user_id: 'casa', status: 'habilitada', dados: { nome: 'Casa Campanha', cidade_uf: 'Recife/PE' }, criado_em: agora } },
      chk, reg: [], sessao, conv: {}, avisos: [], modContr: [], contr: [], datasP }));
  }, [sessao, areas, { a: dia(11), b: dia(40), c: dia(60), d: dia(20) }]);
  try {
    await p.goto(B); await p.waitForSelector('.cidade'); await p.keyboard.press('Escape');
    // 1. Marketing (Bruno): a aba Campanhas mostra a seção "Campanhas dos artistas".
    await semear('mk', ['marketing']);
    await p.reload(); await p.waitForTimeout(900); await pular(); await p.keyboard.press('Escape');
    await ir('campanhas'); await p.waitForSelector('#campArt', { timeout: 6000 });
    const app = await p.textContent('#app');
    ok(/Campanhas dos artistas/.test(app) && /Campanhas das casas/.test(app), 'Marketing: a aba Campanhas mostra as campanhas das casas e a seção "Campanhas dos artistas"');
    await p.waitForSelector('table[data-tbl="campArt"]', { timeout: 6000 });
    const L = await linhas();
    const de = (nome, d) => L.find((l) => l.txt.includes(nome) && l.txt.includes(d.slice(8, 10) + '/' + d.slice(5, 7)));
    ok(L.filter((l) => /Lia Moreno|Teo Atrasado|Nara Sem Conta/.test(l.txt)).length === 4, `uma linha por artista do line-up nas datas dos próximos 45 dias, sem a data de 60 dias nem a cancelada (${L.length} linhas)`);
    const lia = de('Lia Moreno', dia(11));
    ok(lia && /3\/6 feitos/.test(lia.txt) && lia.sit === 'em_dia', `Lia Moreno (Descubra): 3 de 6 passos da campanha feitos, em dia (${lia?.txt.replace(/\s+/g, ' ')})`);
    ok(lia && /D-10/.test(lia.txt) && /Momentos 2 a 5/.test(lia.txt), 'Lia Moreno: próximo passo com o D-n e o prazo (Momentos 2 a 5, D-10)');
    const teo = de('Teo Atrasado', dia(11));
    ok(teo && teo.sit === 'atrasada' && /0\/6 feitos/.test(teo.txt) && /D-20/.test(teo.txt) && /D-15/.test(teo.txt) && /D-14/.test(teo.txt), `Teo: campanha atrasada, com os 3 passos vencidos pelo D-n (${teo?.txt.replace(/\s+/g, ' ')})`);
    const nara = de('Nara Sem Conta', dia(11));
    ok(nara && nara.sit === 'sem_conta' && /sem ficha/.test(nara.txt), 'Nara (no line-up sem conta): "artista sem conta", sem ficha');
    const liaB = de('Lia Moreno', dia(40));
    ok(liaB && liaB.sit === 'nao_comecou' && /0\/5 feitos/.test(liaB.txt) && /D-35/.test(liaB.txt), `Lia Moreno (Apresenta, 40 dias): campanha do Apresenta (5 passos), não começou, próximo D-35 (${liaB?.txt.replace(/\s+/g, ' ')})`);
    ok(/1\s*com campanha atrasada/.test(await p.innerText('#app')) && /1\s*sem conta no portal/.test(await p.innerText('#app')), 'resumo: 1 artista com campanha atrasada e 1 sem conta');
    ok(!(await p.$$('table[data-tbl="campArt"] input, table[data-tbl="campArt"] [data-marcar], table[data-tbl="campArt"] [data-camp-feito]')).length, 'só leitura: a seção não tem caixa de "Feito"');
    const cobrar = await p.$$eval('table[data-tbl="campArt"] tbody tr', (trs) => trs.map((tr) => ({ txt: tr.innerText, href: tr.querySelector('[data-camp-art-cobrar]')?.getAttribute('href') || '' })));
    const cTeo = cobrar.find((l) => /Teo Atrasado/.test(l.txt) && l.href);
    const msg = cTeo ? decodeURIComponent(cTeo.href.split('text=')[1] || '') : '';
    ok(cTeo && /^https:\/\/wa\.me\/5581999990000\?text=/.test(cTeo.href) && /Teo Atrasado/.test(msg) && /3 passos pendentes/.test(msg) && /D-20/.test(msg), 'Cobrar no WhatsApp: Teo (atrasado) tem o botão, com o número da ficha e a mensagem com os passos vencidos');
    ok(!cobrar.some((l) => /Nara Sem Conta/.test(l.txt) && l.href), 'Cobrar no WhatsApp: artista sem conta não tem o botão');
    ok(cobrar.some((l) => /Lia Moreno/.test(l.txt) && /não começou/i.test(l.txt) && /\(escolher contato\)/.test(l.txt)), 'Cobrar no WhatsApp: Lia (não começou, sem número) tem o botão com "(escolher contato)"');
    await p.click('[data-camp-art-filtro="atrasadas"]'); await p.waitForTimeout(200);
    const so = await linhas();
    ok(so.length === 1 && so[0].sit === 'atrasada' && /Teo Atrasado/.test(so[0].txt), `filtro "Só atrasadas": só a campanha do Teo (${so.length} linha)`);
    await p.click('[data-camp-art-filtro="todas"]'); await p.waitForTimeout(200);
    ok((await linhas()).filter((l) => /Lia Moreno|Teo Atrasado|Nara Sem Conta/.test(l.txt)).length === 4, 'filtro "Todas" volta as 4 linhas');
    // 1b. Hoje do Marketing: bloco "Cobrar campanha de artista atrasada" com o Teo; a Agenda (Isa) não vê.
    await ir('hoje'); await p.waitForTimeout(500);
    const hojeMk = await p.textContent('#app');
    ok(/Cobrar campanha de artista atrasada/.test(hojeMk) && /Teo Atrasado/.test(hojeMk) && /3 passos atrasados/.test(hojeMk), 'Hoje do Marketing: bloco "Cobrar campanha de artista atrasada" com o Teo (3 passos atrasados)');
    await semear('mk', ['agenda']);
    await p.reload(); await p.waitForTimeout(900); await pular(); await p.keyboard.press('Escape');
    await ir('hoje'); await p.waitForTimeout(500);
    ok(!/Cobrar campanha de artista atrasada/.test(await p.textContent('#app')), 'Hoje da Agenda (Isa): sem o bloco de campanha de artista');
    await semear('mk', ['marketing']);
    await p.reload(); await p.waitForTimeout(900); await pular(); await p.keyboard.press('Escape');
    await ir('campanhas'); await p.waitForSelector('table[data-tbl="campArt"]', { timeout: 6000 });
    // 2. Link para a ficha do artista.
    await p.click('table[data-tbl="campArt"] [data-abrir="insc:i-lia"]'); await p.waitForTimeout(700);
    ok(await p.evaluate(() => document.querySelector('#dlg')?.open) && /Lia Moreno/.test(await p.textContent('#dlg')), '"Abrir a ficha" abre a ficha da Lia Moreno');
    await p.evaluate(() => document.querySelector('#dlg')?.open && document.querySelector('#dlg').close());
    // 3. Administração também vê.
    await semear('adm', null);
    await p.reload(); await p.waitForTimeout(900); await pular(); await p.keyboard.press('Escape');
    await ir('campanhas'); await p.waitForSelector('table[data-tbl="campArt"]', { timeout: 6000 });
    ok((await linhas()).filter((l) => /Lia Moreno|Teo Atrasado|Nara Sem Conta/.test(l.txt)).length === 4, 'administração vê as campanhas dos artistas');
    // 4. Celular: sem rolagem horizontal da página.
    await p.setViewportSize({ width: 390, height: 900 }); await p.waitForTimeout(400);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'celular: a seção não cria rolagem horizontal na página');
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT, fullPage: true });
  } catch (e) { ok(false, 'quebrou: ' + e.message.split('\n')[0]); }
  ok(!erros.length, 'sem erro JS ' + erros.join(' | '));
  console.log(res.join('\n')); await b.close();
})();
