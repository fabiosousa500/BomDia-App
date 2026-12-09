// Testes antigos assumiam que a app arrancava com um documento «Inventário». Desde a v39 arranca sem documentos:
// este shim cria-o automaticamente (exceto se a página definir window.__semDocTeste).
const pw = require('playwright');
const script = () => {
  const t = setInterval(() => {
    try {
      if (window.__semDocTeste) return clearInterval(t);
      if (typeof docs !== 'undefined' && typeof kvRev !== 'undefined' && 'docs' in kvRev && typeof abrirDoc === 'function') {
        clearInterval(t);
        if (!docs.length) { const d = novoDoc('Inventário', '1'); d.tipo = 'inv'; kvGravarV('docs', docs).then(() => abrirDoc(d.id)); }
      }
    } catch (e) { }
  }, 30);
};
const orig = pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch = async (...a) => {
  const b = await orig(...a);
  const nc = b.newContext.bind(b);
  b.newContext = async (...x) => { const c = await nc(...x); await c.addInitScript(script); return c; };
  const np = b.newPage.bind(b);
  b.newPage = async (...x) => { const p = await np(...x); await p.addInitScript(script); return p; };
  return b;
};
