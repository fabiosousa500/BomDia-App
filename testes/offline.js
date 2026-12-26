// A app e o POS abrem sem internet (service worker com cache)
const { chromium } = require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];const f=path.join(root,u==='/'?'index.html':u);if(!fs.existsSync(f)){r.writeHead(404);return r.end();}
const t={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.csv':'text/csv','.json':'application/json','.png':'image/png','.jpg':'image/jpeg'}[path.extname(f)]||'text/plain';r.writeHead(200,{'Content-Type':t});r.end(fs.readFileSync(f));}).listen(8216);
let fl=0;const ok=(c,m)=>{console.log((c?'OK   ':'FALHA')+' '+m);if(!c)fl++;};
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:390,height:844}});const p=await ctx.newPage();
await p.addInitScript(()=>{window.__semDocTeste=1});
await p.goto('http://localhost:8216/');await p.waitForFunction(()=>typeof artigos!=='undefined'&&artigos.length>1000,null,{timeout:40000});
const sw=await p.evaluate(async()=>{const r=await navigator.serviceWorker.ready;return !!r.active;});
ok(sw,'service worker ativo');
await p.waitForFunction(async()=>{const ks=await caches.keys();if(!ks.length)return false;const c=await caches.open(ks[0]);return (await c.keys()).length>=10;},null,{timeout:20000}).catch(()=>{});
const n=await p.evaluate(async()=>{const ks=await caches.keys();const c=await caches.open(ks[0]);return (await c.keys()).length;});
ok(n>=10,'ficheiros guardados para usar sem internet ('+n+')');
await p.reload();await p.waitForTimeout(800);   // fica controlada pelo service worker
await ctx.setOffline(true);
await p.reload();await p.waitForFunction(()=>typeof artigos!=='undefined'&&artigos.length>1000,null,{timeout:40000}).catch(()=>{});
ok(await p.evaluate(()=>typeof artigos!=='undefined'&&artigos.length>1000&&!!document.querySelector('[data-t=inv]')),'sem internet: a app abre com a lista e a Contagem');
const p2=await ctx.newPage();
const r2=await p2.goto('http://localhost:8216/pos.html').catch(()=>null);await p2.waitForTimeout(1500);
ok(r2&&/POS|Bom Dia/i.test(await p2.title()+await p2.textContent('body')),'sem internet: o POS abre');
await b.close();srv.close();process.exit(fl?1:0);})();
