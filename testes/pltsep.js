const { chromium } = require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const root=require('path').resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];const f=path.join(root,u==='/'?'index.html':u);if(!fs.existsSync(f)){r.writeHead(404);return r.end();}
const t={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.csv':'text/csv'}[path.extname(f)]||'text/plain';r.writeHead(200,{'Content-Type':t});r.end(fs.readFileSync(f));}).listen(8191);
let fl=0;const ok=(c,m)=>{console.log((c?'OK   ':'FALHA')+' '+m);if(!c)fl++;};
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:390,height:900}})).newPage();
await p.goto('http://localhost:8191/');await p.waitForFunction(()=>typeof artigos!=='undefined'&&artigos.length>1000,null,{timeout:30000});await p.waitForTimeout(800);
await p.click('[data-t=inv]');await p.evaluate(()=>{$('#iv-cont').checked=false});
const [A,B]=await p.evaluate(()=>artigos.filter(a=>a.bar&&a.bar.length===13&&!a.qe&&!a.dep).slice(0,2).map(a=>a.bar));
const g=async(c,q,bt)=>{await p.evaluate(x=>ivAbrir(x),c);await p.waitForTimeout(80);await p.fill('#iv-qtd',String(q));await p.click(bt);await p.waitForTimeout(120)};
await g(A,5,'#iv-save');await g(B,3,'#iv-save');await g(A,2,'#iv-new');
let o=(await p.evaluate(()=>construirPlt('1'))).trim().split('\r\n');console.log(o);
ok(o.length===3&&o[0].endsWith('|5')&&o[1].endsWith('|3')&&o[2].startsWith(A)&&o[2].endsWith('|2'),'«Nova linha» sai separada no .plt, na ordem da guia');
await g(B,4,'#iv-add');o=(await p.evaluate(()=>construirPlt('1'))).trim().split('\r\n');console.log(o);
ok(o.length===3&&o[1].endsWith('|7'),'«Somar à linha» continua a somar na mesma linha (3+4=7)');
await b.close();srv.close();process.exit(fl?1:0)})();
