const { chromium } = require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const root=require('path').resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];const f=path.join(root,u==='/'?'index.html':u);if(!fs.existsSync(f)){r.writeHead(404);return r.end();}
const t={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.csv':'text/csv'}[path.extname(f)]||'text/plain';r.writeHead(200,{'Content-Type':t});r.end(fs.readFileSync(f));}).listen(8203);
let fl=0;const ok=(c,m)=>{console.log((c?'OK   ':'FALHA')+' '+m);if(!c)fl++;};
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1300,height:900}});const p=await ctx.newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
await p.goto('http://localhost:8203/pos.html');await p.waitForFunction(()=>typeof artigos!=='undefined'&&artigos.length>1000,null,{timeout:40000});await p.waitForTimeout(800);
const cod=await p.evaluate(()=>artigos.find(a=>a.bar&&a.bar.length===13&&!a.qe&&numPT(a.preco)>0).bar);
// outra janela já gravou a venda com o número que esta vai calcular
await p.evaluate(async()=>{const ks=await kvKeysPV();const n=ks.reduce((m,k)=>Math.max(m,parseInt(String(k).slice(3),10)||0),0)+1;window.__n=n;const orig=kvKeysPV;window.kvKeysPV=async()=>{const r=await orig();return r.filter(k=>k!=='pv_'+pad(n))};await kvSet('pv_'+pad(n),{n,t:Date.now(),lin:[],total:1,estado:'ok',marca:'outra'});});
await p.fill('#cod',cod);await p.press('#cod','Enter');await p.waitForTimeout(200);await p.click('#b-fim');await p.waitForTimeout(600);
const r=await p.evaluate(async()=>({antiga:(await kvGet('pv_'+pad(__n))).marca,nova:(await kvGet('pv_'+pad(__n+1)))&&(await kvGet('pv_'+pad(__n+1))).lin.length}));console.log(r);
ok(r.antiga==='outra'&&r.nova>=1,'venda com número repetido: não apaga a outra, fica com o número seguinte');
const p2=await ctx.newPage();await p2.goto('http://localhost:8203/pos.html');await p2.waitForTimeout(2500);
ok(await p2.evaluate(()=>janelaBloqueada),'POS aberto em 2 janelas: a 2.ª fica bloqueada com aviso');
console.log(er);await b.close();srv.close();process.exit(fl?1:0)})();
