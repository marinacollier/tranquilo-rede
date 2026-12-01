// Cidade e estado (pedido da Marina, 18/11/2026), no modo demonstração (sem banco): primeiro o estado (27 UFs), depois
// a cidade com busca só daquele estado (base do IBGE em cidades.json, carregada sob demanda). Escolher "Campinas - SP"
// na busca já marca a UF. As chaves gravadas continuam as mesmas: cidade_base + estado na artista, cidade_uf na casa.
const { chromium } = require('playwright');
const B = process.env.BASE || 'http://localhost:8790/'; const res = []; const ok = (c, m) => { res.push((c ? 'OK    ' : 'FALHA ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch(); const erros = [];
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route('**/config.js*', (r) => r.fulfill({ contentType: 'application/javascript', body: 'window.TQ_CONFIG = {}; window.TQ_INICIO_MODELO = "2000-01-01";' }));
  await ctx.addInitScript(() => { try { localStorage.setItem('tq-consentimento', 'tudo'); localStorage.setItem('tq-sem-trilha', '1'); localStorage.setItem('tq-dp-aberto', '1'); localStorage.setItem('tq-tutorial-publico', '1'); } catch {} });
  const p = await ctx.newPage(); p.on('pageerror', (e) => erros.push(e.message)); p.on('dialog', (d) => d.accept());
  let pedidosBase = 0; p.on('request', (r) => { if (/cidades\.json/.test(r.url())) pedidosBase++; });
  const pular = async () => { try { await p.waitForSelector('.tour-caixa', { timeout: 2500 }); await p.click((await p.$('[data-tour="pular"]')) ? '[data-tour="pular"]' : '[data-tour="avancar"]'); } catch {} };
  const ir = async (k) => { await p.evaluate((k) => { const a = TQConta.areaDe?.(k); if (a) { S.sub = S.sub || {}; S.sub[a] = k; S.aba = a; } else S.aba = k; render(); }, k); await p.waitForTimeout(600); };
  const db = () => p.evaluate(() => JSON.parse(localStorage.getItem('tq-demo-v1')));
  const criar = async (tipo, nome, email) => {
    await p.click('#entrar'); await p.click('[data-entrada="criar"]'); await p.waitForSelector('#enome');
    await p.click(`label:has(input[name="tipoNovo"][value="${tipo}"])`); await p.waitForTimeout(200);
    await p.fill('#enome', nome); await p.fill('#email', email); await p.fill('#esenha', 'segredo123'); await p.press('#esenha', 'Enter'); await p.waitForTimeout(800); await pular();
  };
  const opcoes = (sel) => p.$eval(sel, (el) => [...(el.list?.options || [])].map((o) => o.value));
  try {
    // A base do IBGE no site publicado (dist): 27 UFs, ~5.570 municípios.
    const base = await (await p.request.get(B + 'cidades.json')).json();
    const total = Object.values(base).reduce((n, l) => n + l.length, 0);
    ok(Object.keys(base).length === 27 && total >= 5560 && base.SP.includes('Campinas') && base.DF.includes('Brasília'), `cidades.json no site: 27 UFs e ${total} municípios`);
    await p.goto(B); await p.waitForSelector('.cidade'); await p.keyboard.press('Escape');
    ok(pedidosBase === 0, 'a base de cidades não carrega na página inicial (só sob demanda)');
    // ---------- Artista (01/12/2026): a ficha nova não pede cidade nem estado (saíram com a curadoria) ----------
    await criar('artista', 'Lia Cidades', 'lia@cidades.com');
    await ir('inscricao'); await p.waitForSelector('#form details[data-parte]');
    ok(!(await p.$('#form [data-k="estado"]')) && !(await p.$('#form [data-k="cidade_base"]')), 'artista: a ficha não pede mais estado e cidade onde mora');
    await p.waitForTimeout(500);
    ok(pedidosBase === 0, `sem campo de cidade na ficha do artista, a base de cidades não carrega (${pedidosBase} pedido)`);
    await ir('conta'); await p.click('#sairConta'); await p.waitForTimeout(400);
    // ---------- Casa: Cidade/UF num campo só ("Cidade/UF") ----------
    await criar('casa', 'Dono Cidades', 'dono@cidades.com');
    await ir('cadastro_casa'); await p.waitForSelector('#form details[data-parte]');
    ok(!!(await p.$('#form [data-fcid] [data-fcid-uf]')) && !!(await p.$('#form [data-fcid] [data-k="cidade_uf"]')), 'casa: Cidade/UF vira estado + cidade com busca');
    await p.waitForTimeout(500); ok(pedidosBase === 1, `a base carrega quando o formulário com cidade aparece (${pedidosBase} pedido)`);
    // Sem acento vira o nome oficial ao sair do campo (antes testado na ficha do artista, que não tem mais cidade).
    await p.selectOption('#form [data-fcid-uf]', 'PE'); await p.fill('#form [data-k="cidade_uf"]', 'jaboatao dos guararapes'); await p.press('#form [data-k="cidade_uf"]', 'Tab'); await p.waitForTimeout(300);
    ok(/Jaboatão dos Guararapes/.test(await p.inputValue('#form [data-k="cidade_uf"]')), 'sem acento: ao sair do campo vira o nome oficial do IBGE');
    await p.selectOption('#form [data-fcid-uf]', 'SC'); await p.waitForTimeout(300);
    ok(/Cidade\/UF: escolha a cidade/.test(await p.textContent('#faltaEnviar')), 'só o estado: pede a cidade');
    await p.fill('#form [data-k="cidade_uf"]', 'itajai'); await p.press('#form [data-k="cidade_uf"]', 'Tab'); await p.waitForTimeout(1700);
    const dC = Object.values((await db()).casas)[0]?.dados || {};
    ok(dC.cidade_uf === 'Itajaí/SC', `casa: grava "Cidade/UF" como antes (${dC.cidade_uf})`);
    ok(!/Cidade\/UF/.test(await p.textContent('#faltaEnviar')), 'casa: com estado e cidade, Cidade/UF sai do que falta');
    // Ficha antiga com cidade sem UF: aparece na cidade e pede o estado.
    await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('tq-demo-v1')); const c = Object.values(d.casas)[0]; c.dados.cidade_uf = ''; c.dados.cidade = 'Recife'; delete c.dados.estado; localStorage.setItem('tq-demo-v1', JSON.stringify(d)); });
    await p.reload(); await p.waitForTimeout(800); await pular(); await ir('cadastro_casa'); await p.waitForSelector('#form details[data-parte]'); await p.waitForTimeout(400);
    ok(await p.inputValue('#form [data-k="cidade_uf"]') === 'Recife' && await p.inputValue('#form [data-fcid-uf]') === '' && /Cidade\/UF: escolha o estado/.test(await p.textContent('#faltaEnviar')), 'ficha antiga só com a cidade: mostra a cidade e pede o estado');
    // Celular: estado e cidade um embaixo do outro, sem rolagem lateral.
    await p.setViewportSize({ width: 375, height: 800 }); await p.waitForTimeout(200);
    ok(await p.$eval('#form [data-fcid]', (e) => { const [u, c] = [e.querySelector('select'), e.querySelector('input')].map((x) => x.getBoundingClientRect()); return e.getBoundingClientRect().right <= innerWidth && c.top >= u.bottom - 1; }), 'celular: estado e cidade um embaixo do outro, dentro da tela');
  } catch (e) { ok(false, 'quebrou: ' + e.message.split('\n')[0]); }
  ok(!erros.length, 'sem erro JS ' + erros.join(' | '));
  console.log(res.join('\n')); await b.close();
})();
