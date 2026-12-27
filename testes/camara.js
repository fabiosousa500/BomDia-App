// Câmara: em telemóveis com várias câmaras atrás (ex.: Samsung) escolhe a principal (a que tem lanterna) e lembra-se dela.
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0]; const f = path.join(root, u === '/' ? 'index.html' : u); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  const t = { '.html': 'text/html', '.js': 'text/javascript', '.csv': 'text/csv', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.mjs': 'text/javascript' }[path.extname(f)] || 'text/plain'; r.writeHead(200, { 'Content-Type': t }); r.end(fs.readFileSync(f)); }).listen(8222);
let fl = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fl++; };
const falso = ({ devs, comLanterna, tarde }) => {
  window.__abertas = []; window.BarcodeDetector = class { static async getSupportedFormats() { return ['ean_13']; } async detect() { return []; } };
  navigator.mediaDevices.enumerateDevices = async () => devs.map(([deviceId, label]) => ({ kind: 'videoinput', deviceId, label, groupId: '' }));
  navigator.mediaDevices.getUserMedia = async c => {
    const id = (c.video.deviceId && c.video.deviceId.exact) || devs[0][0]; window.__abertas.push(id);
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 48; cv.getContext('2d').fillRect(0, 0, 64, 48);
    const s = cv.captureStream(5), t = s.getVideoTracks()[0];
    const t0 = Date.now(); t.getCapabilities = () => ({ torch: comLanterna.includes(id) && (!tarde || Date.now() - t0 > 500), focusMode: ['continuous'] }); t.getSettings = () => ({ deviceId: id }); t.applyConstraints = async () => { };
    return s;
  };
};
let rap = false;
const abrir = async p => { await p.evaluate(() => { window.__lc = lerCodigo(); }); await p.waitForTimeout(300); rap = await p.evaluate(() => $('#cam').classList.contains('on')); await p.waitForTimeout(2700); };
const fechar = async p => { await p.click('#cam-x'); await p.waitForTimeout(200); };
(async () => {
  const b = await chromium.launch(); const er = [];
  const pag = async (devs, lant, tarde) => { const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.on('pageerror', e => er.push(e.message));
    await p.addInitScript(falso, { devs, comLanterna: lant, tarde: !!tarde }); await p.goto('http://localhost:8222/'); await p.waitForFunction(() => typeof artigos !== 'undefined' && artigos.length > 1000, null, { timeout: 40000 }); return p; };
  const SAM = [['uw', 'camera2 2, facing back'], ['frente', 'camera2 1, facing front'], ['main', 'camera2 0, facing back'], ['tele', 'camera2 3, facing back']];
  const s = await pag(SAM, ['main']);
  await abrir(s);
  ok(await s.isVisible('#cam-t'), 'Samsung (abre a grande angular sem lanterna): troca para a câmara principal e mostra a lanterna 🔦');
  ok(await s.evaluate(async () => (await kvGet('camId')) === 'main' && !__abertas.includes('frente')), 'lembra-se da câmara principal e nunca abre a da frente');
  await fechar(s); await s.evaluate(() => { __abertas = []; }); await abrir(s);
  ok(await s.evaluate(() => __abertas.join() === 'main') && await s.isVisible('#cam-t'), 'da segunda vez abre logo a câmara principal');
  await fechar(s);
  const m = await pag([['m0', 'camera2 0, facing back'], ['m1', 'camera2 1, facing front']], ['m0']);
  await abrir(m);
  ok(await m.isVisible('#cam-t') && await m.evaluate(() => __abertas.join() === 'm0'), 'Motorola (a primeira já tem lanterna): abre só essa');
  await fechar(m);
  const n = await pag([['a', 'camera2 0, facing back'], ['b', 'camera2 2, facing back']], []);
  await abrir(n);
  ok(rap, 'a câmara abre logo (não espera pela procura)');
  ok(await n.evaluate(() => $('#cam').classList.contains('on')) && await n.isHidden('#cam-t'), 'sem lanterna em nenhuma: a câmara abre na mesma, sem botão');
  await fechar(n); await n.evaluate(() => { __abertas = []; }); await abrir(n);
  ok(await n.evaluate(() => __abertas.join() === 'a'), 'sem lanterna: da segunda vez abre logo a mesma câmara (não volta a procurar)');
  await fechar(n);
  const t = await pag([['p0', 'camera2 0, facing back'], ['p2', 'camera2 2, facing back']], ['p0'], true);
  await abrir(t);
  ok(await t.isVisible('#cam-t') && await t.evaluate(() => __abertas[0] === 'p0' && !__abertas.includes('p2')), 'Samsung que só mostra a lanterna meio segundo depois: espera e fica na câmara principal');
  await fechar(t);
  console.log(er); ok(!er.length, 'sem erros na página');
  await b.close(); srv.close(); process.exit(fl ? 1 : 0);
})();
