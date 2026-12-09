const { chromium } = require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const root=require('path').resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];const f=path.join(root,u==='/'?'index.html':u);if(!fs.existsSync(f)){r.writeHead(404);return r.end();}
const t={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.csv':'text/csv'}[path.extname(f)]||'text/plain';r.writeHead(200,{'Content-Type':t});r.end(fs.readFileSync(f));}).listen(8180);
let fl=0;const ok=(c,m)=>{console.log((c?'OK   ':'FALHA')+' '+m);if(!c)fl++;};
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:390,height:900}})).newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
await p.goto('http://localhost:8180/');await p.waitForFunction(()=>typeof artigos!=='undefined'&&artigos.length>1000,null,{timeout:30000});await p.waitForTimeout(800);
ok(await p.locator('#tabs button[data-t=leit]').count()===0,'separador Leituras já não existe');
await p.click('[data-t=inv]');await p.evaluate(()=>{$('#iv-cont').checked=false});
const cods=await p.evaluate(()=>artigos.filter(a=>a.bar&&a.bar.length===13&&!a.qe).slice(0,20).map(a=>a.bar));
const pico=async(c,q)=>{await p.evaluate(x=>ivAbrir(x),c);await p.waitForTimeout(80);if(q!=null){await p.fill('#iv-qtd',String(q));}await p.click('#iv-save');await p.waitForTimeout(120)};
await p.evaluate(c=>ivAbrir(c),cods[0]);await p.waitForTimeout(100);
ok(await p.inputValue('#iv-qtd')==='1','artigo novo: quantidade 1 por defeito');
ok(await p.evaluate(()=>{const q=$('#iv-qtd');return document.activeElement===q&&q.selectionStart===0&&q.selectionEnd===q.value.length}),'quantidade 1 está selecionada');
await p.keyboard.type('5');ok(await p.inputValue('#iv-qtd')==='5','escrever substitui logo o 1');await p.click('#iv-save');await p.waitForTimeout(150);
await pico(cods[1],null);await pico(cods[2],3);
let l=await p.$$eval('#lt-list .item',e=>e.map(x=>({n:x.classList.contains('novo'),q:x.querySelector('.q').firstChild.textContent})));console.log(l);
ok(l.length===3&&l[0].n&&!l[1].n&&!l[2].n,'a última picada fica no topo e destacada');
// repicar o 1.º e alterar quantidade => sobe e fica destacado
await p.evaluate(c=>ivAbrir(c),cods[0]);await p.waitForTimeout(100);await p.fill('#iv-qtd','9');await p.click('#iv-save');await p.waitForTimeout(150);
l=await p.$$eval('#lt-list .item',e=>e.map(x=>({n:x.classList.contains('novo'),q:x.querySelector('.q').firstChild.textContent})));console.log(l);
ok(l[0].q==='9'&&l[0].n&&l.length===3,'alterar a quantidade: a linha sobe e fica destacada');
// nova linha do mesmo artigo => a anterior mantém-se
await p.evaluate(c=>ivAbrir(c),cods[1]);await p.waitForTimeout(100);await p.fill('#iv-qtd','2');await p.click('#iv-new');await p.waitForTimeout(150);
const ids=await p.$$eval('#lt-list .item',e=>e.map(x=>x.dataset.l));l=await p.$$eval('#lt-list .item',e=>e.map(x=>({n:x.classList.contains('novo'),q:x.querySelector('.q').firstChild.textContent})));console.log(l);
ok(l.length===4&&l[0].q==='2'&&l[0].n&&!l[1].n,'nova linha: aparece no topo e as anteriores ficam onde estavam');
// muitas linhas
for(let i=3;i<20;i++)await pico(cods[i],1);
ok(await p.locator('#lt-list .item').count()===15,'mostra só as últimas 15');ok(!(await p.locator('#lt-mais').isHidden()),'botão Ver todas visível');
await p.click('#lt-mais');await p.waitForTimeout(100);const nt=await p.locator('#lt-list .item').count();ok(nt===21,'Ver todas mostra tudo ('+nt+')');ok(!(await p.locator('#lt-f').isHidden()),'filtro aparece com a lista completa');
await p.click('#lt-mais');ok(await p.locator('#lt-list .item').count()===15,'voltar às últimas 15');
// exportação continua igual
const plt=await p.evaluate(()=>construirPlt('1'));console.log(plt.split('\r\n').filter(Boolean).length, plt.split('\r\n').filter(Boolean).slice(-2));ok(plt.split('\r\n').filter(Boolean).length===22,'o .plt: 20 artigos + nova linha + taxa Volta');
ok(await p.isVisible('#ex-down'),'botões de exportar no mesmo ecrã');
console.log(er);await b.close();srv.close();process.exit(fl?1:0)})();
