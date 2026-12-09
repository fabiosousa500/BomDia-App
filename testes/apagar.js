// Apagar guias: aviso quando ainda não foi exportada e não voltar a aparecer (cópia de segurança) ao reabrir a app
const { chromium } = require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const root=require('path').resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];const f=path.join(root,u==='/'?'index.html':u);if(!fs.existsSync(f)){r.writeHead(404);return r.end();}
const t={'.html':'text/html','.js':'text/javascript','.csv':'text/csv','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.mjs':'text/javascript'}[path.extname(f)]||'text/plain';r.writeHead(200,{'Content-Type':t});r.end(fs.readFileSync(f));}).listen(8213);
let fl=0;const ok=(c,m)=>{console.log((c?'OK   ':'FALHA')+' '+m);if(!c)fl++;};
const espera=async p=>{await p.waitForFunction(()=>typeof artigos!=='undefined'&&artigos.length>1000,null,{timeout:40000});await p.waitForTimeout(700);};
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:390,height:844}})).newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
await p.addInitScript(()=>{window.__semDocTeste=1});
await p.goto('http://localhost:8213/');await espera(p);await p.click('[data-t=inv]');
const novo=async nome=>{if(await p.isVisible('#iv-novodoc'))await p.click('#iv-novodoc');else{if(!await p.isVisible('#dc-new'))await p.click('#dc-trocar');await p.click('#dc-new');}await p.click('[data-tipo=guia]');await p.fill('#wz-nome',nome);await p.click('#wz-s');await p.click('[data-arm="1"]');await p.click('#wz-s');await p.waitForTimeout(300);};
const picar=async()=>{const c=await p.evaluate(()=>artigos.filter(a=>a.bar&&a.bar.length===13&&!a.qe)[5].bar);await p.evaluate(x=>ivAbrir(x),c);await p.waitForTimeout(100);await p.click('#iv-save');await p.waitForTimeout(200);};
const apagar=async(aceitar)=>{await p.evaluate(()=>{$('#dc-mais').hidden=false});await p.click('#dc-del');await p.waitForTimeout(200);const m=await p.textContent('#dlg-m');await p.click(aceitar?'#dlg-ok':'#dlg-c');await p.waitForTimeout(400);return m;};
await novo('A1');await picar();
// reabrir: faz a cópia de segurança com a guia lá dentro
await p.reload();await espera(p);await p.click('[data-t=inv]');
ok(await p.evaluate(()=>docs.length===1&&docs[0].leit.length===1),'guia gravada e reaberta');
let m=await apagar(false);
ok(/ATENÇÃO/.test(m)&&/ainda não foi transferido/.test(m),'aviso ao apagar uma guia que ainda não foi transferida');
ok(await p.evaluate(()=>docs.length)===1,'Cancelar não apaga');
m=await apagar(true);
ok(await p.evaluate(()=>docs.length)===0,'apagada');
await p.reload();await espera(p);await p.click('[data-t=inv]');
ok(await p.evaluate(()=>docs.length)===0,'depois de reabrir a app a guia apagada não volta da cópia de segurança');
// guia exportada: aviso normal; alterada depois de exportar: aviso forte
await novo('B2');await picar();await p.evaluate(()=>marcarExportado());await p.waitForTimeout(200);
m=await apagar(false);ok(!/ATENÇÃO/.test(m)&&/Apagar o documento/.test(m),'guia já transferida: pergunta normal');
await p.waitForTimeout(20);await picar();await p.click('#iv-dlg-somar').catch(()=>{});await p.waitForTimeout(200);
m=await apagar(false);ok(/ATENÇÃO/.test(m)&&/alterado depois de exportar/.test(m),'alterada depois de exportar: aviso forte');
// com duas guias, apagar uma e reabrir: só a outra fica
await novo('C3');await picar();await p.reload();await espera(p);await p.click('[data-t=inv]');
await p.evaluate(()=>abrirDoc(docs.find(d=>d.nome==='Guia C3'||d.nome==='C3').id));await p.waitForTimeout(200);await apagar(true);
await p.evaluate(()=>kvDel('docs'));await p.reload();await espera(p);   // simula perda dos dados: recupera da cópia
ok(await p.evaluate(()=>docs.length===1&&/B2/.test(docs[0].nome)),'a cópia de segurança continua a funcionar e já não tem a guia apagada');
ok(er.length===0,'sem erros na página '+er.join(' | '));
await b.close();srv.close();process.exit(fl?1:0)})();
