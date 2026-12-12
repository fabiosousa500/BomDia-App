// Compras: ficheiros do ERP inventados (nunca usar dados reais aqui: o repositório é público)
const { chromium } = require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const root=require('path').resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];const f=path.join(root,u==='/'?'index.html':u);if(!fs.existsSync(f)){r.writeHead(404);return r.end();}
const t={'.html':'text/html','.js':'text/javascript','.csv':'text/csv','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.mjs':'text/javascript'}[path.extname(f)]||'text/plain';r.writeHead(200,{'Content-Type':t});r.end(fs.readFileSync(f));}).listen(8214);
let fl=0;const ok=(c,m)=>{console.log((c?'OK   ':'FALHA')+' '+m);if(!c)fl++;};
const DIA=864e5, hoje=new Date(); const H=Date.UTC(hoje.getFullYear(),hoje.getMonth(),hoje.getDate());
const fd=t=>{const d=new Date(t);return String(d.getUTCDate()).padStart(2,'0')+'/'+String(d.getUTCMonth()+1).padStart(2,'0')+'/'+d.getUTCFullYear();};
const seg=t=>t-((new Date(t).getUTCDay()+6)%7)*DIA;
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:390,height:844}})).newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
await p.addInitScript(()=>{window.__semDocTeste=1});
await p.goto('http://localhost:8214/');await p.waitForFunction(()=>typeof artigos!=='undefined'&&artigos.length>1000,null,{timeout:40000});await p.waitForTimeout(500);
// artigos reais da lista (só códigos), com stock conhecido no Cais
const arts=await p.evaluate(()=>artigos.filter(a=>a.cod&&a.stk&&a.stk.some(s=>s.l==='Arm. 3'&&s.q===0)&&!/deposito/i.test(a.desc)).map(a=>a.cod)).then(x=>[...new Set(x)].slice(0,40));
const [A,B,C,D,E]=arts;   // E: comprado ao 20 só há 500 dias (2 anos de compras)  // A vende 10/semana; B mais barato no 26 mas preço antigo; C mais barato no 26 (recente); D não vende
// documentos: 2 fornecedores semanais (26 e 20) a entregar no Cais (secção 2) às quartas
let docs=['Data;TipoDoc;Seccao;Numero;NumFornecedor;CodFornecedor;Fornecedor;Total'];
const QUA=H-((new Date(H).getUTCDay()+4)%7||7)*DIA;   // última quarta-feira antes de hoje
for(let i=0;i<40;i++){const t=QUA-i*7*DIA;docs.push(fd(t)+';"V/FAC";"2";'+i+';"X";26;"FORNECEDOR UM";100,00');docs.push(fd(t)+';"V/FAC";"2";'+(100+i)+';"Y";20;"FORNECEDOR DOIS";80,00');}
// linhas de compra: todos os 40 artigos aos dois (para serem semanais), com preços escolhidos
let lin=['Data;TipoDoc;Seccao;Numero;CodFornecedor;Armazem;Artigo;Qtd;PrecoUnit;Desc1;Desc2;Desc3;ValorLiquido;EncargosInt;EncargosExt;CustoUnit;NaoMovStk;Conversao'];
const L=(t,f,a,q,c,e)=>lin.push(fd(t)+';"V/FAC";"2";1;'+f+';"3";"'+a+'";'+q+',000000;0;0;0;0;0;0;'+(e||'0')+';'+c+';False;False');
// por defeito o 20 é mais barato (1,00 contra 1,10); duas compras iguais a cada um (sem «promoções»)
const preco={26:a=>a===C?'0,700000':'1,100000',20:a=>a===A?'0,800000':a===B||a===C?'0,900000':'1,000000'};
for(const a of arts.filter(x=>x!==E))for(const t of [H-20*DIA,H-6*DIA]){
  if(a!==B)L(t,26,a,12,preco[26](a));          // B: o 26 só tem um preço de há 100 dias (0,50) -> antigo, fica no 20
  L(t,20,a,12,preco[20](a),a===A?'0,100000':0); // A: custo 0,80 + encargo 0,10 = 0,90
}
L(H-100*DIA,26,B,12,'0,500000');
L(H-500*DIA,20,E,12,'1,000000');
// fornecedor 99: era semanal há mais de um ano (não pode aparecer como semanal hoje)
for(let i=0;i<40;i++){docs.push(fd(QUA-(420+i*7)*DIA)+';"V/FAC";"2";'+(500+i)+';"Z";99;"FORNECEDOR ANTIGO";500,00');}
for(const a of arts)L(QUA-430*DIA,99,a,12,'0,300000');                // C: o 26 é mais barato (0,70) e recente -> fica no 26
// vendas: A 10 por semana no Cais durante 3 anos
let vend=['Semana;Armazem;Artigo;Vendas;Perdas'];
for(let w=seg(H)-156*7*DIA;w<seg(H);w+=7*DIA)vend.push('"'+fd(w)+' 00:00:00";"3";"'+A+'";10,000000;0,000000');
for(let w=seg(H)-10*7*DIA;w<seg(H);w+=7*DIA)vend.push('"'+fd(w)+' 00:00:00";"3";"'+C+'";5,000000;0,000000');
for(let w=seg(H)-10*7*DIA;w<seg(H);w+=7*DIA)vend.push('"'+fd(w)+' 00:00:00";"3";"'+E+'";3,000000;0,000000');
await p.click('[data-t=cmp]');await p.waitForTimeout(200);
ok(await p.isHidden('#cmp-form'),'sem dados: só mostra o carregamento');
await p.setInputFiles('#cmp-file',[{name:'a.csv',mimeType:'text/csv',buffer:Buffer.from(docs.join('\r\n'))},{name:'b.csv',mimeType:'text/csv',buffer:Buffer.from(lin.join('\r\n'))},{name:'c.csv',mimeType:'text/csv',buffer:Buffer.from(vend.join('\r\n'))}]);
await p.waitForSelector('#dlg.on');const m=await p.textContent('#dlg-m');await p.click('#dlg-ok');
ok(/Documentos de fornecedor: 120/.test(m)&&/Linhas de compra/.test(m)&&/Vendas/.test(m),'reconhece os 3 ficheiros');
ok(await p.isVisible('#cmp-form'),'mostra o formulário');
const forn=await p.evaluate(()=>[...$('#cmp-forn').options].map(o=>o.value));
ok(forn.join()==='26,20','encontra os 2 fornecedores semanais, por valor comprado (o antigo, de há mais de um ano, não conta)');
await p.selectOption('#cmp-forn','20');await p.selectOption('#cmp-arm','3');
ok(/quarta/.test(await p.textContent('#cmp-padrao')),'descobre o dia de entrega (quarta)');
const e1=new Date(H+DIA).toISOString().slice(0,10),e2=new Date(H+8*DIA).toISOString().slice(0,10);
await p.fill('#cmp-e1',e1);await p.fill('#cmp-e2',e2);await p.click('#cmp-calc');await p.waitForSelector('.cmp-filtro');
const r=await p.evaluate(([A,B,C,D,E])=>{const g=a=>cmpRes.linhas.find(l=>l.art===a);return {A:g(A),B:g(B),C:g(C),D:g(D),E:g(E)};},[A,B,C,D,E]);
ok(r.A&&r.A.cat==='enc'&&Math.abs(r.A.custo-0.9)<1e-9,'A: custo com encargos (0,80 + 0,10)');
ok(r.A.sug>0&&r.A.sug%12===0,'A: sugere compra em caixas de 12 ('+r.A.sug+')');
ok(r.A.prev>11&&r.A.prev<14,'A: previsão ~10/semana para 9 dias ('+r.A.prev.toFixed(1)+')');
ok(r.B&&r.B.cat!=='outro'&&r.B.notas.some(n=>/pode ter deixado de vender/.test(n)),'B: preço antigo do outro não conta (fica aqui, com nota)');
ok(r.C&&r.C.cat==='outro','C: mais barato e recente no outro fornecedor');
ok(r.D&&r.D.cat==='semv','D: sem vendas');
ok(r.E&&r.E.cat==='enc'&&r.E.notas.some(n=>/há mais de um ano/.test(n)),'E: comprado há 500 dias entra na lista, com nota');
// editar quantidade e fixar fornecedor
await p.fill('.cmp-q[data-a="'+A+'"]','50');await p.press('.cmp-q[data-a="'+A+'"]','Tab');await p.waitForTimeout(200);
ok(await p.evaluate(a=>cmpQtd(cmpRes.linhas.find(l=>l.art===a)),A)===50,'quantidade alterada fica guardada');
await p.click('.cmp-filtro[data-f=outro]');await p.click('.cmp-fix[data-a="'+C+'"]');await p.waitForTimeout(300);
ok(await p.evaluate(c=>cmpRes.linhas.find(l=>l.art===c).cat!=='outro'&&cmpFixo[c]==='20',C),'📌 fixar: o artigo passa para este fornecedor');
// recarregar: dados, quantidades e fixação continuam
await p.reload();await p.waitForFunction(()=>typeof artigos!=='undefined'&&artigos.length>1000);await p.waitForTimeout(400);
await p.click('[data-t=cmp]');await p.waitForTimeout(300);await p.selectOption('#cmp-forn','20');await p.selectOption('#cmp-arm','3');
await p.fill('#cmp-e1',e1);await p.fill('#cmp-e2',e2);await p.click('#cmp-calc');await p.waitForSelector('.cmp-filtro');
ok(await p.evaluate(([a,c])=>cmpQtd(cmpRes.linhas.find(l=>l.art===a))===50&&cmpFixo[c]==='20',[A,C]),'depois de reabrir: dados, quantidade e fixação mantêm-se');
// stock total: o negativo de uma loja desconta na outra (transferências por fazer)
const st=await p.evaluate(a=>{const art=artigos[idxCod.get(a)],old=art.stk,r={};
 const t=(v,c)=>{art.stk=[{l:'Arm. 1',q:v},{l:'Arm. 3',q:c}];const l=cmpCalcular(cmpRes.forn,'3',cmpRes.e1,cmpRes.e2).linhas.find(x=>x.art===a);return {stk:l.stk,n:l.notas.join(' | ')};};
 r.a=t(-3,4);r.b=t(5,-2);r.c=t(-1,1);r.d=t(2,3);art.stk=old;return r;},A);
ok(st.a.stk===1&&/Vales negativo/.test(st.a.n),'Cais 4 e Vales −3: conta 1 no Cais, com nota');
ok(st.b.stk===0&&/transferência por fazer/.test(st.b.n),'Cais −2: conta 0, com nota');
ok(st.c.stk===0&&/sem stock/.test(st.c.n),'Cais 1 e Vales −1: stock total 0, sem stock');
ok(st.d.stk===3,'sem negativos: conta o stock da loja ('+st.d.stk+')');
ok(er.length===0,'sem erros na página '+er.join(' | '));
await b.close();srv.close();process.exit(fl?1:0)})();
