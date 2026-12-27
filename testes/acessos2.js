// Acessos (v53): Confiança dá acessos (códigos BD2 em cadeia), retirar, registo. Só chaves e artigos INVENTADOS.
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
let ENC = null;
const srv = http.createServer((q, r) => {
  const u = q.url.split('?')[0];
  if (u === '/teste.enc') { if (!ENC) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(ENC); }
  if (u === '/erro.enc') { r.writeHead(500); return r.end(); }
  if (u === '/artigos.csv') { r.writeHead(404); return r.end(); }
  const f = path.join(root, u === '/' ? 'index.html' : u); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  const t = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' }[path.extname(f)] || 'text/plain';
  r.writeHead(200, { 'Content-Type': t }); r.end(fs.readFileSync(f));
}).listen(8221);
let fl = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fl++; };
const B = 'http://localhost:8221/';
const csv = (n, p) => ['Código de barras;Código artigo;Descrição;Preço 1;Balança;Taxas;Stock Arm 1;Stock Arm 3;Qtd embalagem;Preço linha']
  .concat(Array.from({ length: n }, (_, i) => '560000000' + String(1000 + i) + ';T' + i + ';ARTIGO TESTE ' + i + ';' + p + ',99;;;' + (i % 7) + ';' + (i % 3 - 1) + ';;')).join('\r\n');
const b64u = b => Buffer.from(b).toString('base64url');
const mexer = (cod, f) => { const pt = cod.split('.'); const pl = JSON.parse(Buffer.from(pt[1], 'base64url')); f(pl); pt[1] = b64u(Buffer.from(JSON.stringify(pl))); return pt.join('.'); };

