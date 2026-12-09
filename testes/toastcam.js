const { chromium } = require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const root=require('path').resolve(__dirname,'..');
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];const f=path.join(root,u==='/'?'index.html':u);if(!fs.existsSync(f)){r.writeHead(404);return r.end();}
const t={'.html':'text/html','.js':'text/javascript','.csv':'text/csv','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.mjs':'text/javascript'}[path.extname(f)]||'text/plain';r.writeHead(200,{'Content-Type':t});r.end(fs.readFileSync(f));}).listen(8206);
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:390,height:844}})).newPage();
await p.addInitScript(()=>{window.BarcodeDetector=class{static async getSupportedFormats(){return['ean_13']}async detect(){return[]}};navigator.mediaDevices.getUserMedia=async()=>{const c=document.createElement('canvas');c.width=64;c.height=48;c.getContext('2d').fillRect(0,0,64,48);return c.captureStream(5)}});
await p.goto('http://localhost:8206/');await p.waitForFunction(()=>typeof artigos!=='undefined'&&artigos.length>1000,null,{timeout:40000});await p.waitForTimeout(600);
await p.click('[data-t=inv]');await p.evaluate(()=>{$('#iv-cont').checked=true});
const c=await p.evaluate(()=>artigos.find(a=>a.bar&&a.bar.length===13&&!a.qe).bar);
await p.evaluate(y=>ivAbrir(y),c);await p.waitForTimeout(100);await p.click('#iv-save');await p.waitForTimeout(900);
const r=await p.evaluate(()=>{const t=$('#toast').getBoundingClientRect(),x=$('#cam-x').getBoundingClientRect();return {cam:$('#cam').classList.contains('on'),toastVis:$('#toast').style.display,sobrepoe:!(t.bottom<x.top||t.top>x.bottom),sel:$('#dc-sel').selectedOptions[0].textContent}});
console.log(r);await p.screenshot({path:'/tmp/etq/toastcam.png'});await b.close();srv.close();process.exit(r.cam&&!r.sobrepoe&&/1 linhas/.test(r.sel)?0:1)})();
