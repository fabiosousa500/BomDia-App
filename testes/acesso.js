// Acessos (v48): lista trancada, código do dono, códigos de confiança e temporários, prazo, POS com código.
// Só dados e chaves INVENTADOS (o repositório é público).
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
let ENC = null;   // «artigos.enc» publicado pelo dono neste teste
const srv = http.createServer((q, r) => {
  const u = q.url.split('?')[0];
  if (u === '/teste.enc') { if (!ENC) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(ENC); }
  if (u === '/artigos.csv') { r.writeHead(404); return r.end(); }   // aqui não há lista sem chave
  const f = path.join(root, u === '/' ? 'index.html' : u); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  const t = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' }[path.extname(f)] || 'text/plain';
  r.writeHead(200, { 'Content-Type': t }); r.end(fs.readFileSync(f));
}).listen(8220);
let fl = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fl++; };
const B = 'http://localhost:8220/';
const csv = (n, p) => ['Código de barras;Código artigo;Descrição;Preço 1;Balança;Taxas;Stock Arm 1;Stock Arm 3;Qtd embalagem;Preço linha']
  .concat(Array.from({ length: n }, (_, i) => '560000000' + String(1000 + i) + ';T' + i + ';ARTIGO TESTE ' + i + ';' + p + ',99;;;' + (i % 7) + ';' + (i % 3 - 1) + ';;')).join('\r\n');

