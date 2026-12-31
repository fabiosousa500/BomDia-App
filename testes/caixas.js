// Caixas ligadas à unidade (v57)
const { chromium } = require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];const f=path.join(root,u==='/'?'index.html':u);if(!fs.existsSync(f)){r.writeHead(404);return r.end();}
const t={'.html':'text/html','.js':'text/javascript','.csv':'text/csv','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.mjs':'text/javascript'}[path.extname(f)]||'text/plain';r.writeHead(200,{'Content-Type':t});r.end(fs.readFileSync(f));}).listen(8231);
let fl=0;const ok=(c,m)=>{console.log((c?'OK   ':'FALHA')+' '+m);if(!c)fl++;};
const CX='08714789733463',UN='8714789733487';
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:390,height:900}})).newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
const abre=async()=>{await p.goto('http://localhost:8231/');await p.waitForFunction(()=>typeof artigos!=='undefined'&&artigos.length>1000&&docAtual(),null,{timeout:40000});await p.waitForTimeout(500);await p.click('[data-t=inv]');await p.evaluate(()=>{$('#iv-cont').checked=false});};
await abre();
const ler=async c=>{await p.evaluate(c=>ivAbrir(c),c);await p.waitForTimeout(150);};
// a que vem com a app
for(const [n,c] of [['14 dígitos',CX],['13 dígitos',CX.slice(1)],['GS1-128','01'+CX+'10LOTE1']]){await ler(c);ok(await p.evaluate(()=>cur.final)===UN&&await p.inputValue('#iv-qtd')==='12',n+' → unidade × 12');if(process.env.FOTO&&n==='14 dígitos')await p.screenshot({path:process.env.FOTO+'1.png'});await p.click('#iv-cancel');}
await ler(UN);ok(await p.inputValue('#iv-qtd')==='1','a unidade continua a propor 1');await p.click('#iv-cancel');
await ler(CX);await p.click('#iv-save');await p.waitForTimeout(150);
const plt=await p.evaluate(()=>leit.map(l=>l.final+'|'+l.qtd));ok(plt.join()===UN+'|12','linha guardada com o código da unidade: '+plt);
await ler(CX);ok(/já picado/i.test(await p.textContent('#iv-exist'))&&/esta etiqueta: 12 un/.test(await p.textContent('#iv-exist')),'2.ª caixa: já picado, indica 12 un.');await p.click('#iv-cancel');
// unidade ainda fora da lista do ERP: guarda na mesma o código da unidade
await p.evaluate(()=>CX_BASE.push(['2999999999984','2999999999977',10]));await ler('02999999999984');
ok(await p.evaluate(()=>cur.final)==='2999999999977'&&await p.inputValue('#iv-qtd')==='10'&&/FORA DA LISTA/.test(await p.textContent('#iv-desc'))&&!await p.isVisible('#iv-ligar'),'unidade fora da lista: código da unidade × 10, com aviso');await p.click('#iv-cancel');
ok(await p.evaluate(()=>{pcBuscar('02999999999984');return /ainda não está na lista/.test($('#pc-res').textContent)}),'Preços avisa que a unidade não está na lista');
await p.evaluate(()=>{CX_BASE.pop();$('#pc-res').innerHTML=''});
ok(await p.evaluate(()=>(cxAchar('08700216907460')||{}).u)==='8700216907477','Evax: caixa → unidade');
// caixa desconhecida: ligar (ITF-14 com 1.º dígito 1, cuja conversão também não está na lista)
const it=await p.evaluate(()=>{const s='1299999999999';let t=0;for(let i=0;i<13;i++)t+=(+s[i])*(i%2?1:3);return s+(10-t%10)%10});
await ler(it);ok(await p.isVisible('#iv-ligar'),'código desconhecido mostra «Ligar à unidade»');if(process.env.FOTO)await p.screenshot({path:process.env.FOTO+'2.png'});
await p.click('#iv-ligar');await p.fill('#cx-in','000000');await p.press('#cx-in','Enter');ok(await p.isVisible('#cx-in'),'unidade que não existe não é aceite');
await p.fill('#cx-in',UN);await p.press('#cx-in','Enter');await p.fill('#cx-q','0');await p.press('#cx-q','Enter');ok(await p.isVisible('#cx-q'),'quantidade 0 não é aceite');
if(process.env.FOTO){await p.fill('#cx-q','24');await p.waitForTimeout(3800);await p.screenshot({path:process.env.FOTO+'3.png'});}
await p.fill('#cx-q','24');await p.press('#cx-q','Enter');await p.waitForTimeout(300);
ok(await p.evaluate(()=>cur.final)===UN&&/esta etiqueta: 24 un/.test(await p.textContent('#iv-exist')),'depois de ligar, o painel fica logo com a unidade e 24');
ok(!await p.isVisible('#iv-ligar'),'o botão desaparece');
ok(await p.evaluate(c=>cxAchar(converter(c)),it)===null,'o código convertido da unidade não é confundido com a caixa');
await abre();await ler(it);ok(await p.evaluate(()=>cur.final)===UN,'fica lembrada depois de reabrir');await p.click('#iv-cancel');
// Preços e Faturas
await p.click('[data-t=precos]');await p.fill('#pc-in',CX);ok(/Caixa de 12 un/.test(await p.textContent('#pc-card')),'Preços reconhece a caixa');
ok(await p.evaluate(([c,u])=>(ftAcha({linhas:[{id:'a',ean:u,qf:12,qr:null}]},c)||{}).id,[CX,UN])==='a','Faturas encontra a linha da unidade pela caixa');
// a lista do ERP manda
ok(await p.evaluate(([c,u])=>{const x=c.slice(1);artigos.push({bar:x,cod:'X',desc:'ERP',preco:'1',dep:0,qe:12,pl:'',rg:null,tx:null,stk:null,n:'erp',b:x,c:'x'});indexar();return cxAchar(c)===null&&resolver(c)===x},[CX,UN]),'se o ERP tiver o código da caixa, manda o ERP');
// Mais: lista e desligar
await p.click('[data-t=art]');await p.click('#cx-det summary');ok(await p.textContent('#cx-n')===String(1+await p.evaluate(()=>CX_BASE.length)),'Mais mostra as caixas todas');if(process.env.FOTO){await p.waitForTimeout(200);await p.locator('#cx-det').screenshot({path:process.env.FOTO+'4.png'});}
await p.click('#cx-lista [data-k]');await p.click('#dlg-ok');await p.waitForTimeout(200);ok(await p.evaluate(()=>Object.keys(caixas).length)===0,'desligar funciona');
ok(!er.length,'sem erros '+er);await b.close();srv.close();process.exit(fl?1:0)})();