(async () => {
  const S = globalThis.crypto.subtle;
  const kp = await S.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const sk = await S.exportKey('jwk', kp.privateKey), pk = await S.exportKey('jwk', kp.publicKey);
  const PUB = { kty: 'EC', crv: 'P-256', x: pk.x, y: pk.y }, K = b64u(crypto.getRandomValues(new Uint8Array(32)));
  const DONO = 'BD1D.' + b64u(Buffer.from(JSON.stringify({ n: 'Dono Teste', k: K, sk: { kty: sk.kty, crv: sk.crv, x: sk.x, y: sk.y, d: sk.d } })));
  const b = await chromium.launch(); const er = [];
  const ctx = async () => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 } });
    await c.addInitScript(pub => { window.__acessoTeste = null; window.__acPubTeste = pub; window.__listaUrlTeste = '/teste.enc'; window.open = u => { window.__aberto = u; }; }, PUB);
    const p = await c.newPage(); p.on('pageerror', e => er.push(e.message)); return p;
  };
  const entrar = async cod => { const p = await ctx(); await p.goto(B + '#acesso=' + cod); await p.waitForTimeout(1600); return p; };
  const bloq = p => p.evaluate(() => { const e = document.getElementById('ac-bloq'); return !!e && e.style.display !== 'none'; }).catch(() => false);
  const ler = (p, cod) => p.evaluate(async c => { try { const a = await acLerCodigo(c); return { ok: true, a }; } catch (e) { return { ok: false, m: e.message }; } }, cod);

  // dono publica uma lista
  const d = await entrar(DONO);
  ok(await d.evaluate(() => acesso && acesso.t === 'dono'), 'dono entra');
  ENC = await d.evaluate(async c => (await acTrancar(c)).texto, csv(150, 2));

  // ---- Task 1: códigos BD2 em cadeia ----
  const ANA = await d.evaluate(() => acCriarCodigo({ n: 'Ana', t: 'conf' }));
  ok(ANA.startsWith('BD2.'), 'código novo é BD2');
  const a = await entrar(ANA);
  ok(await a.evaluate(() => acesso && acesso.t === 'conf' && acesso.ch.length === 0 && acesso.de === 'dono' && !!acesso.id && artigos.length === 150), 'dono dá Confiança BD2 a Ana: entra e acesso.ch.length===0, acesso.de==="dono"');
  ok(await a.evaluate(() => acPodeDar()), 'Confiança pode dar acessos');
  const BRUNO = await a.evaluate(() => acCriarCodigo({ n: 'Bruno', t: 'conf' }));
  const br = await entrar(BRUNO);
  ok(await br.evaluate(() => acesso.t === 'conf' && acesso.ch.length === 1 && acesso.dn === 'Ana' && artigos.length === 150), 'Ana dá Confiança a Bruno: Bruno entra, acesso.ch.length===1, acesso.dn==="Ana"');
  const CARLA = await br.evaluate(() => acCriarCodigo({ n: 'Carla', t: 'temp', p: ['inv'], e: Date.now() + 2 * 36e5 }));
  const ca = await entrar(CARLA);
  ok(await ca.evaluate(() => acesso.t === 'temp' && acesso.ch.length === 2 && acesso.p.join() === 'inv' && acPode('inv') && !acPode('precos')), 'Bruno dá temporário só Contagem a Carla: entra, só Contagem, acesso.ch.length===2');
  ok(await ca.evaluate(() => !acPodeDar()), 'temporário não pode dar acessos');
  ok(await ca.evaluate(() => artigos.length === 150), 'temporário dado por Confiança abre a lista publicada nesse dia');
  ok(await ca.evaluate(() => JSON.stringify(acCadeiaIds()) === JSON.stringify(acesso.ch.map(c => JSON.parse(new TextDecoder().decode(acUnB64(c.d))).id).concat([acesso.id]))), 'acCadeiaIds devolve a cadeia e o próprio id');
  // alterações à mão
  let r = await ler(d, mexer(BRUNO, pl => { pl.n = 'Outro'; }));
  ok(!r.ok && /não é válido/.test(r.m), 'código com nome trocado à mão: «Este código não é válido»');
  r = await ler(d, mexer(CARLA, pl => { pl.p = ['inv', 'cmp']; }));
  ok(!r.ok && /não é válido/.test(r.m), 'temporário com mais permissões à mão: recusado');
  const kp2 = await S.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']); const pk2 = await S.exportKey('jwk', kp2.publicKey);
  r = await ler(d, mexer(CARLA, pl => { const c = JSON.parse(Buffer.from(pl.ch[0].d, 'base64url')); c.x = pk2.x; c.y = pk2.y; pl.ch[0].d = b64u(Buffer.from(JSON.stringify(c))); }));
  ok(!r.ok && /não é válido/.test(r.m), 'certificado do meio trocado (chave pública de outra pessoa): recusado');
  // cadeia com 3 Confianças
  const CRIS = await br.evaluate(() => acCriarCodigo({ n: 'Cristina', t: 'conf' }));
  const cr = await entrar(CRIS);
  const DUARTE = await cr.evaluate(() => acCriarCodigo({ n: 'Duarte', t: 'conf' }));
  ok(DUARTE.length < 3000 && (await ler(d, DUARTE)).ok, 'cadeia com 3 Confianças: código < 3000 caracteres (' + DUARTE.length + ')');
  // código antigo BD1
  const VELHO = await d.evaluate(async () => { const dados = { t: 'conf', n: 'Velho', k: acesso.k, c: Date.now() }; return acAssinar(dados); });
  r = await ler(d, VELHO);
  const ve = await entrar(VELHO); await ve.evaluate(async () => { const a = await kvGet('acesso'); delete a.antigo; await kvSet('acesso', a); }); await ve.reload(); await ve.waitForTimeout(1000);
  ok(await ve.evaluate(() => /pede um código novo/.test($('#ac-info').textContent) && $('#ac-darbox').hidden), 'Confiança antigo (guardado antes da v53): mostra que precisa de código novo para dar acessos');
  ok(r.ok && r.a.t === 'conf' && r.a.antigo === true, 'código BD1 antigo de Confiança continua a entrar (antigo:true)');

  if (process.env.SO_T1) { console.log(er); ok(!er.length, 'sem erros na página'); await b.close(); srv.close(); process.exit(fl ? 1 : 0); }
  // ---- Task 2: retirados ----
  const DANIEL = await d.evaluate(() => acCriarCodigo({ n: 'Daniel', t: 'conf' }));
  const da = await entrar(DANIEL);
  const EVA = await a.evaluate(() => acCriarCodigo({ n: 'Eva', t: 'conf' }));   // dado pela Ana antes de ser retirada
  const anaId = await a.evaluate(() => acesso.id);
  await d.evaluate(async id => { await acRetirar(id); }, anaId);
  ENC = await d.evaluate(async c => (await acTrancar(c)).texto, csv(151, 2));
  const atual = p => p.evaluate(async () => { try { await atualizarLista(true); } catch (e) { } }).catch(() => { });
  for (const p of [a, br, ca, da]) { await atual(p); await p.waitForTimeout(400); }
  ok(await bloq(a) && /foi retirado/.test(await a.textContent('#ac-msg')), 'dono retira Ana e publica: Ana ao atualizar sai da app com «foi retirado»');
  ok(await a.evaluate(async () => !(await kvGet('artigos')) && !(await kvGet('acesso'))), 'Ana retirada: a lista é apagada');
  ok(await bloq(br), 'Bruno (dado pela Ana) também sai');
  ok(await bloq(ca), 'Carla (temporário do Bruno) também sai');
  ok(!(await bloq(da)) && await da.evaluate(() => artigos.length === 151), 'Daniel (dado pelo dono) continua');
  r = await da.evaluate(async c => { try { await acEntrar(c, false); return 'entrou'; } catch (e) { return e.message; } }, EVA);
  ok(/foi retirado/.test(r) && await da.evaluate(() => acesso.n === 'Daniel'), 'telemóvel que já conhece os retirados recusa um código novo da Ana à entrada');
  ok(await a.evaluate(async id => ((await kvGet('acRev')) || []).includes(id), anaId), 'acRev fica guardado depois de sair');
  if (process.env.SO_T2) { console.log(er); ok(!er.length, 'sem erros na página'); await b.close(); srv.close(); process.exit(fl ? 1 : 0); }
  // ---- Task 3: registo ----
  const danId = await da.evaluate(() => acesso.id);
  ok(await d.evaluate(async id => { const g = (await kvGet('acReg')) || {}; return !!g[id] && g[id].n === 'Daniel' && g[id].de === 'dono' && g[id].t === 'conf'; }, danId), 'dono dá acesso: aparece em acReg');
  ok(await d.evaluate(async id => { const g = (await kvGet('acReg')) || {}; return !!g[id] && !!g[id].r; }, anaId), 'Ana retirada fica marcada no registo');
  const FIL = await da.evaluate(() => acCriarCodigo({ n: 'Filipe', t: 'temp', p: ['inv'], e: Date.now() + 36e5 }));
  const reg = await da.evaluate(() => acCriarCodigo.ultimoRegisto);
  ok(/#registo=BD2R\./.test(reg || ''), 'Confiança: há link de registo para o Fábio');
  const filId = (await ler(d, FIL)).a.id;
  ok(await da.evaluate(async id => ((await kvGet('acDei')) || []).some(x => x.id === id && x.n === 'Filipe'), filId), 'Daniel guarda o Filipe em «Acessos que dei»');
  const n0 = await d.evaluate(async () => Object.keys((await kvGet('acReg')) || {}).length);
  await d.goto(reg); await d.waitForTimeout(1500);
  ok(await d.evaluate(async id => { const g = (await kvGet('acReg')) || {}; return !!g[id] && g[id].dn === 'Daniel' && g[id].n === 'Filipe'; }, filId), 'o link de registo aberto no dono junta o Filipe com dn==="Daniel"');
  ok(await d.evaluate(() => location.hash === ''), 'o link de registo sai da barra de endereço');
  r = await d.evaluate(async t => acAbrirRegisto(t), reg);
  ok(/já/.test(r) && await d.evaluate(async () => Object.keys((await kvGet('acReg')) || {}).length) === n0 + 1, 'o mesmo link aberto duas vezes não duplica');
  r = await da.evaluate(async t => acAbrirRegisto(t), reg);
  ok(/telemóvel do Fábio/.test(r) && await da.evaluate(async () => !(await kvGet('acReg'))), 'link de registo aberto num telemóvel de Confiança: «é para o telemóvel do Fábio», acReg não muda');
  r = await d.evaluate(async t => acAbrirRegisto(t), reg.replace(/\.([A-Za-z0-9_-]+)$/, '.AAAA'));
  ok(/não é válido/.test(r), 'link de registo alterado: recusado');
  ENC = await d.evaluate(async c => (await acTrancar(c)).texto, csv(152, 2));
  ok(!ENC.includes('Filipe') && !ENC.includes('Daniel'), 'o artigos.enc não deixa ler nomes do registo');
  const d2 = await entrar(DONO);
  ok(await d2.evaluate(async ids => { const g = (await kvGet('acReg')) || {}; return artigos.length === 152 && ids.every(i => g[i]) && !!g[ids[0]].r; }, [anaId, danId, filId]), 'dono num telemóvel novo recebe a lista e recupera acReg com o Filipe');
  if (process.env.SO_T3) { console.log(er); ok(!er.length, 'sem erros na página'); await b.close(); srv.close(); process.exit(fl ? 1 : 0); }
  // ---- Task 4: ecrãs ----
  await da.reload(); await da.waitForTimeout(1200);
  ok(await da.evaluate(() => !$('#ac-darbox').hidden && !$('#ac-dei').hidden && $('#ac-dono').hidden && $('#ac-reg').hidden), 'Confiança vê «Dar acesso» e «Acessos que dei», não vê publicar nem código do POS');
  const TT = await d2.evaluate(() => acCriarCodigo({ n: 'Gil', t: 'temp', p: ['inv'], e: Date.now() + 36e5 }));
  const tt = await entrar(TT);
  ok(await tt.evaluate(() => $('#ac-darbox').hidden && $('#ac-dei').hidden), 'temporário não vê «Dar acesso»');
  // Confiança cria um código pelo ecrã
  await da.evaluate(() => irPara('art')); await da.click('#ac-dar'); await da.fill('#acd-n', 'Helena'); await da.click('#acd-ok'); await da.waitForTimeout(500);
  ok(await da.isVisible('#acd-avisar'), 'Confiança cria código: aparece «Enviar cópia ao Fábio»');
  await da.click('#acd-avisar');
  ok(/#registo=BD2R\./.test(await da.evaluate(() => decodeURIComponent(window.__aberto || ''))), 'Confiança cria código: botão «Enviar cópia ao Fábio» abre o WhatsApp com #registo=');
  await da.click('#acd-f');
  await da.click('#ac-dei'); await da.waitForTimeout(300);
  ok(/Helena/.test(await da.textContent('#wz-box')) && /Filipe/.test(await da.textContent('#wz-box')), '«Acessos que dei» mostra Helena e Filipe');
  await da.click('#acl-f');
  // dono: Acessos dados e Retirar
  await d2.evaluate(() => irPara('art')); await d2.waitForTimeout(200);
  ok(await d2.evaluate(() => !$('#ac-reg').hidden && !$('#ac-darbox').hidden), 'dono vê «Acessos dados» e «Dar acesso»');
  await d2.click('#ac-reg'); await d2.waitForTimeout(300);
  const tx = await d2.textContent('#wz-box');
  ok(/Ana/.test(tx) && /Daniel/.test(tx) && /Filipe/.test(tx) && /dado por Daniel/.test(tx) && /retirado/.test(tx), 'dono: «Acessos dados» lista Ana, Daniel e Filipe com «dado por» e Ana retirada');
  await d2.click('[data-retirar="' + danId + '"]'); await d2.waitForSelector('#dlg.on');
  ok(/Retirar o acesso de Daniel/.test(await d2.textContent('#dlg-m')) && /acessos que Daniel deu/.test(await d2.textContent('#dlg-m')), 'Retirar pede confirmação');
  await d2.click('#dlg-ok'); await d2.waitForSelector('#dlg.on'); await d2.waitForTimeout(100);
  ok(/Publicar agora/.test(await d2.textContent('#dlg-m')), 'depois de retirar pergunta se publica');
  await d2.click('#dlg-c'); await d2.waitForTimeout(300);
  ok(await d2.evaluate(async id => !!((await kvGet('acReg')) || {})[id].r, danId) && /retirado/.test(await d2.textContent('[data-linha="' + danId + '"]')), 'Retirar Daniel: linha fica retirado');
  const XSS = await d2.evaluate(() => acCriarCodigo({ n: '<img src=x onerror=window.__xss=1>', t: 'conf' }));
  const xs = await entrar(XSS); await xs.evaluate(() => irPara('art')); await xs.waitForTimeout(300);
  ok(await xs.evaluate(() => !window.__xss && /&lt;img|<img/.test($('#ac-info').textContent)), 'nome com HTML aparece como texto (não corre)');
  // ---- revisão final ----
  // C1: dono que vem da v52 (acesso guardado sem id) continua a criar códigos válidos
  await d2.evaluate(async () => { const a = await kvGet('acesso'); delete a.id; await kvSet('acesso', a); });
  await d2.reload(); await d2.waitForTimeout(1200);
  const VIND = await d2.evaluate(() => acCriarCodigo({ n: 'Ivo', t: 'conf' }));
  r = await ler(d2, VIND);
  ok(r.ok && r.a.de === 'dono' && await d2.evaluate(async id => ((await kvGet('acReg')) || {})[id].de === 'dono', r.a.id), 'dono vindo da v52 (sem id guardado): o código criado é válido e fica no registo com de==="dono"');
  // I2: link de registo forjado com «r» não retira ninguém
  const forj = await da.evaluate(async () => {
    const e = { id: 'vitima123456', n: 'X', t: 'conf', c: Date.now(), de: acesso.id, dn: acesso.n, r: 1 };
    const rp = acB64(acEnc.encode(JSON.stringify({ e, ch: acesso.ch.concat([acesso.me]) })));
    const e2 = Object.assign({}, e, { id: '__proto__' }); delete e2.r;
    const rp2 = acB64(acEnc.encode(JSON.stringify({ e: e2, ch: acesso.ch.concat([acesso.me]) })));
    const k = await acImpPriv(acesso.sk);
    return ['#registo=BD2R.' + rp + '.' + await acSig(k, rp), '#registo=BD2R.' + rp2 + '.' + await acSig(k, rp2)];
  });
  await d2.evaluate(async t => acAbrirRegisto(t), forj[0]);
  ok(await d2.evaluate(async () => !(await acRevDono()).includes('vitima123456') && !(((await kvGet('acReg')) || {}).vitima123456 || {}).r), 'link de registo forjado com «retirado» não retira ninguém');
  r = await d2.evaluate(async t => acAbrirRegisto(t), forj[1]);
  ok(/não é válido/.test(r), 'link de registo com número estranho (__proto__): recusado');
  // I1: publicar num telemóvel do dono que ainda não leu a lista não apaga o registo nem os retirados
  ENC = await d2.evaluate(async c => (await acTrancar(c)).texto, csv(153, 2));
  const d3 = await entrar(DONO);
  await d3.evaluate(async () => { await kvDel('acReg'); });
  ENC = await d3.evaluate(async c => (await acTrancar(c)).texto, csv(154, 2));
  const d4 = await entrar(DONO);
  ok(await d4.evaluate(async ids => { const g = (await kvGet('acReg')) || {}, rv = (await kvGet('acRev')) || []; return artigos.length === 154 && !!g[ids[2]] && !!g[ids[0]].r && rv.includes(ids[0]) && rv.includes(ids[1]); }, [anaId, danId, filId]), 'publicar sem ter lido a lista: o registo e os retirados mantêm-se');
  r = await d4.evaluate(async c => { window.__listaUrlTeste = '/erro.enc'; try { await acTrancar(c); return 'publicou'; } catch (e) { return e.message; } finally { window.__listaUrlTeste = '/teste.enc'; } }, csv(5, 1));
  ok(/não consegui ler a lista publicada/i.test(r), 'sem conseguir ler a lista publicada: não tranca (para não perder o registo)');
  //@@T5
  console.log(er); ok(!er.length, 'sem erros na página');
  await b.close(); srv.close(); process.exit(fl ? 1 : 0);
})();