(async () => {
  // chaves inventadas só para este teste
  const S = globalThis.crypto.subtle, b64u = b => Buffer.from(b).toString('base64url');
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
  const bloq = p => p.evaluate(() => { const e = document.getElementById('ac-bloq'); return !!e && e.style.display !== 'none'; });

  // 1. sem código: ecrã de entrada
  const d = await ctx(); await d.goto(B); await d.waitForTimeout(800);
  ok(await bloq(d), 'sem código: a app mostra o ecrã de entrada');
  await d.fill('#ac-cod', 'olá isto não é um código'); await d.click('#ac-ok'); await d.waitForTimeout(200);
  ok(/Não encontrei/.test(await d.textContent('#ac-msg')), 'texto sem código: explica o erro');
  await d.click('#ac-pedir'); await d.fill('#ac-nome', 'João'); await d.check('#ac-ps input[value=inv]'); await d.fill('#ac-nota', 'hoje à tarde'); await d.click('#ac-env');
  const wa = await d.evaluate(() => decodeURIComponent((window.__aberto || '').replace('https://wa.me/?text=', '')));
  ok(/^Olá Fábio! Sou João\. Preciso de acesso/.test(wa) && /Contagem/.test(wa) && /hoje à tarde/.test(wa), 'pedir acesso: abre o WhatsApp com a mensagem pronta');

  // 2. dono entra pelo link; publica a lista (com código do POS 4321)
  await d.goto(B + '#acesso=' + DONO); await d.waitForTimeout(1500);
  ok(!(await bloq(d)) && await d.evaluate(() => acesso && acesso.t === 'dono'), 'dono entra pelo link');
  ok(await d.evaluate(() => location.hash === ''), 'o código sai da barra de endereço');
  ok(!(await d.isHidden('#ac-dono')), 'dono vê as opções de dar acessos e publicar');
  ENC = await d.evaluate(async c => { await kvSet('posPinNovo', await acPinHash('4321')); return (await acTrancar(c)).texto; }, csv(150, 2));
  ok(!ENC.includes('ARTIGO TESTE') && !ENC.includes('5600000001000'), 'o ficheiro publicado não deixa ler os artigos');
  await d.evaluate(() => kvDel('listaId')); await d.evaluate(() => atualizarLista(true)); await d.waitForTimeout(300);
  ok(await d.evaluate(() => artigos.length === 150), 'o dono abre a lista trancada');

  // 3. códigos: temporário (só Contagem, 2 h) e confiança
  const TEMP = await d.evaluate(() => acCriarCodigo({ n: 'Ajuda', t: 'temp', p: ['inv'], e: Date.now() + 2 * 36e5 }));
  const CONF = await d.evaluate(() => acCriarCodigo({ n: 'Ana', t: 'conf' }));
  const SOPRECO = await d.evaluate(() => acCriarCodigo({ n: 'Rui', t: 'temp', p: ['precos'], e: Date.now() + 36e5 }));
  ok(!TEMP.includes(await d.evaluate(() => acesso.k)), 'o código temporário não leva a chave da lista');

  // 4. temporário: só Contagem, sem preços nem stock
  const t = await ctx(); await t.goto(B); await t.waitForTimeout(500);
  await t.fill('#ac-cod', 'Olá! Toca no link: ' + B + '#acesso=' + TEMP + ' obrigado'); await t.click('#ac-ok'); await t.waitForTimeout(1800);
  ok(await t.evaluate(() => acesso && acesso.t === 'temp' && artigos.length === 150), 'temporário entra colando a mensagem e abre a lista');
  ok(await t.evaluate(() => ['precos', 'fat', 'etq', 'cmp'].every(x => document.querySelector('#tabs button[data-t=' + x + ']').hidden) && !document.querySelector('#tabs button[data-t=inv]').hidden), 'temporário só vê Contagem (e Mais)');
  ok(await t.evaluate(() => $('#inv').classList.contains('on')), 'abre logo na Contagem');
  await t.evaluate(() => irPara('cmp')); ok(await t.evaluate(() => !$('#cmp').classList.contains('on')), 'não consegue ir às Compras');
  ok(await t.evaluate(() => document.body.classList.contains('semprecos') && precoDe({ final: '5600000001001', qtd: 1 }) === ''), 'sem «Preços»: a Contagem não mostra preços');
  ok(await t.isHidden('#ar-pos') && await t.isHidden('#ac-dono') && await t.isHidden('#ar-manual'), 'temporário não vê POS nem opções do dono');
  // lista nova publicada no mesmo dia: abre com a chave do dia
  ENC = await d.evaluate(async c => (await acTrancar(c)).texto, csv(160, 3));
  await t.evaluate(() => atualizarLista(true)); await t.waitForTimeout(300);
  ok(await t.evaluate(() => artigos.length === 160), 'temporário recebe a lista nova publicada hoje');
  // código alterado à mão (mais permissões) é recusado
  const mal = TEMP.split('.'); const pl = JSON.parse(Buffer.from(mal[1], 'base64url')); pl.p = ['inv', 'cmp']; mal[1] = b64u(Buffer.from(JSON.stringify(pl)));
  ok(await t.evaluate(async c => { try { await acLerCodigo(c); return false; } catch (e) { return /não é válido/.test(e.message); } }, mal.join('.')), 'código alterado à mão é recusado');
  // última meia hora: aviso com «Pedir mais tempo»
  await t.evaluate(async () => { acesso.e = Date.now() + 10 * 6e4; acAvisoFim(); });
  ok(await t.isVisible('#ac-fim'), 'última meia hora: aparece o aviso');
  await t.click('#ac-fim-p'); ok(/Podes dar-me mais tempo/.test(await t.evaluate(() => decodeURIComponent(window.__aberto))), 'pedir mais tempo: mensagem pronta');
  // o prazo acaba: bloqueia e apaga a lista
  await t.evaluate(async () => { const a = await kvGet('acesso'); a.e = Date.now() - 1000; await kvSet('acesso', a); });
  await t.reload(); await t.waitForTimeout(800);
  ok(await bloq(t) && /terminou/.test(await t.textContent('#ac-msg')), 'prazo acabado: ecrã de entrada com aviso');
  ok(await t.evaluate(async () => !(await kvGet('artigos')) && !(await kvGet('acesso'))), 'prazo acabado: a lista é apagada do telemóvel');
  await t.click('#ac-pedir'); ok(await t.inputValue('#ac-nome') === 'Ajuda', 'depois de acabar: o pedido já vem com o nome');
  await t.click('#ac-env'); ok(/acabou às/.test(await t.evaluate(() => decodeURIComponent(window.__aberto))), 'depois de acabar: pede mais tempo');

  // 5. confiança: tudo; POS pede o código
  const c = await ctx(); await c.goto(B + '#acesso=' + CONF); await c.waitForTimeout(1800);
  ok(await c.evaluate(() => acesso.t === 'conf' && artigos.length === 160), 'confiança entra e abre a lista com a chave');
  ok(await c.evaluate(() => [...document.querySelectorAll('#tabs button')].every(x => !x.hidden)), 'confiança vê todos os separadores');
  ok(await c.isHidden('#ac-dono'), 'confiança não cria códigos');
  await c.goto(B + 'pos.html'); await c.waitForTimeout(1500);
  ok(await c.isVisible('#pos-pin'), 'POS: pede o código ao abrir');
  ok(await c.evaluate(() => artigos.length === 160), 'POS: a lista está carregada mesmo bloqueado');
  await c.fill('#pin-in', '1111'); await c.click('#pin-ok'); await c.waitForTimeout(600);
  ok(/errado/.test(await c.textContent('#pin-er')) && await c.isVisible('#pos-pin'), 'POS: código errado não entra');
  await c.keyboard.press('F9'); ok(await c.isVisible('#pos-pin'), 'POS: atalhos não funcionam bloqueado');
  await c.fill('#pin-in', '4321'); await c.click('#pin-ok'); await c.waitForTimeout(600);
  ok(!(await c.isVisible('#pos-pin')), 'POS: código certo entra');
  await c.reload(); await c.waitForTimeout(1200); ok(!(await c.isVisible('#pos-pin')), 'POS: recarregar a mesma janela não volta a pedir');

  // 6. temporário sem POS
  const r = await ctx(); await r.goto(B + 'pos.html#acesso=' + SOPRECO); await r.waitForTimeout(1500);
  await r.goto(B + 'pos.html'); await r.waitForTimeout(1200);
  ok(await bloq(r) && /POS/.test(await r.textContent('#ac-msg')), 'sem acesso ao POS: o POS não abre');

  // 7. sair deste telemóvel
  await c.goto(B); await c.waitForTimeout(1000);
  await c.evaluate(() => acSair('Saíste.')); await c.reload(); await c.waitForTimeout(600);
  ok(await bloq(c) && await c.evaluate(async () => !(await kvGet('artigos'))), 'sair: volta ao ecrã de entrada e apaga a lista');

  console.log(er); ok(!er.length, 'sem erros na página');
  await b.close(); srv.close(); process.exit(fl ? 1 : 0);
})();
