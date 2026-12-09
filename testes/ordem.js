const { chromium } = require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const root=require('path').resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];const f=path.join(root,u==='/'?'index.html':u);if(!fs.existsSync(f)){r.writeHead(404);return r.end();}
const t={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.csv':'text/csv'}[path.extname(f)]||'text/plain';r.writeHead(200,{'Content-Type':t});r.end(fs.readFileSync(f));}).listen(8190);
let fl=0;const ok=(c,m)=>{console.log((c?'OK   ':'FALHA')+' '+m);if(!c)fl++;};
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:390,height:900}})).newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
await p.goto('http://localhost:8190/');await p.waitForFunction(()=>typeof artigos!=='undefined'&&artigos.length>1000,null,{timeout:30000});await p.waitForTimeout(800);
await p.click('[data-t=inv]');await p.evaluate(()=>{$('#iv-cont').checked=false});
const cods=await p.evaluate(()=>artigos.filter(a=>a.bar&&a.bar.length===13&&!a.qe&&!a.dep).slice(0,8).map(a=>a.bar));
for(const c of cods){await p.evaluate(x=>ivAbrir(x),c);await p.waitForTimeout(60);await p.click('#iv-save');await p.waitForTimeout(80)}
const ordem=()=>p.evaluate(()=>construirPlt('1').trim().split('\r\n').map(x=>x.split('|')[0]));
ok(JSON.stringify(await ordem())===JSON.stringify(cods),'ordem inicial do .plt = ordem de picagem');
await p.click('#lt-ord');await p.waitForTimeout(150);await p.locator('#lt-tit').scrollIntoViewIfNeeded();await p.screenshot({path:'/tmp/etq/ordem.png'});
let ns=await p.$$eval('#lt-list .item .n',e=>e.map(x=>x.textContent));ok(ns.join()==='1,2,3,4,5,6,7,8','vista por ordem do ficheiro, numerada ('+ns.join()+')');
// ▲ na linha 3
let ids=await p.$$eval('#lt-list .item[data-l]',e=>e.map(x=>x.dataset.l));
await p.click('#lt-list [data-up="'+ids[2]+'"]');await p.waitForTimeout(100);
let o=await ordem();ok(o[1]===cods[2]&&o[2]===cods[1],'▲ sobe uma posição');
await p.click('#lt-list [data-dn="'+ids[2]+'"]');await p.waitForTimeout(100);
ok(JSON.stringify(await ordem())===JSON.stringify(cods),'▼ volta a descer');
// mover o último (8) para depois do 2
await p.click('#lt-list [data-mv="'+ids[7]+'"]');await p.waitForTimeout(100);
ok(!(await p.locator('#lt-mv').isHidden()),'aparece o aviso «a mover»');
await p.click('#lt-list [data-after="'+ids[1]+'"]');await p.waitForTimeout(150);
o=await ordem();const esp=[cods[0],cods[1],cods[7],...cods.slice(2,7)];ok(JSON.stringify(o)===JSON.stringify(esp),'mover para depois da linha 2');
// mover o 3.º para o início
ids=await p.$$eval('#lt-list .item[data-l]',e=>e.map(x=>x.dataset.l));
await p.click('#lt-list [data-mv="'+ids[2]+'"]');await p.waitForTimeout(80);await p.click('#lt-list [data-after=""]');await p.waitForTimeout(120);
o=await ordem();ok(o[0]===cods[7],'mover para o início');
// persistência
await p.reload();await p.waitForFunction(()=>typeof artigos!=='undefined'&&artigos.length>1000);await p.waitForTimeout(500);
ok(JSON.stringify(await ordem())===JSON.stringify(o),'a nova ordem sobrevive ao recarregar');
// cancelar
await p.click('[data-t=inv]');await p.click('#lt-ord');ids=await p.$$eval('#lt-list .item[data-l]',e=>e.map(x=>x.dataset.l));await p.click('#lt-list [data-mv="'+ids[0]+'"]');await p.click('#lt-mv-x');await p.waitForTimeout(80);ok(await p.locator('#lt-mv').isHidden(),'cancelar o movimento');
// quantidades inalteradas e voltar às últimas
const q=await p.evaluate(()=>leit.map(l=>l.qtd).join());ok(q==='1,1,1,1,1,1,1,1','quantidades inalteradas');
await p.click('#lt-ord');ok((await p.locator('#lt-list .item').count())===8,'voltar à vista das últimas leituras');
console.log(er);await b.close();srv.close();process.exit(fl?1:0)})();
