const { chromium } = require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const root=require('path').resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];const f=path.join(root,u==='/'?'index.html':u);if(!fs.existsSync(f)){r.writeHead(404);return r.end();}
const t={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.csv':'text/csv'}[path.extname(f)]||'text/plain';r.writeHead(200,{'Content-Type':t});r.end(fs.readFileSync(f));}).listen(8201);
let fl=0;const ok=(c,m)=>{console.log((c?'OK   ':'FALHA')+' '+m);if(!c)fl++;};
const espera=p=>p.waitForFunction(()=>typeof artigos!=='undefined'&&artigos.length>1000,null,{timeout:40000}).then(()=>p.waitForTimeout(700));
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:390,height:900}});const p=await ctx.newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
await p.goto('http://localhost:8201/');await espera(p);
await p.click('[data-t=inv]');await p.evaluate(()=>{$('#iv-cont').checked=false});
const cods=await p.evaluate(()=>artigos.filter(a=>a.bar&&a.bar.length===13&&!a.qe).slice(0,3).map(a=>a.bar));
for(const c of cods){await p.evaluate(x=>ivAbrir(x),c);await p.waitForTimeout(60);await p.click('#iv-save');await p.waitForTimeout(100)}
ok(await p.evaluate(()=>docAtual().leit.length)===3,'3 leituras feitas');
// 1) cópia de segurança: recarregar cria docs_bak; apagar 'docs' e recarregar -> recupera
await p.reload();await espera(p);
ok(await p.evaluate(async()=>{const b=await kvGet('docs_bak');return b&&b[0]&&b[0].leit.length})===3,'cópia de segurança criada no arranque');
await p.evaluate(()=>kvDel('docs'));await p.reload();await espera(p);
ok(await p.evaluate(()=>docAtual()&&docAtual().leit.length)===3,'docs apagado -> recuperado da cópia de segurança');
// 2) falha a ler os documentos -> não grava por cima
await p.addInitScript(()=>{window.__falhar=true});
await p.reload();await p.evaluate(()=>{});
await p.waitForFunction(()=>typeof kvLerV==='function');
// simular: depois de carregar, apagar a revisão em memória como se a leitura tivesse falhado e tentar gravar
await espera(p);
await p.evaluate(async()=>{delete kvRev.docs; docs=[]; leit=[]; await salvarLeit();});
ok(await p.evaluate(async()=>{const d=await kvGet('docs');return d&&d[0]&&d[0].leit.length})===3,'sem leitura feita, a app NÃO grava a lista vazia por cima');
await p.reload();await espera(p);
// 3) conflito: outra janela gravou entretanto
await p.evaluate(async()=>{const d=await db();await new Promise(r=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(999,'docs@rev');t.oncomplete=r});});
await p.evaluate(async()=>{await salvarLeit()});await p.waitForTimeout(200);
ok(await p.evaluate(()=>!!document.getElementById('janela-ov')&&document.getElementById('janela-ov').style.display==='flex'),'gravação em conflito -> aviso em vez de apagar');
await p.reload();await espera(p);
// 4) duas janelas
const p2=await ctx.newPage();await p2.goto('http://localhost:8201/');await espera(p2);
ok(await p2.evaluate(()=>janelaBloqueada&&document.getElementById('janela-ov').style.display==='flex'),'2.ª janela: aparece o aviso «aberta noutra janela»');
ok(await p.evaluate(()=>!janelaBloqueada),'1.ª janela continua a funcionar');
await p2.click('#janela-usar');await espera(p2);await p.waitForTimeout(500);
ok(await p2.evaluate(()=>!janelaBloqueada),'«Usar esta janela» passa o controlo para a 2.ª');
ok(await p.evaluate(()=>janelaBloqueada),'e a 1.ª fica bloqueada');
const antes=await p2.evaluate(async()=>(await kvGet('docs'))[0].leit.length);
await p.evaluate(async()=>{leit.push({id:'x',lido:'1',final:'1',desc:'',qtd:1,t:Date.now()});await salvarLeit()});
ok(await p2.evaluate(async()=>(await kvGet('docs'))[0].leit.length)===antes,'a janela bloqueada não grava');
// 5) armazenamento persistente pedido
ok(await p2.evaluate(()=>/navigator\.storage\.persist/.test(document.documentElement.innerHTML)),'pede armazenamento persistente');
console.log(er);await b.close();srv.close();process.exit(fl?1:0)})();
