'use strict';
/* ====================================================================
   Folhas de preços (arcas de congelados, quadros…)
   Cada folha = lista de artigos por ordem. Imprime em A4 ao alto, só os
   primeiros 20 cm (corta-se pela linha e mete-se numa mica cortada a 20 cm).
   Guarda os preços da última impressão: avisa quais folhas reimprimir.
   ==================================================================== */
const FOL = { ALT: 200 };   // altura útil da mica (mm)
const folFmt = f => f.fmt === 'etq' ? 'etq' : 'lista';   // lista (13 por mica) ou etiquetas de prateleira (3 × 5)
const folN = f => folFmt(f) === 'etq' ? ET.C * 5 : 13;   // máximo por mica
// artigos por mica: reparte por igual (29 artigos = 10 + 10 + 9, e não 13 + 13 + 3)
const folPorMica = f => { const N = folN(f), n = Math.max(1, Math.ceil(f.itens.length / N)); return Math.max(1, Math.ceil(f.itens.length / n)); };
const folImg = {};
function folCarregarImgs() { return new Promise(res => { if (folImg.logo) return res(); const i = new Image(); i.onload = i.onerror = () => res(); i.src = 'logo.png'; folImg.logo = i; }); }
let fols = [], folCarregado = false, folMontado = false, folAtual = null;

const folSalvar = () => kvSet('folhas', fols);
const folNid = () => 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const folHoje = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear(); };
async function folCarregar() {
  if (folCarregado) return; folCarregado = true;
  try { fols = (await kvGet('folhas')) || []; } catch (e) { fols = []; }
}

/* ---------- preço atual de uma linha ---------- */
// a folha guarda o código do artigo: procura primeiro pelo código (há códigos de barras no ERP iguais ao código de outro artigo)
function folArt(it) { const i = idxCod.get(it.cod); return i != null ? artigos[i] : lookup(it.cod); }
function folPreco(it) { const a = folArt(it); return a ? numPT(a.preco) : null; }
function folNome(it) { const a = folArt(it); return it.n || (a ? (etqOver[a.cod || a.bar] || {}).desc || a.desc : it.cod); }
function folEtq(it) {
  const a = folArt(it); if (!a) return null; const e = etqNova(a, ''); if (it.n) e.desc = it.n;
  // vendido ao kg: no amarelo sai só «€»; o preço por kg vai em letra pequena (como nos outros artigos)
  if (e.bal) { e.bal = false; e.cv = 1; e.cu = 'kg'; e.conf = true; e.amb = false; e.alKg = true; }
  return e;
}

/* ---------- o que mudou desde a última impressão ---------- */
function folMud(f) {
  if (!f.imp) return { nunca: true, precos: [], lista: false, falta: f.itens.filter(it => !folArt(it)).length, pend: f.itens.length > 0 };
  const precos = [];
  f.itens.forEach(it => { const p = folPreco(it), o = f.imp.p[it.cod]; if (p != null && o != null && Math.abs(p - o) > 0.001) precos.push({ n: folNome(it), o, p }); });
  const lista = f.imp.sig !== folSig(f);
  return { nunca: false, precos, lista, falta: f.itens.filter(it => !folArt(it)).length, pend: precos.length > 0 || lista };
}
const folSig = f => f.itens.map(it => it.cod + '=' + (it.n || '')).join('|') + '#' + f.nome + '#' + folFmt(f) + (folPorMica(f) !== folN(f) ? '#' + folPorMica(f) : '');
const folPendentes = () => fols.filter(f => f.itens.length && folMud(f).pend);

