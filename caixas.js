/* ---------- caixas ligadas à unidade ---------- */
// Há caixas com um EAN próprio, sem relação com o da unidade (não dá para calcular). Liga-se uma vez: caixa → unidade × quantidade.
// Só conta para códigos que NÃO estão na lista do ERP: se o ERP passar a ter o código da caixa, manda o ERP.
// CX_BASE: ligações que vão com a app para todos os telemóveis [caixa, unidade, unidades por caixa]. As de cada telemóvel ficam no kv «caixas».
const CX_BASE = [
  ['8714789733463', '8714789733487', 12],   // Escova Colgate Premier White média
  ['8700216907460', '8700216907477', 10],   // Evax Salvaslip Fresh Normal 20 un.
  ['8001090959942', '8001090959959', 16],   // Evax pensos super sem abas 13 un.
];
let caixas = {};   // chave da caixa → { u: código da unidade, q: unidades, t }
// chave: o código sem zeros à esquerda; no ITF-14/GS1-128 fica o GTIN inteiro (com o 1.º dígito), para nunca se confundir com o da unidade
function cxChave(lido) {
  const s = limpar(lido).replace(/\s+/g, ''), m = s.match(/^\(0[12]\)(\d{14})/) || s.match(/^0[12](\d{14})/);
  return strip0(m ? m[1] : s);
}
function cxDe(lido) {
  const k = cxChave(lido); if (!k) return null;
  if (Object.prototype.hasOwnProperty.call(caixas, k)) return caixas[k];
  const b = CX_BASE.find(x => strip0(x[0]) === k);
  return b ? { u: b[1], q: b[2] } : null;
}
// caixa ligada, com o artigo da unidade (a = null se a unidade ainda não estiver na lista); null se o código da caixa já estiver na lista
function cxAchar(lido) {
  if (!lido || lookup(converter(limpar(lido))) || lookup(limpar(lido))) return null;
  const c = cxDe(lido), a = c && lookup(c.u);
  return c ? { u: a ? a.bar || c.u : c.u, q: c.q, a } : null;
}
async function cxCarregar() { caixas = (await kvGet('caixas')) || {}; cxRender(); }
async function cxGravar(novas) { await kvSet('caixas', novas); caixas = novas; cxRender(); }

