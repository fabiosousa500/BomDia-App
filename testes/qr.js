// Câmara: ignora QR com links/textos e escolhe o código de barras (Preços/Contagem/Faturas e POS usam a mesma leitura).
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0]; const f = path.join(root, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  const t = { '.html': 'text/html', '.js': 'text/javascript', '.csv': 'text/csv', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.mjs': 'text/javascript' }[path.extname(f)] || 'text/plain'; r.writeHead(200, { 'Content-Type': t }); r.end(fs.readFileSync(f)); }).listen(8223);
let fl = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fl++; };
const falso = () => {
  window.__ve = []; window.BarcodeDetector = class { static async getSupportedFormats() { return ['ean_13', 'qr_code', 'data_matrix']; } async detect() { return window.__ve; } };
  navigator.mediaDevices.enumerateDevices = async () => [];
  navigator.mediaDevices.getUserMedia = async () => { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 48; const x = cv.getContext('2d'); setInterval(() => x.fillRect(0, 0, 64, 48), 100); return cv.captureStream(10); };
};
const QR = { format: 'qr_code', rawValue: 'https://www.marca.pt/promo?id=123' };
(async () => {
  const b = await chromium.launch(); const er = [];
  for (const pg of ['', 'pos.html']) {
    const n = pg ? 'POS: ' : 'App: ';
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.on('pageerror', e => er.push(e.message));
    await p.addInitScript(falso); await p.goto('http://localhost:8223/' + pg);
    await p.waitForFunction(() => typeof artigos !== 'undefined' && artigos.length > 1000, null, { timeout: 40000 });
    const bar = await p.evaluate(() => artigos.find(a => /^560\d{10}$/.test(a.bar)).bar);
    const ler = async (ve, ms = 1500) => {
      await p.evaluate(v => { window.__ve = v; window.__r = undefined; lerCodigo().then(x => { window.__r = x; }); }, ve);
      await p.waitForTimeout(ms); return p.evaluate(() => window.__r);
    };
    ok(await ler([QR], 2500) === undefined && await p.evaluate(() => $('#cam').classList.contains('on')), n + 'QR com link: ignorado, a câmara continua aberta');
    ok((await p.textContent('body')).includes('Código QR ignorado'), n + 'avisa para apontar ao código de barras');
    if (process.env.FOTO && !pg) await p.screenshot({ path: process.env.FOTO });
    await p.evaluate(c => { window.__ve = [{ format: 'ean_13', rawValue: c }]; }, bar); await p.waitForTimeout(500);
    ok(await p.evaluate(() => window.__r) === bar, n + 'depois do QR, lê o código de barras sem reabrir a câmara');
    ok(await ler([QR, { format: 'ean_13', rawValue: bar }]) === bar, n + 'QR e código de barras juntos: fica o código de barras');
    ok(await ler([{ format: 'ean_13', rawValue: '9999999999994' }, { format: 'ean_13', rawValue: bar }]) === bar, n + 'dois códigos de barras: fica o que está na lista');
    ok(await ler([{ format: 'ean_13', rawValue: '9999999999994' }]) === '9999999999994', n + 'código de barras fora da lista continua a ser lido');
    const gs = '010' + bar + '1712123110L1';
    ok(await ler([{ format: 'data_matrix', rawValue: gs }]) === gs, n + 'código quadrado de caixa (artigo, validade, lote) continua a ser lido');
    ok(await ler([{ format: 'qr_code', rawValue: bar }]) === bar, n + 'QR com o código do artigo é aceite');
    ok(await ler([{ format: 'qr_code', rawValue: 'LOTE 4471 A' }]) === undefined, n + 'QR com texto solto: ignorado');
    await p.click('#cam-x');
  }
  console.log(er); ok(!er.length, 'sem erros na página');
  await b.close(); srv.close(); process.exit(fl ? 1 : 0);
})();
