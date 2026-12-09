const { chromium } = require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const root=require('path').resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];const f=path.join(root,u==='/'?'index.html':u);if(!fs.existsSync(f)){r.writeHead(404);return r.end();}
const t={'.html':'text/html','.js':'text/javascript','.csv':'text/csv','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.mjs':'text/javascript'}[path.extname(f)]||'text/plain';r.writeHead(200,{'Content-Type':t});r.end(fs.readFileSync(f));}).listen(8204);
let fl=0;const ok=(c,m)=>{console.log((c?'OK   ':'FALHA')+' '+m);if(!c)fl++;};
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:390,height:900}})).newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
await p.goto('http://localhost:8204/');await p.waitForFunction(()=>typeof artigos!=='undefined'&&artigos.length>1000,null,{timeout:40000});await p.waitForTimeout(800);
await p.click('[data-t=inv]');await p.evaluate(()=>{$('#iv-cont').checked=false});
// etiqueta de balança: procurar um artigo de balança com código de 5 dígitos e montar duas etiquetas por peso
const et=await p.evaluate(()=>{for(const g of balForm.values()){if(g.tipo!=='peso'&&g.tipo!=='kg'&&!/p/i.test(g.tipo))continue;const na=12-g.pre.length-g.ni-g.nd;for(const [k,ab] of balIdx){if(!k.startsWith(g.pre+'|'+g.ni+'|'+g.nd+'|'+g.tipo+'|'))continue;const art=k.split('|')[4];const mk=v=>{const b=g.pre+art+String(v).padStart(g.ni+g.nd,'0');return b+checkDigit(b)};return [mk(532),mk(718),ab.desc,g.tipo]}}return [null,null,[...balForm.values()].map(g=>g.tipo).join()]});console.log(et);
await p.evaluate(c=>ivAbrir(c),et[0]);await p.waitForTimeout(150);const q1=await p.inputValue('#iv-qtd');await p.press('#iv-qtd','Enter');await p.waitForTimeout(150);
await p.evaluate(c=>ivAbrir(c),et[1]);await p.waitForTimeout(150);
const q2=await p.inputValue('#iv-qtd'),info=await p.textContent('#iv-exist');console.log(et[2],q1,q2,info);
ok(q2===q1,'2.ª etiqueta: mostra a quantidade da linha anterior ('+q2+')');
ok(await p.isVisible('#iv-add')&&await p.isVisible('#iv-new'),'aparecem Somar e Nova linha');
ok(/esta etiqueta/.test(info),'indica o peso/quantidade da etiqueta nova');
await p.press('#iv-qtd','Enter');await p.waitForTimeout(150);
ok(await p.evaluate(()=>leit.length)===1&&await p.evaluate(()=>fmtQ(leit[0].qtd))===q1,'Enter sem mexer não altera nada (como nos artigos normais)');
console.log(er);await b.close();srv.close();process.exit(fl?1:0)})();
