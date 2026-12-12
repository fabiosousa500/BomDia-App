'use strict';
/* ====================================================================
   Folhas de preços (arcas de congelados, quadros…)
   Cada folha = lista de artigos por ordem. Imprime em A4 ao alto, só os
   primeiros 20 cm (corta-se pela linha e mete-se numa mica cortada a 20 cm).
   Guarda os preços da última impressão: avisa quais folhas reimprimir.
   ==================================================================== */
const FOL = { N: 14, ALT: 200 };   // artigos por mica; altura útil (mm)
let fols = [], folCarregado = false, folMontado = false, folAtual = null;

const folSalvar = () => kvSet('folhas', fols);
const folNid = () => 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const folHoje = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear(); };
async function folCarregar() {
  if (folCarregado) return; folCarregado = true;
  try { fols = (await kvGet('folhas')) || []; } catch (e) { fols = []; }
}

/* ---------- preço atual de uma linha ---------- */
function folArt(it) { return lookup(it.cod); }
function folKg(a) { return !!(a && (a.rg || (/\s(kg|kgs)\.?$/i.test(a.desc) && !/\d\s*(kg|kgs)\.?$/i.test(a.desc)))); }
function folPreco(it) { const a = folArt(it); return a ? numPT(a.preco) : null; }
function folNome(it) { const a = folArt(it); return it.n || (a ? a.desc : it.cod); }

/* ---------- o que mudou desde a última impressão ---------- */
function folMud(f) {
  if (!f.imp) return { nunca: true, precos: [], lista: false, falta: f.itens.filter(it => !folArt(it)).length, pend: f.itens.length > 0 };
  const precos = [];
  f.itens.forEach(it => { const p = folPreco(it), o = f.imp.p[it.cod]; if (p != null && o != null && Math.abs(p - o) > 0.001) precos.push({ n: folNome(it), o, p }); });
  const lista = f.imp.sig !== folSig(f);
  return { nunca: false, precos, lista, falta: f.itens.filter(it => !folArt(it)).length, pend: precos.length > 0 || lista };
}
const folSig = f => f.itens.map(it => it.cod + '=' + (it.n || '')).join('|') + '#' + f.nome;
const folPendentes = () => fols.filter(f => f.itens.length && folMud(f).pend);

