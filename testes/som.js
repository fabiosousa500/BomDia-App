const { chromium } = require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const root=require('path').resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];const f=path.join(root,u==='/'?'index.html':u);if(!fs.existsSync(f)){r.writeHead(404);return r.end();}
const t={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.csv':'text/csv'}[path.extname(f)]||'text/plain';r.writeHead(200,{'Content-Type':t});r.end(fs.readFileSync(f));}).listen(8170);
let fl=0;const ok=(c,m)=>{console.log((c?'OK   ':'FALHA')+' '+m);if(!c)fl++;};
(async()=>{const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});const p=await (await b.newContext({viewport:{width:390,height:800}})).newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
await p.addInitScript(()=>{window.__cod='';window.BarcodeDetector=class{static async getSupportedFormats(){return['ean_13']}async detect(){return window.__cod?[{rawValue:window.__cod}]:[]}};
 navigator.mediaDevices.getUserMedia=async()=>{const c=document.createElement('canvas');c.width=64;c.height=48;c.getContext('2d').fillRect(0,0,64,48);return c.captureStream(5)};
 window.__osc=[];const O=window.AudioContext;window.AudioContext=class extends O{createOscillator(){const o=super.createOscillator();window.__osc.push(o);return o}}});
await p.goto('http://localhost:8170/');await p.waitForFunction(()=>typeof artigos!=='undefined'&&artigos.length>1000,null,{timeout:30000});await p.waitForTimeout(500);
const conhecido=await p.evaluate(()=>artigos.find(a=>a.bar&&a.bar.length===13).bar);
async function ler(cod){await p.evaluate(c=>{window.__cod=c;window.__osc.length=0},cod);await p.click('#pc-cam');await p.waitForTimeout(900);return p.evaluate(()=>({n:__osc.length,tipos:__osc.map(o=>o.type+':'+o.frequency.value)}))}
let r1=await ler(conhecido);console.log(r1);ok(r1.n===1&&r1.tipos[0].startsWith('sine'),'artigo conhecido: 1 bip agudo');
let r2=await ler('9999999999994');console.log(r2);ok(r2.n===2&&r2.tipos[0].startsWith('square'),'artigo desconhecido: 2 tons graves');
// desligar som
await p.evaluate(()=>{window.__cod=''});await p.click('#pc-cam');await p.waitForTimeout(400);await p.click('#cam-s');await p.waitForTimeout(200);
console.log('botão:',await p.textContent('#cam-s'));await p.click('#cam-x');await p.waitForTimeout(300);
let r3=await ler(conhecido);ok(r3.n===0,'som desligado: sem bip ('+r3.n+')');
console.log(er);await b.close();srv.close();process.exit(fl?1:0)})();