// passos: 1 escolher a unidade (câmara, código ou nome) → 2 unidades por caixa. Devolve true se ligou.
function cxLigar(lido) {
  return new Promise(res => {
    const w = $('#wz'), box = $('#wz-box'), chave = cxChave(lido);
    let a = null, lista = [];
    const fim = v => { w.classList.remove('on'); box.onclick = box.oninput = w.onclick = null; res(v); };
    const escolher = x => {
      if (!x) return toast('Esse código não está na lista de artigos.', 3500);
      // se a linha escolhida é uma embalagem do ERP, usa o código de barras da unidade do mesmo artigo
      if (x.qe > 0 && x.qe !== 1) x = artigos.find(y => y.cod === x.cod && y.bar && !(y.qe > 0 && y.qe !== 1)) || x;
      if (x.rg) return toast('Artigos de balança não se podem ligar a uma caixa.', 3500);
      a = x; desenhar();
    };
    const porCodigo = t => lookup(limpar(t)) || lookup(converter(limpar(t)));
    const procurar = () => {
      const t = limpar($('#cx-in').value); lista = t.length < 3 ? [] : pesquisarNome(t, 'contem', 30);
      $('#cx-res').innerHTML = lista.map((r, i) => '<div class="item click" data-i="' + i + '"><div class="t"><b>' + esc(r.desc) + '</b><span class="muted cods">' + esc([r.cod, r.bar].filter(Boolean).join(' · ')) + '</span></div></div>').join('');
    };
    const guardar = async () => {
      const q = parseFloat($('#cx-q').value.trim().replace(',', '.'));
      if (!(q > 0)) return toast('Escreve quantas unidades traz a caixa.');
      try { await cxGravar(Object.assign({}, caixas, { [chave]: { u: a.bar || a.cod, q, t: Date.now() } })); }
      catch (e) { return aviso('Não consegui guardar a ligação da caixa', e.message); }
      toast('✔ Caixa ligada: ' + a.desc + ' × ' + fmtQ(q)); fim(true);
    };
    const desenhar = () => {
      let h = '<div class="big">📦 Ligar caixa à unidade</div><div class="passos"><i class="on"></i><i' + (a ? ' class="on"' : '') + '></i></div><div class="muted" style="margin-bottom:8px">Caixa: <b>' + esc(chave) + '</b></div>';
      if (!a) h += '<label>1. Qual é o artigo que vem dentro?</label><button class="pri" data-b="cam" style="width:100%">📷 Ler código da unidade</button>' +
        '<input type="search" id="cx-in" placeholder="ou escreve nome / código" autocomplete="off" autocapitalize="off" style="margin-top:10px"><div id="cx-res" style="max-height:38vh;overflow:auto"></div>';
      else h += '<div class="card"><b>' + esc(a.desc) + '</b><div class="muted">' + esc(a.bar || a.cod) + '</div></div><label>2. Quantas unidades traz a caixa?</label><input type="text" id="cx-q" inputmode="decimal" autocomplete="off" placeholder="ex: 12">';
      h += '<div class="row" style="margin-top:12px"><button class="sec" data-b="volta">' + (a ? '← Voltar' : 'Cancelar') + '</button>' + (a ? '<button class="pri" data-b="ok">✔ Ligar</button>' : '') + '</div>';
      box.innerHTML = h;
      const i = $('#cx-q'), n = $('#cx-in');
      if (i) { i.focus(); i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); guardar(); } }; }
      if (n) { n.oninput = procurar; n.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const x = porCodigo(n.value); if (x || lista.length === 1) escolher(x || lista[0]); else toast('Escolhe o artigo na lista.'); } }; }
    };
    box.onclick = async e => {
      const it = e.target.closest('.item'); if (it) return escolher(lista[+it.dataset.i]);
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.b === 'volta') { if (!a) return fim(false); a = null; return desenhar(); }
      if (b.dataset.b === 'ok') return guardar();
      if (b.dataset.b === 'cam') { w.classList.remove('on'); const raw = await lerCodigo(); w.classList.add('on'); if (raw) escolher(porCodigo(raw)); }
    };
    w.onclick = e => { if (e.target === w) fim(false); };
    desenhar(); w.classList.add('on');
  });
}

/* lista em Mais */
const cxNome = u => { const a = lookup(u); return a ? a.desc : '(unidade fora da lista)'; };
function cxRender() {
  const el = $('#cx-lista'); if (!el) return;
  const ks = Object.keys(caixas).sort((x, y) => (caixas[y].t || 0) - (caixas[x].t || 0));
  const linha = (k, u, q, del) => '<div class="item"><div class="t"><b>' + esc(cxNome(u)) + '</b><span class="muted">' + esc(k) + ' → ' + esc(u) + '</span></div><div class="q">× ' + fmtQ(q) + '</div>' + (del ? '<button class="red" data-k="' + esc(k) + '">✕</button>' : '') + '</div>';
  const base = CX_BASE.filter(b => !caixas[strip0(b[0])]);
  $('#cx-n').textContent = ks.length + base.length;
  $('#cx-copiar').hidden = !ks.length;
  el.innerHTML = ks.map(k => linha(k, caixas[k].u, caixas[k].q, true)).join('') + base.map(b => linha(b[0], b[1], b[2], false)).join('');
}
$('#cx-det').addEventListener('toggle', cxRender);
$('#cx-lista').addEventListener('click', async e => {
  const b = e.target.closest('[data-k]'); if (!b) return;
  const k = b.dataset.k, c = caixas[k]; if (!c || !await dlg('Desligar a caixa ' + k + ' de «' + cxNome(c.u) + '»?')) return;
  const n = Object.assign({}, caixas); delete n[k]; await cxGravar(n);
});
$('#cx-copiar').addEventListener('click', async () => {
  const t = 'caixa;unidade;quantidade;artigo\n' + Object.keys(caixas).map(k => [k, caixas[k].u, caixas[k].q, cxNome(caixas[k].u)].join(';')).join('\n');
  try { await navigator.clipboard.writeText(t); toast('✔ Lista copiada.'); } catch (e) { dlg('Copia esta lista:', t); }
});
cxCarregar().catch(e => aviso('Não consegui ler as caixas ligadas', e.message));
