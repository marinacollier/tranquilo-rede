// Ajuste da reunião de 01/12/2026: o Gui apaga um material antigo (ex.: os dois manuais que viraram um Guia do Franqueado)
// sem depender da Marina. O material some das áreas das casas e das artistas; o histórico fica. Modo demonstração.
const { chromium } = require('playwright');
const B = process.env.BASE || 'http://localhost:8790/'; const res = []; const ok = (c, m) => { res.push((c ? 'OK    ' : 'FALHA ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch(); const erros = []; const antes = new Date(Date.now() - 864e5).toISOString();
  const U = (id, tipo, nome, extra = {}) => [id, { senha: 'segredo123', perfil: { id, email: id + '@teste.invalid', nome, tipo, codigo_acesso: null, vinculo_nome: extra.vinculo || null, criado_em: antes, tutorial_visto_em: antes, senha_definida: true, ...(extra.areas ? { areas: extra.areas } : {}) } }];
  const db = { sessao: null, insc: {}, reg: [], conv: {}, avisos: [], modContr: [], arqs: [], eqc: [], chk: [], contr: [], datasP: [], casas: {},
    usuarios: Object.fromEntries([U('gui', 'equipe', 'Gui Teste', { areas: ['operacoes'] })]) };
  const hub = { materiais: [{ id: 'm1', slug: 'manual-descubra', titulo: 'Manual do Descubra', tipo_material: 'Manual', publico: ['casa'], fonte_url: 'https://exemplo.com/a', ativo: true },
    { id: 'm2', slug: 'guia-franqueado', titulo: 'Guia do Franqueado', tipo_material: 'Manual', publico: ['casa'], fonte_url: 'https://exemplo.com/b', ativo: true }],
    versoes: [{ id: 'v1', material_id: 'm1', versao: '1', publicada_em: antes }, { id: 'v2', material_id: 'm2', versao: '1', publicada_em: antes }] };
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route('**/config.js*', (r) => r.fulfill({ contentType: 'application/javascript', body: 'window.TQ_CONFIG = {};' }));
  await ctx.addInitScript(([d, h]) => { try { localStorage.setItem('tq-consentimento', 'tudo'); localStorage.setItem('tq-sem-trilha', '1'); localStorage.setItem('tq-tutorial-publico', '1'); if (!localStorage.getItem('tq-demo-v1')) localStorage.setItem('tq-demo-v1', d); if (!localStorage.getItem('tq-demo-hub')) localStorage.setItem('tq-demo-hub', h); } catch {} }, [JSON.stringify(db), JSON.stringify(hub)]);
  const q = await ctx.newPage(); q.on('pageerror', (e) => erros.push(e.message)); q.on('dialog', (d) => d.accept());
  try {
    await q.goto(B); await q.waitForSelector('.cidade'); await q.click('#entrar'); await q.waitForSelector('#esenha'); await q.waitForTimeout(300);
    await q.fill('#email', 'gui@teste.invalid'); await q.fill('#esenha', 'segredo123'); await q.click('#eok'); await q.waitForTimeout(800); try { await q.click('[data-tour="pular"]', { timeout: 1500 }); } catch {}
    await q.evaluate(() => { const a = TQConta.areaDe('materiais'); if (a) { S.sub = S.sub || {}; S.sub[a] = 'materiais'; S.aba = a; } else S.aba = 'materiais'; S.matAberto = true; render(); });
    await q.waitForSelector('#maDel', { timeout: 8000 });
    await q.selectOption('#maDel', 'm1'); await q.click('[data-mat-apagar]'); await q.waitForTimeout(300);
    const conf = await q.$('[data-mat-apagar]'); if (conf) { const sim = await q.$('text=Sim, apagar'); if (sim) await sim.click(); } await q.waitForTimeout(900);
    const ativos = await q.evaluate(() => JSON.parse(localStorage.getItem('tq-demo-hub')).materiais.filter((m) => m.ativo !== false).map((m) => m.titulo));
    ok(ativos.length === 1 && ativos[0] === 'Guia do Franqueado', `Gui apaga o manual antigo e fica só o Guia do Franqueado (${ativos.join(', ')})`);
    ok(!(await q.$$eval('#maDel option', (os) => os.map((o) => o.textContent))).some((t) => /Manual do Descubra/.test(t)), 'o material apagado sai da lista');
  } catch (e) { ok(false, 'quebrou: ' + e.message.split('\n')[0]); }
  ok(!erros.length, 'sem erro JS ' + erros.join(' | '));
  console.log(res.join('\n')); await b.close();
})();