/* ---------- desenho de uma mica (A4 ao alto, 300 dpi; só os primeiros 20 cm) ---------- */
function folDesenhar(ctx, f, itens, pag, npag, s) {
  const X = mm => mm * s, W = 210;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, X(210), X(297));
  // cabeçalho
  ctx.fillStyle = '#0b4f9c'; const hx = 6, hy = 5, hw = W - 12, hh = 14, r = X(2);
  ctx.beginPath(); ctx.moveTo(X(hx) + r, X(hy)); ctx.arcTo(X(hx + hw), X(hy), X(hx + hw), X(hy + hh), r); ctx.arcTo(X(hx + hw), X(hy + hh), X(hx), X(hy + hh), r);
  ctx.arcTo(X(hx), X(hy + hh), X(hx), X(hy), r); ctx.arcTo(X(hx), X(hy), X(hx + hw), X(hy), r); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle';
  const dir = (npag > 1 ? '(' + pag + '/' + npag + ')  ' : '') + 'Preços com IVA';
  ctx.font = X(3.6) + 'px Arial, Helvetica, sans-serif'; const dw = ctx.measureText(dir).width;
  ctx.textAlign = 'right'; ctx.fillText(dir, X(hx + hw - 4), X(hy + hh / 2));
  let fs = 8; ctx.textAlign = 'left';
  do { ctx.font = 'bold ' + X(fs) + 'px Arial, Helvetica, sans-serif'; fs -= 0.25; } while (fs > 4 && ctx.measureText(f.nome.toUpperCase()).width > X(hw - 8) - dw - X(4));
  ctx.fillText(f.nome.toUpperCase(), X(hx + 4), X(hy + hh / 2 + 0.3));
  // linhas
  const y0 = 22, rh = 12;
  itens.forEach((it, i) => {
    const a = folArt(it), y = y0 + i * rh, ym = y + rh / 2;
    const p = a ? numPT(a.preco) : null, kg = folKg(a);
    // preço
    ctx.textAlign = 'right'; ctx.fillStyle = '#000';
    const un = kg ? '€/kg' : '€';
    ctx.font = 'bold ' + X(3.8) + 'px Arial, Helvetica, sans-serif'; const uw = ctx.measureText(un).width;
    ctx.fillText(un, X(W - 6), X(ym + 1.2));
    ctx.font = '900 ' + X(8.5) + 'px Arial, Helvetica, sans-serif';
    const pt = p == null ? '—' : p.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    ctx.fillText(pt, X(W - 6.6) - uw, X(ym + 0.4)); const pw = ctx.measureText(pt).width + uw + X(1);
    // nome (encolhe até caber; se não couber, parte em 2 linhas)
    ctx.textAlign = 'left'; const max = X(W - 6 - 6 - 4) - pw, nome = folNome(it);
    let f2 = 5.2; ctx.font = 'bold ' + X(f2) + 'px Arial, Helvetica, sans-serif';
    while (f2 > 4 && ctx.measureText(nome).width > max) { f2 -= 0.2; ctx.font = 'bold ' + X(f2) + 'px Arial, Helvetica, sans-serif'; }
    if (ctx.measureText(nome).width <= max) ctx.fillText(nome, X(6), X(ym + 0.3));
    else {
      const pal = nome.split(' '); let l1 = '';
      while (pal.length && ctx.measureText((l1 + ' ' + pal[0]).trim()).width <= max) l1 = (l1 + ' ' + pal.shift()).trim();
      let l2 = pal.join(' '); while (l2 && ctx.measureText(l2).width > max) l2 = l2.slice(0, -2) + '…';
      ctx.fillText(l1, X(6), X(ym - 2.4)); ctx.fillText(l2, X(6), X(ym + 2.9));
    }
    ctx.strokeStyle = '#bbb'; ctx.lineWidth = X(0.3); ctx.beginPath(); ctx.moveTo(X(6), X(y + rh)); ctx.lineTo(X(W - 6), X(y + rh)); ctx.stroke();
  });
  ctx.textAlign = 'right'; ctx.fillStyle = '#666'; ctx.font = X(2.8) + 'px Arial, Helvetica, sans-serif';
  ctx.fillText('Bom Dia · ' + f.nome + ' · preços de ' + folHoje(), X(W - 6), X(195));
  // linha de corte aos 20 cm
  ctx.strokeStyle = '#888'; ctx.lineWidth = X(0.35); ctx.setLineDash([X(2), X(1.5)]);
  ctx.beginPath(); ctx.moveTo(0, X(FOL.ALT)); ctx.lineTo(X(W), X(FOL.ALT)); ctx.stroke(); ctx.setLineDash([]);
  ctx.textAlign = 'left'; ctx.fillStyle = '#888'; ctx.font = X(3) + 'px Arial, Helvetica, sans-serif';
  ctx.fillText('✂ cortar por aqui (fica com 20 cm para a mica)', X(6), X(FOL.ALT + 4));
}
async function folGerarPdf(lista) {
  const s = ETQ_PXMM, cv = document.createElement('canvas'); cv.width = Math.round(210 * s); cv.height = Math.round(297 * s);
  const ctx = cv.getContext('2d'), pags = [];
  for (const f of lista) {
    const its = f.itens, n = Math.max(1, Math.ceil(its.length / FOL.N));
    for (let k = 0; k < n; k++) {
      folDesenhar(ctx, f, its.slice(k * FOL.N, (k + 1) * FOL.N), k + 1, n, s);
      const blob = await new Promise(res => cv.toBlob(res, 'image/jpeg', 0.9));
      pags.push({ data: new Uint8Array(await blob.arrayBuffer()), w: cv.width, h: cv.height });
    }
  }
  return { blob: etqPdf(pags), folhas: pags.length };
}
function folMarcarImpressa(f) {
  const p = {}; f.itens.forEach(it => { const v = folPreco(it); if (v != null) p[it.cod] = v; });
  f.imp = { p, sig: folSig(f), data: folHoje() };
}
async function folImprimir(lista) {
  lista = lista.filter(f => f.itens.length);
  if (!lista.length) { toast('Não há artigos para imprimir.', 3000); return; }
  let alvo = $('#fol-saida');
  alvo.innerHTML = '<div class="muted">A criar o PDF…</div>';
  try {
    const r = await folGerarPdf(lista); lista.forEach(folMarcarImpressa); await folSalvar(); folRender(); alvo = $('#fol-saida');
    const d = new Date(), p = n => String(n).padStart(2, '0');
    const nome = 'folhas_precos_' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes()) + '.pdf', url = URL.createObjectURL(r.blob);
    alvo.innerHTML = '<div class="card" style="margin:10px 0 0"><b>✔ ' + lista.length + ' folha(s) · ' + r.folhas + ' página(s) A4</b>' +
      '<div class="row" style="margin-top:8px"><a class="pri" style="display:block;text-align:center;padding:12px;border-radius:8px;text-decoration:none;color:#111;background:var(--ye);font-weight:bold" href="' + url + '" download="' + nome + '">⬇️ Transferir PDF</a><button class="sec" data-share>📤 Partilhar</button></div>' +
      '<div class="muted" style="margin-top:6px">Imprime a 100 % (tamanho real). Corta cada página pela linha tracejada (20 cm) e mete na mica.</div></div>';
    alvo.querySelector('[data-share]').onclick = async () => { const fl = new File([r.blob], nome, { type: 'application/pdf' }); try { if (navigator.canShare && navigator.canShare({ files: [fl] })) await navigator.share({ files: [fl], title: nome }); else toast('Este navegador não partilha ficheiros: usa Transferir.', 4000); } catch (e) { if (e.name !== 'AbortError') toast('Não consegui partilhar: ' + e.message, 4000); } };
    window.__folUltimo = r.blob;
  } catch (e) { alvo.innerHTML = '<div class="bad">Não consegui criar o PDF: ' + esc(e.message) + '</div>'; }
}

