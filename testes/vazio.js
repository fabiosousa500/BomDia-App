const { chromium } = require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const root=require('path').resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];const f=path.join(root,u==='/'?'index.html':u);if(!fs.existsSync(f)){r.writeHead(404);return r.end();}
const t={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.csv':'text/csv'}[path.extname(f)]||'text/plain';r.writeHead(200,{'Content-Type':t});r.end(fs.readFileSync(f));}).listen(8193);
let fl=0;const ok=(c,m)=>{console.log((c?'OK   ':'FALHA')+' '+m);if(!c)fl++;};
(async()=>{const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});const p=await (await b.newContext({viewport:{width:390,height:800}})).newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
await p.addInitScript(()=>{window.__cod='';window.BarcodeDetector=class{static async getSupportedFormats(){return['ean_13']}async detect(){return window.__cod!==null?[{rawValue:window.__cod}]:[]}};
 navigator.mediaDevices.getUserMedia=async()=>{const c=document.createElement('canvas');c.width=64;c.height=48;c.getContext('2d').fillRect(0,0,64,48);return c.captureStream(5)};
 window.__osc=[];const O=window.AudioContext;window.AudioContext=class extends O{createOscillator(){const o=super.createOscillator();window.__osc.push(o);return o}}});
await p.goto('http://localhost:8193/');await p.waitForFunction(()=>typeof artigos!=='undefined'&&artigos.length>1000,null,{timeout:30000});await p.waitForTimeout(500);
const cod=await p.evaluate(()=>artigos.find(a=>a.bar&&a.bar.length===13).bar);
await p.click('[data-t=inv]');
// leitura vazia: câmara continua aberta, sem bip
await p.evaluate(()=>{window.__cod='\x1d\x00';window.__osc.length=0});await p.click('#iv-cam');await p.waitForTimeout(900);
ok(await p.evaluate(()=>$('#cam').classList.contains('on')),'leitura vazia: a câmara continua aberta');ok(await p.evaluate(()=>__osc.length)===0,'leitura vazia: sem bip');
// agora uma leitura válida: bip + painel abre
await p.evaluate(c=>{window.__cod=c},cod);await p.waitForTimeout(700);
ok(await p.evaluate(()=>!$('#cam').classList.contains('on')),'leitura válida: a câmara fecha');ok(!(await p.locator('#iv-panel').isHidden()),'leitura válida: abre o painel da quantidade');ok(await p.evaluate(()=>__osc.length)>=1,'leitura válida: bip');
// erro dentro do ivAbrir -> aviso com o código
await p.evaluate(()=>{window.__orig=window.atualizarPainel;window.atualizarPainel=()=>{throw new Error('teste')}});
await p.evaluate(()=>ivFechar());await p.evaluate(c=>ivAbrir(c),cod);await p.waitForTimeout(200);
ok((await p.textContent('#aviso')).includes('Não consegui abrir este código'),'se algo falhar, mostra o código e o motivo');
console.log(er);await b.close();srv.close();process.exit(fl?1:0)})();