/* ---------- lista: cabeçalho preto com o logo, nomes em maiúsculas, preço no bloco amarelo (estilo das etiquetas) ---------- */
function folRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); ctx.fill(); }
function folDesenharLista(ctx, f, itens, pag, npag, s) {
  const X = mm => mm * s, W = 210, L = 6, R = W - 6, fam = 'Arial, Helvetica, sans-serif', fb = mm => 'bold ' + X(mm) + 'px ' + fam;
  ctx.textBaseline = 'alphabetic';
  // cabeçalho
  ctx.fillStyle = '#000'; folRect(ctx, X(L), X(5), X(R - L), X(16), X(2.2));
  const lg = folImg.logo; let lw = 0;
  if (lg && lg.complete && lg.naturalWidth) { const h = 11; lw = h * lg.naturalWidth / lg.naturalHeight; ctx.drawImage(lg, X(L + 3), X(7.5), X(lw), X(h)); }
  const nome = f.nome.toUpperCase(), maxN = X(R - L - 6 - lw - 6); let fs = 6.6;
  ctx.textAlign = 'right'; ctx.font = fb(fs); while (fs > 3.5 && ctx.measureText(nome).width > maxN) { fs -= 0.2; ctx.font = fb(fs); }
  ctx.fillStyle = '#FEC400'; ctx.fillText(nome, X(R - 3.5), X(13.4));
  ctx.fillStyle = '#fff'; ctx.font = fb(2.8); ctx.fillText('PREÇOS COM IVA' + (npag > 1 ? '  ·  ' + pag + '/' + npag : ''), X(R - 3.5), X(18.4));
  // linhas
  const y0 = 23.5, rh = 12.8, bw = 36, bh = 10;
  itens.forEach((it, i) => {
    const e = folEtq(it), y = y0 + i * rh, ym = y + rh / 2;
    if (i) { ctx.fillStyle = '#d6d6d6'; ctx.fillRect(X(L), X(y) - X(0.12), X(R - L), X(0.25)); }
    if (!e) return;
    // preço no bloco amarelo, «€» pequeno
    ctx.fillStyle = '#FEC400'; folRect(ctx, X(R - bw), X(ym - bh / 2), X(bw), X(bh), X(2));
    const pt = etqF2(etqPreco(e)); ctx.fillStyle = '#000'; ctx.textAlign = 'right';
    ctx.font = fb(4.2); const ew = ctx.measureText('€').width; ctx.fillText('€', X(R - 2.4), X(ym + 2.9));
    let ps = 8.2; ctx.font = fb(ps); while (ps > 5 && ctx.measureText(pt).width + ew + X(4.4) > X(bw)) { ps -= 0.2; ctx.font = fb(ps); }
    ctx.fillText(pt, X(R - 2.4) - ew - X(0.6), X(ym + 2.9));
    // nome (maiúsculas, até 2 linhas) e, por baixo, preço por kg/litro em letra pequena
    const pp = etqPPU(e), pq = [pp ? etqF2(pp) + ' € / ' + (e.cu === 'kg' ? 'kg' : 'litro') : '', e.volta ? '+ 0,10 € Volta' : ''].filter(Boolean).join('   ·   ');
    const max = X(R - bw - 4 - L - 1), dsc = String(e.desc || '').toUpperCase(); ctx.textAlign = 'left'; ctx.fillStyle = '#000';
    let ns = 4.4; ctx.font = fb(ns); while (ns > 3.6 && ctx.measureText(dsc).width > max) { ns -= 0.1; ctx.font = fb(ns); }
    let ls = [dsc];
    if (ctx.measureText(dsc).width > max) { const w = dsc.split(' '); let l1 = ''; while (w.length && ctx.measureText((l1 + ' ' + w[0]).trim()).width <= max) l1 = (l1 + ' ' + w.shift()).trim(); let l2 = w.join(' '); while (l2 && ctx.measureText(l2).width > max) l2 = l2.slice(0, -2) + '…'; ls = [l1, l2]; }
    const lh = ns * 1.12, tot = ls.length * lh + (pq ? 3.6 : 0); let yy = ym - tot / 2 + ns * 0.8;
    ls.forEach(t => { ctx.fillText(t, X(L + 1), X(yy)); yy += lh; });
    if (pq) { ctx.font = fb(2.7); ctx.fillText(pq, X(L + 1), X(yy + 0.6)); }
  });
}

