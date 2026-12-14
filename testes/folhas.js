// Folhas de preços (arcas): criar, picar, imprimir, aviso de preços mudados
const { chromium } = require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];const f=path.join(root,u==='/'?'index.html':u);if(!fs.existsSync(f)){r.writeHead(404);return r.end();}
const t={'.html':'text/html','.js':'text/javascript','.csv':'text/csv','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.mjs':'text/javascript'}[path.extname(f)]||'text/plain';r.writeHead(200,{'Content-Type':t});r.end(fs.readFileSync(f));}).listen(8215);
let fl=0;const ok=(c,m)=>{console.log((c?'OK   ':'FALHA')+' '+m);if(!c)fl++;};
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:390,height:844}})).newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
await p.addInitScript(()=>{window.__semDocTeste=1});
await p.goto('http://localhost:8215/');await p.waitForFunction(()=>typeof artigos!=='undefined'&&artigos.length>1000,null,{timeout:40000});await p.waitForTimeout(500);
const cods=await p.evaluate(()=>{const v=new Set(),o=[];for(const a of artigos){if(a.cod&&!v.has(a.cod)&&numPT(a.preco)>0&&lookup(a.cod)===a){v.add(a.cod);o.push(a.cod);if(o.length>=17)break;}}return o;});
await p.click('[data-t=etq]');await p.waitForTimeout(300);
ok(/Folhas de preços/.test(await p.textContent('#etq-fol')),'Etiquetas mostra o acesso às folhas');
await p.click('#etq-fol button');await p.waitForTimeout(200);
ok(await p.isVisible('#fol'),'abre o ecrã das folhas');
ok(/Ainda não há folhas/.test(await p.textContent('#fol')),'sem folhas: mensagem');
await p.click('#fol [data-a=nova]');await p.waitForSelector('#dlg.on');await p.fill('#dlg-i','Arca 1 · Teste');await p.click('#dlg-ok');await p.waitForTimeout(200);
for(const c of cods.slice(0,16)){await p.fill('#fol-in',c);await p.press('#fol-in','Enter');await p.waitForTimeout(60);}
ok(await p.evaluate(()=>fols[0].itens.length)===16,'16 artigos na folha');
ok(/Mica 2/.test(await p.textContent('#fol-itens')),'parte em micas de 13 (lista)');
await p.fill('#fol-in',cods[0]);await p.press('#fol-in','Enter');await p.waitForTimeout(100);
ok(await p.evaluate(()=>fols[0].itens.length)===16,'não repete o mesmo artigo');
// ordem
await p.click('#fol [data-a=sobe][data-i="1"]');await p.waitForTimeout(100);
ok(await p.evaluate(c=>fols[0].itens[0].cod===c[1]&&fols[0].itens[1].cod===c[0],cods),'▲ muda a ordem');
// nome encurtado
await p.fill('.fol-n[data-i="0"]','Nome Curto');await p.press('.fol-n[data-i="0"]','Tab');await p.waitForTimeout(150);
ok(await p.evaluate(()=>fols[0].itens[0].n==='Nome Curto'),'nome na folha editável');
await p.click('#fol [data-a=imp]');await p.waitForSelector('#fol-saida a[download]',{timeout:20000});
const pdf=await p.evaluate(async()=>{const t=await window.__folUltimo.text();return {pags:(t.match(/\/Type \/Page /g)||[]).length,ini:t.slice(0,8)};});
ok(pdf.ini.startsWith('%PDF')&&pdf.pags===2,'PDF com 2 páginas (2 micas)');
ok(/Em dia/.test(await p.textContent('#fol')),'depois de imprimir: em dia');
await p.selectOption('#fol-fmt','etq');await p.waitForTimeout(150);
ok(await p.evaluate(()=>fols[0].fmt==='etq'&&folN(fols[0])===15)&&/Mica 2/.test(await p.textContent('#fol-itens')),'formato Etiquetas: 15 por mica');
ok(/Reimprimir/.test(await p.textContent('#fol')),'mudar o formato pede para reimprimir');
await p.click('#fol [data-a=imp]');await p.waitForSelector('#fol-saida a[download]',{timeout:20000});
await p.selectOption('#fol-fmt','lista');await p.waitForTimeout(150);
await p.click('#fol [data-a=imp]');await p.waitForSelector('#fol-saida a[download]',{timeout:20000});
// preço muda na lista de artigos
const c3=cods[3];
await p.evaluate(c=>{lookup(c).preco='99,99';},c3);
await p.click('#fol [data-a=lista]');await p.waitForTimeout(150);
const t1=await p.textContent('#fol');
ok(/1 folha\(s\) para reimprimir/.test(t1)&&/99,99/.test(t1),'avisa a folha para reimprimir com o preço novo');
await p.click('[data-t=etq]');await p.waitForTimeout(300);
ok(/para reimprimir/.test(await p.textContent('#etq-fol')),'aviso também no ecrã das Etiquetas');
await p.click('#etq-fol button');await p.waitForTimeout(200);
await p.click('#fol [data-a=imp-pend]');await p.waitForSelector('#fol-saida a[download]',{timeout:20000});
ok(!/para reimprimir/.test(await p.textContent('#fol'))&&/Em dia/.test(await p.textContent('#fol')),'imprimir só as que mudaram deixa tudo em dia');
// segunda folha: mesmo artigo passa de folha
await p.click('#fol [data-a=nova]');await p.waitForSelector('#dlg.on');await p.fill('#dlg-i','Arca 2');await p.click('#dlg-ok');await p.waitForTimeout(200);
await p.fill('#fol-in',cods[5]);await p.press('#fol-in','Enter');await p.waitForSelector('#dlg.on');
ok(/já está na folha/.test(await p.textContent('#dlg-m')),'avisa que o artigo já está noutra folha');await p.click('#dlg-ok');await p.waitForTimeout(200);
ok(await p.evaluate(c=>fols[1].itens.length===1&&!fols[0].itens.some(i=>i.cod===c),cods[5]),'passa o artigo para a folha nova');
// conteúdo escrito na folha: dá o preço por kg e fica para as etiquetas de prateleira
await p.fill('.fol-cv[data-i="0"]','0,7');await p.press('.fol-cv[data-i="0"]','Tab');await p.waitForTimeout(150);await p.selectOption('.fol-cu[data-i="0"]','kg');await p.waitForTimeout(150);
ok(await p.evaluate(c=>{const e=folEtq({cod:c});return e.cv===0.7&&e.cu==='kg'&&etqOver[c].cv===0.7;},cods[5]),'conteúdo escrito na folha fica guardado (0,7 kg)');
ok(/€\/kg/.test(await p.textContent('#fol-itens')),'mostra o preço por kg na lista');
ok(await p.evaluate(()=>{const a=artigos.find(x=>x.rg&&x.cod&&lookup(x.cod)===x&&numPT(x.preco)>0);if(!a)return true;const e=folEtq({cod:a.cod});return !e.bal&&e.cv===1&&e.cu==='kg'&&Math.abs(etqPPU(e)-numPT(a.preco))<1e-9;}),'vendido ao kg: sem «€/kg» no preço, preço por kg em letra pequena');
ok(await p.evaluate(()=>[29,26,14,13,40].map(n=>folPorMica({fmt:'lista',itens:Array(n)})).join()==='10,13,7,13,10'&&folPorMica({fmt:'etq',itens:Array(16)})===8),'reparte os artigos por igual pelas micas');
// número que é código de barras de um artigo e código de outro (acontece no ERP)
const dup=await p.evaluate(()=>{for(const [k,i] of idxBar){const j=idxCod.get(k);if(j!=null&&j!==i)return {k,cod:artigos[j].cod,desc:artigos[j].desc};}return null;});
if(dup){ok(await p.evaluate(d=>folArt({cod:d.cod}).desc===d.desc,dup),'folha mostra o artigo do código, não o do código de barras igual');
await p.fill('#fol-in',dup.k);await p.press('#fol-in','Enter');await p.waitForTimeout(150);
ok(/serve para dois artigos/.test(await p.textContent('#fol-res'))&&(await p.$$('#fol-res [data-a=res]')).length===2,'número repetido: deixa escolher entre os dois');}
else console.log('(sem números repetidos nesta lista: teste saltado)');
// guarda no aparelho
await p.reload();await p.waitForFunction(()=>typeof artigos!=='undefined'&&artigos.length>1000,null,{timeout:40000});
await p.click('[data-t=etq]');await p.waitForTimeout(300);await p.click('#etq-fol button');await p.waitForTimeout(300);
ok(await p.evaluate(()=>fols.length===2&&fols[0].itens.length===15),'folhas ficam guardadas depois de reabrir');
ok(!er.length,'sem erros na página '+er.join(' | '));
await b.close();srv.close();process.exit(fl?1:0);})();
