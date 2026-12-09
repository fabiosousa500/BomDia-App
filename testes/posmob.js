const { chromium } = require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const root=require('path').resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];const f=path.join(root,u==='/'?'index.html':u);if(!fs.existsSync(f)){r.writeHead(404);return r.end();}
const t={'.html':'text/html','.js':'text/javascript','.csv':'text/csv','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.mjs':'text/javascript'}[path.extname(f)]||'text/plain';r.writeHead(200,{'Content-Type':t});r.end(fs.readFileSync(f));}).listen(8207);
let fl=0;const ok=(c,m)=>{console.log((c?'OK   ':'FALHA')+' '+m);if(!c)fl++;};
(async()=>{const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});const p=await (await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true})).newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
await p.addInitScript(()=>{window.__cod='';window.BarcodeDetector=class{static async getSupportedFormats(){return['ean_13']}async detect(){return window.__cod?[{rawValue:window.__cod}]:[]}};navigator.mediaDevices.getUserMedia=async()=>{const c=document.createElement('canvas');c.width=64;c.height=48;c.getContext('2d').fillRect(0,0,64,48);return c.captureStream(5)}});
await p.goto('http://localhost:8207/pos.html');await p.waitForFunction(()=>typeof artigos!=='undefined'&&artigos.length>1000,null,{timeout:40000});await p.waitForTimeout(800);
const [c1,c2,cv]=await p.evaluate(()=>{const a=artigos.filter(x=>x.bar&&x.bar.length===13&&!x.qe&&numPT(x.preco)>0);return [a[0].bar,a[1].bar,'4000177170700']});
ok(await p.isVisible('#b-cam'),'telemóvel: botão Ler código visível');
for(const c of [c1,cv,c2]){await p.evaluate(x=>{window.__cod=x},c);await p.click('#b-cam');await p.waitForTimeout(800);}
await p.evaluate(()=>{window.__cod=''});
const n=await p.evaluate(()=>venda.lin.length);ok(n===4,'3 leituras com a câmara (+ linha Volta) = '+n+' linhas');
ok(await p.evaluate(()=>document.activeElement.tagName!=='INPUT'),'não abre o teclado sozinho');
ok(await p.isVisible('#barra'),'barra do total no fundo');
await p.screenshot({path:'/tmp/etq/pos_m1.png'});
await p.click('#b-pagar');await p.waitForTimeout(400);
ok(await p.evaluate(()=>{const r=$('#pagbox').getBoundingClientRect();return r.top<844&&r.bottom<=846}),'Pagar abre a folha de pagamento');
await p.screenshot({path:'/tmp/etq/pos_m2.png'});
await p.fill('#rec','50');await p.dispatchEvent('#rec','input');await p.click('#b-fim');await p.waitForTimeout(700);
ok(await p.isVisible('#recibo'),'Finalizar mostra o recibo');
await p.screenshot({path:'/tmp/etq/pos_m3.png'});
// computador continua igual
const p2=await (await b.newContext({viewport:{width:1300,height:850}})).newPage();await p2.goto('http://localhost:8207/pos.html');await p2.waitForTimeout(2500);
ok(!(await p2.isVisible('#b-cam'))&&!(await p2.isVisible('#barra')),'computador: sem barra nem botão da câmara (igual a antes)');
await p2.screenshot({path:'/tmp/etq/pos_pc.png'});
console.log(er);await b.close();srv.close();process.exit(fl?1:0)})();