/* ---------- desenho de uma mica (A4 ao alto, 300 dpi, só os primeiros 20 cm) ---------- */
function folDesenhar(ctx, f, itens, pag, npag, s) {
  const X = mm => mm * s, W = 210;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, X(210), X(297));
  if (folFmt(f) === 'lista') folDesenharLista(ctx, f, itens, pag, npag, s);
  else itens.forEach((it, k) => { const e = folEtq(it); if (e) etqDesenhar(ctx, X(ET.MX + (k % ET.C) * ET.W), X(ET.MY + Math.floor(k / ET.C) * ET.H), e, s, true); });
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'right'; ctx.fillStyle = '#888'; ctx.font = X(2.8) + 'px Arial, Helvetica, sans-serif';
  ctx.fillText(f.nome + (npag > 1 ? ' · mica ' + pag + '/' + npag : '') + ' · preços de ' + folHoje(), X(W - 6), X(196));
  // linha de corte aos 20 cm
  ctx.strokeStyle = '#888'; ctx.lineWidth = X(0.35); ctx.setLineDash([X(2), X(1.5)]);
  ctx.beginPath(); ctx.moveTo(0, X(FOL.ALT)); ctx.lineTo(X(W), X(FOL.ALT)); ctx.stroke(); ctx.setLineDash([]);
  ctx.textAlign = 'left'; ctx.font = X(3) + 'px Arial, Helvetica, sans-serif';
  ctx.fillText('✂ cortar por aqui (fica com 20 cm para a mica)', X(6), X(FOL.ALT + 4));
}
async function folGerarPdf(lista) {
  await etqCarregarImgs(); await folCarregarImgs();
  const s = ETQ_PXMM, cv = document.createElement('canvas'); cv.width = Math.round(210 * s); cv.height = Math.round(297 * s);
  const ctx = cv.getContext('2d'), pags = [];
  for (const f of lista) {
    const its = f.itens, N = folPorMica(f), n = Math.max(1, Math.ceil(its.length / N));
    for (let k = 0; k < n; k++) {
      folDesenhar(ctx, f, its.slice(k * N, (k + 1) * N), k + 1, n, s);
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
  folMontar(); await folCarregar(); await etqCarregarImgs();
  if (!etqCarregado) { etqCarregado = true; try { etqs = (await kvGet('etqLista')) || []; etqOver = (await kvGet('etqOver')) || {}; } catch (e) { } }
  folRender();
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
      '<div class="card" style="margin-top:0"><div class="row" style="align-items:center"><div style="flex:3"><div class="big">📋 Folhas de preços</div><div class="muted">Para as micas das arcas: A4 ao alto cortada a 20 cm</div></div><button class="sec" data-a="voltar" style="flex:1">← Etiquetas</button></div></div>' +
      (pend.length ? '<div class="card"><b>⚠ ' + pend.length + ' folha(s) para reimprimir</b><div class="muted">' + pend.map(x => esc(x.nome)).join(' · ') + '</div><button class="pri" data-a="imp-pend" style="width:100%;margin-top:8px;font-size:18px;padding:14px">🖨 Imprimir só estas</button></div>' : '') +
      '<div id="fol-saida"></div>' +
      fols.map(x => '<div class="card"><div class="row" style="align-items:center"><div style="flex:3"><b>' + esc(x.nome) + '</b> <span class="muted">· ' + x.itens.length + ' artigos · ' + Math.max(1, Math.ceil(x.itens.length / folN(x))) + ' mica(s)</span><div>' + folEstado(x) + '</div></div><button class="pri" data-a="abrir" data-id="' + x.id + '" style="flex:1">Abrir</button></div></div>').join('') +
      (!fols.length ? '<div class="vazio"><div class="e">📋</div><b>Ainda não há folhas.</b><br>Cria uma folha para cada arca (ex.: «Arca 1 · Carne») e pica os artigos pela ordem em que estão.</div>' : '') +
      '<button class="pri" data-a="nova" style="width:100%;margin-top:10px">＋ Nova folha</button>';
    return;
  }
  const preco = it => { const e = folEtq(it); if (!e) return '<span class="bad">não está na lista</span>'; const u = e.cu === 'kg' ? 'kg' : 'litro', pp = etqPPU(e); return esc(eur(etqPreco(e))) + (pp ? ' · ' + esc(etqF2(pp)) + ' €/' + u : ''); };
  const cont = it => { const e = folEtq(it); if (!e) return ''; if (e.alKg) return '<div class="muted">Vendido ao kg: sai «€» no preço e o preço por kg em letra pequena.</div>'; return '<div class="row" style="gap:6px;margin-top:4px;align-items:center"><span class="muted" style="flex:0 0 auto">Conteúdo</span><input type="text" class="fol-cv" data-i="' + it_i(it) + '" inputmode="decimal" value="' + (e.cv > 0 ? String(e.cv).replace('.', ',') : '') + '" placeholder="ex.: 0,7" style="flex:1;min-width:60px"><select class="fol-cu" data-i="' + it_i(it) + '" style="flex:1"><option value="kg"' + (e.cu === 'kg' ? ' selected' : '') + '>kg</option><option value="L"' + (e.cu !== 'kg' ? ' selected' : '') + '>litros</option></select></div>' + (!(e.cv > 0) ? '<div class="warn" style="margin:4px 0 0">Sem preço por kg/litro: escreve o conteúdo (ex.: 700 gr = 0,7 kg).</div>' : !e.conf ? '<div class="muted">Conteúdo tirado da descrição: confirma.</div>' : ''); };
  const it_i = it => f.itens.indexOf(it);
  const m = folMud(f), mud = new Set(m.precos.map(x => x.n));
  $('#fol').innerHTML =
    '<div class="card" style="margin-top:0"><div class="row" style="align-items:center"><div style="flex:3"><label style="margin-top:0">Nome da folha (sai no cabeçalho)</label><input type="text" id="fol-nome" value="' + esc(f.nome) + '"></div><button class="sec" data-a="lista" style="flex:1">← Folhas</button></div>' +
    '<label>Formato</label><select id="fol-fmt"><option value="lista"' + (folFmt(f) === 'lista' ? ' selected' : '') + '>Lista (13 artigos por mica)</option><option value="etq"' + (folFmt(f) === 'etq' ? ' selected' : '') + '>Etiquetas de prateleira (15 por mica)</option></select>' +
    '<div style="margin-top:6px">' + folEstado(f) + '</div>' +
    '<label>Acrescentar artigo (pela ordem da arca)</label><div class="row"><input type="search" id="fol-in" placeholder="Código ou nome (Enter)" autocomplete="off" style="flex:3"><button class="pri" data-a="cam" style="flex:1" title="Ler código com a câmara">📷</button></div><div id="fol-res"></div></div>' +
    '<div id="fol-itens">' + f.itens.map((it, i) =>
      (i % folPorMica(f) === 0 ? '<div class="muted" style="margin:10px 2px 2px"><b>Mica ' + (i / folPorMica(f) + 1) + '</b></div>' : '') +
      '<div class="item" data-i="' + i + '"><div class="t" style="flex:3"><input type="text" class="fol-n" data-i="' + i + '" value="' + esc(folNome(it)) + '" title="Nome na folha (podes encurtar)"><span class="muted">' + esc(it.cod) + ' · ' + preco(it) + (mud.has(folNome(it)) ? ' <b style="color:#c00">mudou</b>' : '') + '</span>' + cont(it) + '</div>' +
      '<div class="row" style="flex:0 0 auto;gap:4px"><button class="sec" data-a="sobe" data-i="' + i + '" title="Subir">▲</button><button class="sec" data-a="desce" data-i="' + i + '" title="Descer">▼</button><button class="red" data-a="tira" data-i="' + i + '" title="Tirar">✕</button></div></div>').join('') + '</div>' +
    (!f.itens.length ? '<div class="vazio"><div class="e">🧊</div><b>Folha vazia.</b><br>Pica ou pesquisa os artigos desta arca, pela ordem em que estão (da esquerda para a direita).</div>' : '') +
    '<div class="card"><div class="row"><button class="pri" data-a="imp" style="font-size:18px;padding:14px">🖨 Imprimir esta folha</button><button class="red" data-a="apagar">Apagar folha</button></div><div id="fol-saida"></div></div>';
}
function folPesquisa(txt) {
  const t = limpar(txt); if (!t) return;
  const ib = idxBar.get(t), ic = idxCod.get(t);
  // o mesmo número é código de barras de um artigo e código de outro: deixa escolher
  const res = ib != null && ic != null && ib !== ic ? [artigos[ic], artigos[ib]] : null;
  if (!res) {
    const a = lookup(t) || lookup(converter(t));
    if (a) { folJuntar(a); return; }
  }
  const r2 = res || pesquisarNome(t, 'contem', 30); folPesquisa._r = r2;
  $('#fol-res').innerHTML = (res ? '<div class="muted">Este número serve para dois artigos. Escolhe:</div>' : '') + (r2.length ? r2.map((r, i) => '<div class="item click" data-a="res" data-i="' + i + '"><div class="t"><b>' + esc(r.desc) + '</b><span class="muted">' + esc([r.cod, r.bar].filter(Boolean).join(' · ')) + '</span></div><div class="q" style="font-size:16px">' + esc(fmtPreco(r.preco)) + '</div></div>').join('') : '<div class="bad">Não encontrado: ' + esc(t) + '</div>');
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
  if (t.id === 'fol-fmt') { f.fmt = t.value; await folSalvar(); folRender(); return; }
  if (t.id === 'fol-nome') { const v = t.value.trim(); if (v) { f.nome = v; await folSalvar(); folRender(); } return; }
  if (t.classList.contains('fol-cv') || t.classList.contains('fol-cu')) {
    const it = f.itens[+t.dataset.i], a = it && folArt(it); if (!a) return;
    const row = t.closest('.row'), cv = numPT(row.querySelector('.fol-cv').value), cu = row.querySelector('.fol-cu').value, k = a.cod || a.bar;
    const ov = etqOver[k] = etqOver[k] || {}; if (cv > 0) { ov.cv = cv; ov.cu = cu; } else { delete ov.cv; delete ov.cu; }
    await etqSalvarOv(); folRender(); return;
  }
  if (t.classList.contains('fol-n')) {
    const it = f.itens[+t.dataset.i]; if (!it) return; const a = folArt(it), v = t.value.trim();
    it.n = v && (!a || v !== a.desc) ? v : ''; await folSalvar(); folRender();
  }
}