/* ---------- ecrã ---------- */
function folMontar() {
  if (folMontado) return; folMontado = true;
  $('#fol').addEventListener('click', folClique);
  $('#fol').addEventListener('change', folMudou);
  $('#fol').addEventListener('keydown', e => { if (e.target.id === 'fol-in' && e.key === 'Enter') { e.preventDefault(); folPesquisa(e.target.value); } });
}
async function folAbrir() {
  folMontar(); await folCarregar(); await etqCarregarImgs(); folRender();
}
function folEstado(f) {
  const m = folMud(f);
  if (!f.itens.length) return '<span class="muted">Ainda sem artigos.</span>';
  const falta = m.falta ? '<div class="warn">⚠ ' + m.falta + ' artigo(s) já não estão na lista de artigos.</div>' : '';
  if (m.nunca) return '<div class="warn">Ainda não foi impressa.</div>' + falta;
  if (!m.pend) return '<div style="color:#1a7f37;font-weight:bold">✔ Em dia (impressa a ' + esc(f.imp.data) + ')</div>' + falta;
  return '<div class="warn">⚠ Reimprimir' + (m.precos.length ? ': ' + m.precos.length + ' preço(s) mudaram' : ': a lista mudou') + '</div>' +
    m.precos.slice(0, 8).map(x => '<div class="muted">' + esc(x.n) + ': ' + esc(eur(x.o)) + ' → <b>' + esc(eur(x.p)) + '</b></div>').join('') +
    (m.precos.length > 8 ? '<div class="muted">… e mais ' + (m.precos.length - 8) + '</div>' : '') + falta;
}
function folRender() {
  if (!folMontado) return;
  const f = folAtual ? fols.find(x => x.id === folAtual) : null;
  if (!f) {
    folAtual = null;
    const pend = folPendentes();
    $('#fol').innerHTML =
      '<div class="card" style="margin-top:0"><div class="row" style="align-items:center"><div style="flex:3"><div class="big">📋 Folhas de preços</div><div class="muted">Para as arcas: A4 ao alto cortada a 20 cm · até ' + FOL.N + ' artigos por mica</div></div><button class="sec" data-a="voltar" style="flex:1">← Etiquetas</button></div></div>' +
      (pend.length ? '<div class="card"><b>⚠ ' + pend.length + ' folha(s) para reimprimir</b><div class="muted">' + pend.map(x => esc(x.nome)).join(' · ') + '</div><button class="pri" data-a="imp-pend" style="width:100%;margin-top:8px;font-size:18px;padding:14px">🖨 Imprimir só estas</button></div>' : '') +
      '<div id="fol-saida"></div>' +
      fols.map(x => '<div class="card"><div class="row" style="align-items:center"><div style="flex:3"><b>' + esc(x.nome) + '</b> <span class="muted">· ' + x.itens.length + ' artigos · ' + Math.max(1, Math.ceil(x.itens.length / FOL.N)) + ' mica(s)</span><div>' + folEstado(x) + '</div></div><button class="pri" data-a="abrir" data-id="' + x.id + '" style="flex:1">Abrir</button></div></div>').join('') +
      (!fols.length ? '<div class="vazio"><div class="e">📋</div><b>Ainda não há folhas.</b><br>Cria uma folha para cada arca (ex.: «Arca 1 · Carne») e pica os artigos pela ordem em que estão.</div>' : '') +
      '<button class="pri" data-a="nova" style="width:100%;margin-top:10px">＋ Nova folha</button>';
    return;
  }
  const preco = it => { const p = folPreco(it), a = folArt(it); return p == null ? '<span class="bad">não está na lista</span>' : esc(eur(p)) + (folKg(a) ? '/kg' : ''); };
  const m = folMud(f), mud = new Set(m.precos.map(x => x.n));
  $('#fol').innerHTML =
    '<div class="card" style="margin-top:0"><div class="row" style="align-items:center"><div style="flex:3"><label style="margin-top:0">Nome da folha (sai no cabeçalho)</label><input type="text" id="fol-nome" value="' + esc(f.nome) + '"></div><button class="sec" data-a="lista" style="flex:1">← Folhas</button></div>' +
    '<div style="margin-top:6px">' + folEstado(f) + '</div>' +
    '<label>Acrescentar artigo (pela ordem da arca)</label><div class="row"><input type="search" id="fol-in" placeholder="Código ou nome (Enter)" autocomplete="off" style="flex:3"><button class="pri" data-a="cam" style="flex:1" title="Ler código com a câmara">📷</button></div><div id="fol-res"></div></div>' +
    '<div id="fol-itens">' + f.itens.map((it, i) =>
      (i % FOL.N === 0 ? '<div class="muted" style="margin:10px 2px 2px"><b>Mica ' + (i / FOL.N + 1) + '</b></div>' : '') +
      '<div class="item" data-i="' + i + '"><div class="t" style="flex:3"><input type="text" class="fol-n" data-i="' + i + '" value="' + esc(folNome(it)) + '" title="Nome na folha (podes encurtar)"><span class="muted">' + esc(it.cod) + ' · ' + preco(it) + (mud.has(folNome(it)) ? ' <b style="color:#c00">mudou</b>' : '') + '</span></div>' +
      '<div class="row" style="flex:0 0 auto;gap:4px"><button class="sec" data-a="sobe" data-i="' + i + '" title="Subir">▲</button><button class="sec" data-a="desce" data-i="' + i + '" title="Descer">▼</button><button class="red" data-a="tira" data-i="' + i + '" title="Tirar">✕</button></div></div>').join('') + '</div>' +
    (!f.itens.length ? '<div class="vazio"><div class="e">🧊</div><b>Folha vazia.</b><br>Pica ou pesquisa os artigos desta arca, pela ordem em que estão (da esquerda para a direita).</div>' : '') +
    '<div class="card"><div class="row"><button class="pri" data-a="imp" style="font-size:18px;padding:14px">🖨 Imprimir esta folha</button><button class="red" data-a="apagar">Apagar folha</button></div><div id="fol-saida"></div></div>';
}
function folPesquisa(txt) {
  const t = limpar(txt); if (!t) return;
  const a = lookup(t) || lookup(converter(t));
  if (a) { folJuntar(a); return; }
  const res = pesquisarNome(t, 'contem', 30); folPesquisa._r = res;
  $('#fol-res').innerHTML = res.length ? res.map((r, i) => '<div class="item click" data-a="res" data-i="' + i + '"><div class="t"><b>' + esc(r.desc) + '</b><span class="muted">' + esc([r.cod, r.bar].filter(Boolean).join(' · ')) + '</span></div><div class="q" style="font-size:16px">' + esc(fmtPreco(r.preco)) + '</div></div>').join('') : '<div class="bad">Não encontrado: ' + esc(t) + '</div>';
}
async function folJuntar(a) {
  const f = fols.find(x => x.id === folAtual); if (!f) return;
  const cod = a.cod || a.bar;
  const outra = fols.find(x => x.itens.some(it => it.cod === cod));
  if (outra === f) { toast('Já está nesta folha.', 2500); }
  else {
    if (outra && !await dlg('«' + a.desc + '» já está na folha «' + outra.nome + '».\n\nPassar para esta folha?')) return;
    if (outra) outra.itens = outra.itens.filter(it => it.cod !== cod);
    f.itens.push({ cod }); await folSalvar(); toast('✔ ' + a.desc, 1800);
  }
  folRender(); const i = $('#fol-in'); if (i) i.focus();
}
async function folClique(ev) {
  const b = ev.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, f = fols.find(x => x.id === folAtual), i = +b.dataset.i;
  if (a === 'voltar') { irPara('etq'); return; }
  if (a === 'lista') { folAtual = null; folRender(); window.scrollTo(0, 0); return; }
  if (a === 'abrir') { folAtual = b.dataset.id; folRender(); window.scrollTo(0, 0); return; }
  if (a === 'nova') {
    const nome = await dlg('Nome da folha (ex.: Arca 1 · Carne):', 'Arca ' + (fols.length + 1)); if (!nome || !nome.trim()) return;
    const nf = { id: folNid(), nome: nome.trim(), itens: [], imp: null }; fols.push(nf); await folSalvar(); folAtual = nf.id; folRender(); return;
  }
  if (a === 'imp-pend') { await folImprimir(folPendentes()); return; }
  if (!f) return;
  if (a === 'cam') { const raw = await lerCodigo(); if (raw) { $('#fol-in').value = limpar(raw); folPesquisa(raw); } return; }
  if (a === 'res' && folPesquisa._r) { $('#fol-res').innerHTML = ''; $('#fol-in').value = ''; await folJuntar(folPesquisa._r[i]); return; }
  if (a === 'sobe' && i > 0) { [f.itens[i - 1], f.itens[i]] = [f.itens[i], f.itens[i - 1]]; }
  else if (a === 'desce' && i < f.itens.length - 1) { [f.itens[i + 1], f.itens[i]] = [f.itens[i], f.itens[i + 1]]; }
  else if (a === 'tira') { f.itens.splice(i, 1); }
  else if (a === 'imp') { await folImprimir([f]); return; }
  else if (a === 'apagar') { if (!await dlg('Apagar a folha «' + f.nome + '»?')) return; fols = fols.filter(x => x !== f); folAtual = null; }
  else return;
  await folSalvar(); folRender();
}
async function folMudou(ev) {
  const t = ev.target, f = fols.find(x => x.id === folAtual); if (!f) return;
  if (t.id === 'fol-nome') { const v = t.value.trim(); if (v) { f.nome = v; await folSalvar(); folRender(); } return; }
  if (t.classList.contains('fol-n')) {
    const it = f.itens[+t.dataset.i]; if (!it) return; const a = folArt(it), v = t.value.trim();
    it.n = v && (!a || v !== a.desc) ? v : ''; await folSalvar(); folRender();
  }
}
