/* ================= POS de emergência ================= */
const fmtQ = n => String(Math.round(n * 1000) / 1000).replace('.', ',');
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const r3 = n => Math.round((n + Number.EPSILON) * 1000) / 1000;
const novoId = () => 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const pad = n => String(n).padStart(8, '0');
const p2 = n => String(n).padStart(2, '0');
const dataStr = t => { const d = new Date(t); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
const horaStr = t => { const d = new Date(t); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const dataPT = t => { const d = new Date(t); return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear(); };

/* ---- armazenamento extra (mesma base de dados da app: artigos e marcações Volta partilhados) ---- */
async function kvPV() {
  const d = await db();
  return new Promise((res, rej) => {
    const out = [];
    const q = d.transaction('kv').objectStore('kv').openCursor(IDBKeyRange.bound('pv_', 'pv_￿'));
    q.onsuccess = () => { const c = q.result; if (c) { out.push(c.value); c.continue(); } else res(out); };
    q.onerror = () => rej(q.error);
  });
}
async function kvKeysPV() {
  const d = await db();
  return new Promise((res, rej) => {
    const q = d.transaction('kv').objectStore('kv').getAllKeys(IDBKeyRange.bound('pv_', 'pv_￿'));
    q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
  });
}

/* ---- lista de artigos ---- */
function infoArtigos() { $('#hd-info').textContent = artigos.length ? nUn.toLocaleString('pt-PT') + ' artigos' : 'sem artigos carregados'; }
function hashTexto(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + '-' + s.length; }
async function atualizarLista() {
  if (typeof LISTA_URL === 'undefined' || !LISTA_URL || !acValido()) return false;
  try {   // lista trancada (acesso.js): atualiza mesmo com o POS bloqueado pelo código
    const L = await acObterLista(LISTA_URL, artigos.length ? await kvGet('listaId') : null);
    if (L.igual) return true;
    const novos = construirArtigos(parseCSV(L.txt));
    if (!novos.length) throw new Error('lista vazia');
    artigos = novos; indexar();
    await kvSet('artigos', artigos); await kvSet('artigosData', Date.now()); await kvSet('listaId', L.id); await kvSet('listaMudou', Date.now()); await kvSet('listaPub', L.pub);
    infoArtigos(); toast('✔ Lista atualizada: ' + nUn.toLocaleString('pt-PT') + ' artigos');
    return true;
  } catch (e) {
    if (!artigos.length) toast('Não consegui carregar a lista (' + e.message + '). Liga-te à internet e recarrega.', 6000);
    return false;
  }
}

/* ---- código do POS: pedido sempre que se abre o POS (só o Fábio sabe) ---- */
let posBloq = true;
function posPedirCodigo() {
  return new Promise(res => {
    const el = document.createElement('div'); el.id = 'pos-pin';
    el.innerHTML = '<div class="box"><img src="logo.png" alt=""><h2>🔒 POS de emergência</h2><p>Escreve o código do POS.</p>' +
      '<input type="password" id="pin-in" inputmode="numeric" autocomplete="off" maxlength="8"><p class="er" id="pin-er" hidden></p><button id="pin-ok">Entrar</button></div>';
    document.body.appendChild(el);
    const inp = el.querySelector('#pin-in'), er = el.querySelector('#pin-er'); let erros = 0, espera = 0;
    const msg = t => { er.textContent = t; er.hidden = !t; };
    const tentar = async () => {
      if (Date.now() < espera) { msg('Muitas tentativas. Espera ' + Math.ceil((espera - Date.now()) / 1000) + ' segundos.'); return; }
      let r = await acPinCerto(inp.value.trim());
      if (r === null) { msg('A procurar o código na lista…'); await atualizarLista(); r = await acPinCerto(inp.value.trim()); }
      if (r === null) { msg('Este telemóvel ainda não recebeu o código do POS. Liga-te à internet e tenta outra vez.'); return; }
      if (!r) { erros++; inp.value = ''; if (erros >= 5) { espera = Date.now() + 30000; erros = 0; } msg('Código errado.'); inp.focus(); return; }
      try { sessionStorage.setItem('posOk', '1'); } catch (e) { }
      el.remove(); posBloq = false; res();
    };
    el.querySelector('#pin-ok').onclick = tentar;
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); tentar(); } };
    setTimeout(() => inp.focus(), 50);
  });
}

/* ---- estado da venda ---- */
let voltaSet = new Set(), codTaxa = 'VALOR DEPOSITO', taxaVal = 0.10, venda = novaVenda();
const isVolta = c => voltaSet.has(c);
function novaVenda() { return { lin: [], pag: 'Dinheiro', rec: '', cartao: '', doc: 'Fatura simplificada', obs: '', extra: 0 }; }
const guardarRascunho = () => janelaBloqueada ? Promise.resolve() : kvSet('pos_rascunho', venda).catch(() => { });

function totais() {   // a taxa Volta é uma linha como as outras (ver voltaFilho), por isso o total é só a soma das linhas
  const sub = r2(venda.lin.reduce((s, l) => s + l.total, 0));
  return { sub, un: 0, taxa: 0, total: sub };
}

/* ---- linhas ---- */
function addArtigo(a, qtd, puEmb) {
  const cod = a.bar || a.cod, pu = puEmb != null ? puEmb : numPT(a.preco);
  const vf = fatorTx(a, codTaxa);
  const l = { id: novoId(), cod, desc: a.desc, qtd, pu, total: r2(qtd * pu), volta: vf > 0 || isVolta(cod), vf: vf > 0 ? vf : 1, stk: stockTexto(a), bal: null };
  venda.lin.push(l); taxasExtra(l, a); return l;
}
function addBalanca(b, a) {
  const pk = numPT(a.preco), cod = a.bar || a.cod || b.art;
  const vf = fatorTx(a, codTaxa);
  const l = { id: novoId(), cod, desc: a.desc, qtd: 1, pu: pk, total: 0, volta: vf > 0 || isVolta(cod), vf: vf > 0 ? vf : 1, stk: stockTexto(a), bal: b.tipo };
  if (b.tipo === 'peso') { l.qtd = r3(b.valor); l.total = r2(l.qtd * pk); }
  else if (pk > 0) { l.total = r2(b.valor); l.qtd = r3(b.valor / pk); }
  else { l.qtd = 1; l.pu = b.valor; l.total = r2(b.valor); }
  venda.lin.push(l); taxasExtra(l, a); return l;
}
// outras taxas associadas no ERP (ex.: 01 no saco): entram como linha própria, com a quantidade do artigo × fator
function voltaFilho(pai, depois) {   // taxa Volta numa linha logo abaixo do artigo (como a taxa do saco)
  if (!pai.volta || venda.lin.some(c => c.pai === pai.id && c.cod === codTaxa)) return;
  const t = lookup(codTaxa), f = pai.vf || 1, q = r3(pai.qtd * f);
  const c = { id: novoId(), cod: codTaxa, desc: t ? t.desc : 'Taxa Volta', qtd: q, pu: taxaVal, total: r2(q * taxaVal), volta: false, vf: 1, bal: null, pai: pai.id, f, pq: pai.qtd };
  if (!depois) { venda.lin.push(c); return; }
  let i = venda.lin.findIndex(x => x.id === pai.id); while (i + 1 < venda.lin.length && venda.lin[i + 1].pai === pai.id) i++;
  venda.lin.splice(i + 1, 0, c);
}
function taxasExtra(pai, a) {
  voltaFilho(pai, false);
  (a && a.tx || []).filter(x => x.cod !== codTaxa).forEach(x => {
    const t = lookup(x.cod), pu = (t && numPT(t.preco)) || (x.cod === '01' ? 0.10 : 0), q = r3(pai.qtd * x.f);
    venda.lin.push({ id: novoId(), cod: x.cod, desc: t ? t.desc : 'Taxa ' + x.cod, qtd: q, pu, total: r2(q * pu), volta: false, vf: 1, bal: null, pai: pai.id, f: x.f, pq: pai.qtd });
  });
}
function sincTaxas() {
  venda.lin = venda.lin.filter(c => !c.pai || venda.lin.some(p => p.id === c.pai));
  venda.lin.filter(c => c.pai).forEach(c => {
    const p = venda.lin.find(x => x.id === c.pai);
    if (p.qtd !== c.pq) { c.qtd = r3(p.qtd * c.f); c.total = r2(c.qtd * c.pu); c.pq = p.qtd; }
  });
}

/* ---- apresentação ---- */
let ultimaLinha = null;
function render() {
  const T = totais();
  $('#lin').innerHTML = venda.lin.map(l => '<tr data-id="' + l.id + '"' + (l.id === ultimaLinha ? ' class="flash"' : '') + (l.pai ? ' style="background:#f6f7fa"' : '') + '>' +
    '<td' + (l.pai ? ' style="padding-left:26px"' : '') + '><div class="desc"' + (l.pai ? ' style="font-weight:600"' : '') + '>' + (l.pai ? '↳ ' : '') + esc(l.desc) + '</div><div class="cd">' + esc(l.cod) + (l.bal === 'peso' ? ' · ⚖️ ao peso' : l.bal === 'preco' ? ' · 🏷️ ao preço' : '') + (l.stk ? '<br><small>Stock: ' + esc(l.stk) + '</small>' : '') + '</div></td>' +
    '<td class="num"><input type="text" data-f="qtd" inputmode="decimal" value="' + fmtQ(l.qtd) + '"></td>' +
    '<td class="num"><input type="text" data-f="pu" inputmode="decimal" value="' + (Math.abs(l.pu * 100 - Math.round(l.pu * 100)) > 1e-6 ? (Math.round(l.pu * 1000) / 1000).toFixed(3) : r2(l.pu).toFixed(2)).replace('.', ',') + '"></td>' +
    '<td class="num"><input type="text" data-f="total" inputmode="decimal" value="' + r2(l.total).toFixed(2).replace('.', ',') + '"></td>' +
    '<td>' + (l.pai ? '' : '<input type="checkbox" data-f="volta" title="Artigo com taxa Volta (acrescenta a linha da taxa)"' + (l.volta ? ' checked' : '') + '>') + '</td>' +
    '<td><button class="red" data-del="1">✕</button></td></tr>').join('');
  $('#vazio').hidden = venda.lin.length > 0;
  $('#t-sub').textContent = eur(T.sub);
  $('#t-total').textContent = eur(T.total);
  $('#bx-din').hidden = venda.pag !== 'Dinheiro';
  const rec = numPT(venda.rec);
  $('#troco').textContent = venda.rec === '' ? eur(0) : (rec >= T.total ? eur(r2(rec - T.total)) : 'Faltam ' + eur(r2(T.total - rec)));
  $('#troco').style.color = venda.rec !== '' && rec < T.total ? 'var(--er)' : 'var(--ok)';
  const na = venda.lin.filter(l => !l.pai).length;
  $('#barra-t').textContent = eur(T.total); $('#barra-n').textContent = na + (na === 1 ? ' artigo' : ' artigos');
}
// telemóvel: botão da câmara, e o pagamento numa folha que sobe do fundo
$('#b-cam').addEventListener('click', async () => {
  const raw = await lerCodigo(); if (!raw) return;
  processar(raw);
  const tr = document.querySelector('tr.flash'); if (tr) tr.scrollIntoView({ block: 'nearest' });
});
$('#b-pagar').addEventListener('click', () => { if (!venda.lin.length) { toast('Não há artigos na venda.'); return; } $('#pagbox').classList.add('aberto'); });
$('#pag-x').addEventListener('click', () => $('#pagbox').classList.remove('aberto'));
const telemovel = () => matchMedia('(max-width:700px)').matches;
// no telemóvel não se põe o cursor nos campos sozinho (abria o teclado a cada leitura)
function focoCod() { if (telemovel()) return; const c = $('#cod'); c.focus(); c.select(); }
function focoQtd(id) { if (telemovel()) return; const i = document.querySelector('tr[data-id="' + id + '"] input[data-f=qtd]'); if (i) { i.focus(); i.select(); } else focoCod(); }
function alterou() { sincTaxas(); render(); guardarRascunho(); }

/* ---- entrada de código ---- */
function processar(txt) {
  const t = limpar(txt); if (!t) return;
  const bal = parseBalanca(t);
  if (bal) {
    const a = bal.ab || lookup(bal.art);
    if (!a) { toast('Etiqueta de balança: artigo ' + bal.art + ' não encontrado na lista.', 4000); return; }
    const l = addBalanca(bal, a); ultimaLinha = l.id; $('#cod').value = ''; alterou(); focoQtd(l.id);
    if (!numPT(a.preco)) toast('Sem preço por kg no ficheiro: confirma o preço e a quantidade.', 4500);
    return;
  }
  const a = lookup(t) || lookup(converter(t));
  if (a) {
    const em = emb(a, t), l = em ? addArtigo(a, em.q, em.pu) : addArtigo(a, 1); ultimaLinha = l.id; $('#cod').value = ''; alterou(); focoQtd(l.id);
    if (em) toast('Embalagem: ' + fmtQ(em.q) + ' un. × ' + eur3(em.pu) + ' = ' + eur(em.total), 3500);
    if (!numPT(a.preco)) toast('Artigo sem preço no ficheiro: escreve o preço.', 4000);
    return;
  }
  abrirPesquisa(t);
}
$('#cod').addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); processar(e.target.value); }
});

/* ---- edição das linhas ---- */
$('#lin').addEventListener('change', e => {
  const tr = e.target.closest('tr'); if (!tr) return;
  const l = venda.lin.find(x => x.id === tr.dataset.id); if (!l) return;
  const f = e.target.dataset.f;
  if (f === 'volta') {
    l.volta = e.target.checked;
    if (l.volta) { l.vf = l.vf || 1; voltaFilho(l, true); } else venda.lin = venda.lin.filter(c => !(c.pai === l.id && c.cod === codTaxa));
    alterou(); return;
  }
  const v = numPT(e.target.value);
  if (f === 'qtd') { l.qtd = r3(v); l.total = r2(l.qtd * l.pu); }
  else if (f === 'pu') { l.pu = r3(v); if (l.bal === 'preco' && l.pu > 0) l.qtd = r3(l.total / l.pu); else l.total = r2(l.qtd * l.pu); }
  else if (f === 'total') { l.total = r2(v); if (l.bal && l.pu > 0) l.qtd = r3(l.total / l.pu); else if (l.qtd > 0) l.pu = r2(l.total / l.qtd); }
  alterou();
});
$('#lin').addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('input[type=text]')) { e.preventDefault(); e.target.blur(); focoCod(); }
});
$('#lin').addEventListener('click', e => {
  if (!e.target.dataset.del) return;
  const tr = e.target.closest('tr'); venda.lin = venda.lin.filter(x => x.id !== tr.dataset.id); alterou(); focoCod();
});

/* ---- pagamento e restantes campos ---- */
$('#pag').addEventListener('change', e => { venda.pag = e.target.value; alterou(); });
$('#rec').addEventListener('input', e => { venda.rec = e.target.value.trim(); render(); guardarRascunho(); });
$('#cartao').addEventListener('input', e => { venda.cartao = e.target.value.trim(); guardarRascunho(); });
$('#doc').addEventListener('change', e => { venda.doc = e.target.value; guardarRascunho(); });
$('#obs').addEventListener('input', e => { venda.obs = e.target.value; guardarRascunho(); });

/* ---- pesquisa ---- */
let pqRes = [], pqSel = 0;
function abrirPesquisa(txt) {
  $('#pq').classList.add('on'); $('#pq-in').value = txt || ''; pesquisar(); $('#pq-in').focus(); $('#pq-in').select();
}
function fecharPesquisa() { $('#pq').classList.remove('on'); focoCod(); }
function pesquisar() {
  const t = $('#pq-in').value;
  pqRes = t.trim().length >= 2 ? pesquisarNome(t, $('#pq-modo').value, 100) : []; pqSel = 0;
  $('#pq-res').innerHTML = pqRes.length ? pqRes.map((r, i) => '<div class="it' + (i === 0 ? ' sel' : '') + '" data-i="' + i + '"><div><b>' + esc(r.desc) + '</b><br><span class="muted">' + esc([r.cod, r.bar].filter(Boolean).join(' · ')) + '</span>' + (stockTexto(r) ? '<br><span class="muted" style="font-size:12px">Stock: ' + esc(stockTexto(r)) + '</span>' : '') + '</div><b>' + esc(fmtPreco(r.preco)) + '</b></div>').join('')
    : '<div class="muted" style="padding:10px">' + (t.trim().length >= 2 ? 'Sem resultados. Podes usar "Artigo livre".' : 'Escreve pelo menos 2 letras.') + '</div>';
}
function escolherPesq(i) {
  const a = pqRes[i]; if (!a) return;
  $('#pq').classList.remove('on');
  const l = addArtigo(a, 1); ultimaLinha = l.id; $('#cod').value = ''; alterou(); focoQtd(l.id);
}
$('#pq-in').addEventListener('input', pesquisar);
$('#pq-modo').addEventListener('change', pesquisar);
$('#pq-res').addEventListener('click', e => { const it = e.target.closest('.it'); if (it) escolherPesq(+it.dataset.i); });
$('#pq-x').addEventListener('click', fecharPesquisa);
$('#pq-in').addEventListener('keydown', e => {
  if (e.key === 'Escape') fecharPesquisa();
  else if (e.key === 'Enter') { e.preventDefault(); escolherPesq(pqSel); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); if (!pqRes.length) return;
    pqSel = Math.max(0, Math.min(pqRes.length - 1, pqSel + (e.key === 'ArrowDown' ? 1 : -1)));
    document.querySelectorAll('#pq-res .it').forEach((x, i) => x.classList.toggle('sel', i === pqSel));
    const s = document.querySelector('#pq-res .it.sel'); if (s) s.scrollIntoView({ block: 'nearest' });
  }
});
$('#b-pesq').addEventListener('click', () => abrirPesquisa($('#cod').value));
$('#b-livre').addEventListener('click', async () => {
  const desc = await dlg('Descrição do artigo livre:', ''); if (desc === null || !desc.trim()) return focoCod();
  const preco = await dlg('Preço (€, com IVA):', ''); if (preco === null) return focoCod();
  const pu = numPT(preco); if (!(pu > 0)) { toast('Preço inválido.'); return focoCod(); }
  const l = { id: novoId(), cod: 'LIVRE', desc: desc.trim(), qtd: 1, pu: r2(pu), total: r2(pu), volta: false, bal: null };
  venda.lin.push(l); ultimaLinha = l.id; alterou(); focoQtd(l.id);
});

/* ---- finalizar / cancelar ---- */
async function nova() {
  venda = novaVenda(); ultimaLinha = null;
  $('#cod').value = ''; $('#rec').value = ''; $('#cartao').value = ''; $('#obs').value = '';
  $('#pag').value = 'Dinheiro'; $('#doc').value = 'Fatura simplificada';
  render(); await kvDel('pos_rascunho'); focoCod();
}
let finalizando = false;
async function finalizar() {
  if (finalizando) return;
  if (!venda.lin.length) { toast('Não há artigos na venda.'); return; }
  const T = totais(), din = venda.pag === 'Dinheiro';
  const rec = din ? (venda.rec === '' ? T.total : numPT(venda.rec)) : T.total;
  if (din && rec < T.total - 0.001 && !await dlg('O valor recebido (' + eur(rec) + ') é inferior ao total (' + eur(T.total) + ').\nFinalizar mesmo assim?')) return;
  finalizando = true;
  if (pastaH && pastaEstado === 'reativar') { try { if ((await pastaH.requestPermission({ mode: 'readwrite' })) === 'granted') pastaEstado = 'ok'; } catch (e) { } }
  try {
    if (janelaBloqueada) { janelaAviso(); finalizando = false; return; }
    const chaves = await kvKeysPV();
    let n = chaves.reduce((m, k) => Math.max(m, parseInt(String(k).slice(3), 10) || 0), 0) + 1;
    const s = { n, t: Date.now(), lin: JSON.parse(JSON.stringify(venda.lin)), pag: venda.pag, rec: r2(rec), troco: din ? r2(Math.max(0, rec - T.total)) : 0,
      cartao: venda.cartao, doc: venda.doc, obs: venda.obs, sub: T.sub, taxaUn: T.un, taxaVal, taxa: T.taxa, total: T.total, estado: 'ok' };
    // gravada de imediato (não se perde se faltar a luz) e nunca por cima de outra venda com o mesmo número
    for (let i = 0; !(await kvAdd('pv_' + pad(s.n), s)); i++) { if (i > 50) throw new Error('não consegui numerar a venda'); s.n = ++n; }
    await kvDel('pos_rascunho');
    mostrarRecibo(s, true); $('#pagbox').classList.remove('aberto');
    venda = novaVenda(); ultimaLinha = null;
    copiaDia(s.t);   // cópia para a pasta (sem esperar)
  } catch (e) { toast('ERRO ao guardar a venda: ' + e.message, 8000); }
  finalizando = false;
}
$('#b-fim').addEventListener('click', finalizar);
$('#b-canc').addEventListener('click', async () => {
  if (venda.lin.length && !await dlg('Cancelar esta venda e apagar as ' + venda.lin.length + ' linha(s)?')) return;
  await nova();
});

/* ---- talão no ecrã ---- */
let reciboAtual = null;
function mostrarRecibo(s, novaDepois) {
  reciboAtual = s;
  const linhas = s.lin.map(l => '<tr><td>' + esc(l.desc) + '<br><span class="muted">' + fmtQ(l.qtd) + ' × ' + eur(l.pu) + '</span></td><td class="num">' + eur(l.total) + '</td></tr>').join('') +
    (s.taxaUn > 0 ? '<tr><td>♻️ Taxa Volta<br><span class="muted">' + fmtQ(s.taxaUn) + ' × ' + eur(s.taxaVal) + '</span></td><td class="num">' + eur(s.taxa) + '</td></tr>' : '');
  $('#rec-corpo').innerHTML = '<h3>Bom Dia São Jorge</h3><div class="muted">' + esc(s.doc) + ' · venda n.º ' + s.n + ' · ' + dataPT(s.t) + ' ' + horaStr(s.t) + (s.estado === 'anulada' ? ' · <b style="color:var(--er)">ANULADA</b>' : '') + '</div>' +
    '<table style="margin:8px 0">' + linhas + '</table>' +
    '<div class="linha"><b>TOTAL</b><b style="font-size:24px">' + eur(s.total) + '</b></div>' +
    '<div class="linha"><span>' + esc(s.pag) + '</span><span>' + (s.pag === 'Dinheiro' ? 'Recebido ' + eur(s.rec) : '') + '</span></div>' +
    (s.pag === 'Dinheiro' ? '<div class="linha"><b>Troco</b><b style="font-size:26px;color:var(--ok)">' + eur(s.troco) + '</b></div>' : '') +
    (s.cartao ? '<div class="muted">Cartão de cliente: ' + esc(s.cartao) + '</div>' : '') + (s.obs ? '<div class="muted">Obs.: ' + esc(s.obs) + '</div>' : '');
  $('#rec-anular').hidden = !!novaDepois;
  $('#rec-anular').textContent = s.estado === 'anulada' ? 'Reativar venda' : 'Anular venda';
  $('#rec-ok').textContent = novaDepois ? 'Nova venda (Enter)' : 'Fechar';
  $('#recibo').dataset.nova = novaDepois ? '1' : '';
  $('#recibo').classList.add('on'); document.body.classList.add('rec-aberto'); $('#rec-ok').focus();
}
async function fecharRecibo() {
  const nv = $('#recibo').dataset.nova; $('#recibo').classList.remove('on'); document.body.classList.remove('rec-aberto');
  if (nv) await nova(); else { await listarVendas(); focoCod(); }
}
$('#rec-ok').addEventListener('click', fecharRecibo);
$('#rec-print').addEventListener('click', () => window.print());
$('#rec-anular').addEventListener('click', async () => {
  const s = reciboAtual; if (!s) return;
  s.estado = s.estado === 'anulada' ? 'ok' : 'anulada'; await kvSet('pv_' + pad(s.n), s); copiaDia(s.t);
  mostrarRecibo(s, false); await listarVendas();
});

/* ---- vendas guardadas ---- */
async function listarVendas() {
  const dia = $('#vd-dia').value || dataStr(Date.now());
  const todas = (await kvPV()).sort((a, b) => a.n - b.n), v = todas.filter(s => dataStr(s.t) === dia);
  $('#vd-list').innerHTML = v.map(s => '<tr class="' + (s.estado === 'anulada' ? 'cancelada' : '') + '" data-n="' + s.n + '" style="cursor:pointer"><td>' + s.n + '</td><td>' + horaStr(s.t) + '</td><td>' + esc(s.doc) + '</td><td>' + esc(s.pag) + '</td><td class="num">' + eur(s.total) + '</td><td>' + esc(s.obs) + '</td></tr>').join('');
  $('#vd-vazio').hidden = v.length > 0;
  const ok = v.filter(s => s.estado !== 'anulada'), soma = f => r2(ok.filter(f).reduce((a, s) => a + s.total, 0));
  $('#vd-resumo').innerHTML = '<b>Resumo do dia (sem anuladas)</b><div class="linha"><span>' + ok.length + ' venda(s)</span><b>' + eur(soma(() => true)) + '</b></div>' +
    ['Dinheiro', 'Cartão multibanco', 'Cheque'].map(p => '<div class="linha"><span>' + p + '</span><span>' + eur(soma(s => s.pag === p)) + '</span></div>').join('') +
    '<div class="linha"><span>♻️ Taxa Volta (incluída)</span><span>' + eur(r2(ok.reduce((a, s) => a + s.taxa + (s.lin || []).filter(l => l.cod === codTaxa).reduce((q, l) => q + l.total, 0), 0))) + '</span></div>';
  $('#vd-info').textContent = todas.length + ' venda(s) guardadas no total neste computador.';
  listarVendas._todas = todas;
}
$('#vd-dia').addEventListener('change', listarVendas);
$('#vd-list').addEventListener('click', e => { const tr = e.target.closest('tr'); if (!tr) return; const s = (listarVendas._todas || []).find(x => x.n === +tr.dataset.n); if (s) mostrarRecibo(s, false); });

/* ---- Excel (.xlsx) escrito aqui mesmo, sem bibliotecas ---- */
const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zipStore(files) {
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
  const le = (n, b) => { const a = new Uint8Array(b); for (let i = 0; i < b; i++) a[i] = (n >>> (8 * i)) & 255; return a; };
  for (const [nome, txt] of files) {
    const nb = enc.encode(nome), d = enc.encode(txt), c = crc32(d);
    const h = [le(0x04034b50, 4), le(20, 2), le(0, 2), le(0, 2), le(0, 2), le(0x21, 2), le(c, 4), le(d.length, 4), le(d.length, 4), le(nb.length, 2), le(0, 2), nb, d];
    h.forEach(x => parts.push(x));
    cen.push([le(0x02014b50, 4), le(20, 2), le(20, 2), le(0, 2), le(0, 2), le(0, 2), le(0x21, 2), le(c, 4), le(d.length, 4), le(d.length, 4), le(nb.length, 2), le(0, 2), le(0, 2), le(0, 2), le(0, 2), le(0, 4), le(off, 4), nb]);
    off += 30 + nb.length + d.length;
  }
  let csz = 0; cen.forEach(r => r.forEach(x => { parts.push(x); csz += x.length; }));
  [le(0x06054b50, 4), le(0, 2), le(0, 2), le(files.length, 2), le(files.length, 2), le(csz, 4), le(off, 4), le(0, 2)].forEach(x => parts.push(x));
  return new Blob(parts, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
const xe = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
const colL = i => String.fromCharCode(65 + i);
// estilos: 1 cabeçalho, 2 data, 3 hora, 4 dinheiro, 5 quantidade
function folha(cab, linhas, larg) {
  const cel = (v, i, r) => {
    const ref = colL(i) + r;
    if (v == null || v === '') return '';
    if (typeof v === 'object') return '<c r="' + ref + '" s="' + v.s + '"><v>' + v.v + '</v></c>';
    if (typeof v === 'number') return '<c r="' + ref + '"><v>' + v + '</v></c>';
    return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + xe(v) + '</t></is></c>';
  };
  let x = '<row r="1">' + cab.map((c, i) => '<c r="' + colL(i) + '1" s="1" t="inlineStr"><is><t>' + xe(c) + '</t></is></c>').join('') + '</row>';
  linhas.forEach((l, k) => { x += '<row r="' + (k + 2) + '">' + l.map((v, i) => cel(v, i, k + 2)).join('') + '</row>'; });
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' +
    larg.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>').join('') + '</cols><sheetData>' + x + '</sheetData><autoFilter ref="A1:' + colL(cab.length - 1) + (linhas.length + 1) + '"/></worksheet>';
}
const serial = t => (t - new Date(t).getTimezoneOffset() * 60000) / 86400000 + 25569;
function construirXlsx(vendas) {
  const L = [], R = [];
  vendas.forEach(s => {
    const d = { s: 2, v: Math.floor(serial(s.t)) }, h = { s: 3, v: +(serial(s.t) % 1).toFixed(6) }, est = s.estado === 'anulada' ? 'ANULADA' : '';
    const fim = [s.pag, { s: 4, v: s.rec }, { s: 4, v: s.troco }, s.cartao, s.doc, s.obs, est];
    s.lin.forEach(l => L.push([s.n, d, h, l.cod, l.desc, { s: 5, v: l.qtd }, { s: 4, v: l.pu }, { s: 4, v: l.total }].concat(fim)));
    if (s.taxaUn > 0) L.push([s.n, d, h, codTaxa, 'Taxa Volta', { s: 5, v: s.taxaUn }, { s: 4, v: s.taxaVal }, { s: 4, v: s.taxa }].concat(fim));
    R.push([s.n, d, h, { s: 4, v: s.sub }, { s: 4, v: s.taxa }, { s: 4, v: s.total }].concat(fim));
  });
  const cab1 = ['Venda', 'Data', 'Hora', 'Código', 'Descrição', 'Quantidade', 'Preço unit. (IVA incl.)', 'Total linha', 'Pagamento', 'Recebido', 'Troco', 'Cartão cliente', 'Tipo documento', 'Observações', 'Estado'];
  const cab2 = ['Venda', 'Data', 'Hora', 'Subtotal', 'Taxa Volta', 'Total', 'Pagamento', 'Recebido', 'Troco', 'Cartão cliente', 'Tipo documento', 'Observações', 'Estado'];
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  return zipStore([
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="' + ns + '" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Vendas" sheetId="1" r:id="rId1"/><sheet name="Resumo" sheetId="2" r:id="rId2"/></sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="' + ns + '"><numFmts count="3"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="hh:mm"/><numFmt numFmtId="166" formatCode="0.000"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFEC400"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
    ['xl/worksheets/sheet1.xml', folha(cab1, L, [8, 12, 8, 16, 38, 11, 14, 12, 18, 11, 10, 16, 20, 28, 10])],
    ['xl/worksheets/sheet2.xml', folha(cab2, R, [8, 12, 8, 12, 12, 12, 18, 11, 10, 16, 20, 28, 10])]
  ]);
}
function baixar(blob, nome) {
  const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 5000);
}
async function exportar(soDia) {
  const todas = (await kvPV()).sort((a, b) => a.n - b.n), dia = $('#vd-dia').value || dataStr(Date.now());
  const v = soDia ? todas.filter(s => dataStr(s.t) === dia) : todas;
  if (!v.length) { toast('Não há vendas para exportar.'); return; }
  baixar(construirXlsx(v), 'vendas_pos_' + (soDia ? dia.replace(/-/g, '') : 'todas_' + dataStr(Date.now()).replace(/-/g, '')) + '.xlsx');
  toast('✔ ' + v.length + ' venda(s) exportada(s).');
}
$('#vd-exp-dia').addEventListener('click', () => exportar(true));
$('#vd-exp-tudo').addEventListener('click', () => exportar(false));

/* ---- cópia automática para uma pasta (Chrome/Edge no computador) ---- */
const temFS = 'showDirectoryPicker' in window;
let pastaH = null, pastaEstado = temFS ? 'nenhuma' : 'indisponivel', pastaUltima = 0, pastaErro = '';
function pastaUI() {
  const b = $('#b-pasta'); if (!b) return;
  const nome = pastaH && pastaH.name ? pastaH.name : '';
  const t = {
    indisponivel: ['💾 Cópia automática indisponível neste navegador (usa Chrome ou Edge)', '#d9b100'],
    nenhuma: ['💾 Escolher pasta para a cópia automática', '#FEC400'],
    ok: ['💾 Cópia automática: ' + nome + (pastaUltima ? ' · última às ' + horaStr(pastaUltima) : ''), '#7fe39a'],
    reativar: ['⚠️ Cópia parada: clica para reativar', '#FEC400'],
    erro: ['⚠️ Cópia falhou (' + pastaErro + '): clica para tentar de novo', '#ff8a80']
  }[pastaEstado];
  b.textContent = t[0]; b.style.color = t[1]; b.disabled = pastaEstado === 'indisponivel';
  b.hidden = pastaEstado === 'indisponivel' && telemovel();   // no telemóvel esta cópia não existe: não ocupa espaço
}
async function pastaInit() {
  if (!temFS) return pastaUI();
  try {
    pastaH = (await kvGet('pos_pasta')) || null;
    if (pastaH) pastaEstado = (await pastaH.queryPermission({ mode: 'readwrite' })) === 'granted' ? 'ok' : 'reativar';
  } catch (e) { pastaH = null; pastaEstado = 'nenhuma'; }
  pastaUI();
}
async function pastaEscolher() {
  try {
    const h = await window.showDirectoryPicker({ id: 'pos-vendas', mode: 'readwrite' });
    pastaH = h; pastaEstado = 'ok'; pastaErro = ''; await kvSet('pos_pasta', h).catch(() => { });
    pastaUI(); await copiaDia(Date.now());
    if (pastaEstado === 'ok') toast('✔ Cópia automática ativa na pasta "' + h.name + '".', 4000);
  } catch (e) { if (e.name !== 'AbortError') toast('Não consegui abrir a pasta: ' + e.message, 5000); }
}
async function pastaClique() {
  if (!pastaH || pastaEstado === 'nenhuma') return pastaEscolher();
  if (pastaEstado === 'ok') { if (await dlg('Escolher outra pasta para a cópia automática?')) return pastaEscolher(); return; }
  try {
    const p = await pastaH.requestPermission({ mode: 'readwrite' });
    pastaEstado = p === 'granted' ? 'ok' : 'reativar'; pastaUI();
    if (pastaEstado === 'ok') await copiaDia(Date.now()); else toast('Sem permissão para escrever na pasta.', 4000);
  } catch (e) { pastaEstado = 'erro'; pastaErro = e.name; pastaUI(); }
}
// reescreve o Excel do dia na pasta, com todas as vendas desse dia
async function copiaDia(t) {
  if (!pastaH) return false;
  try {
    if ((await pastaH.queryPermission({ mode: 'readwrite' })) !== 'granted') { pastaEstado = 'reativar'; pastaUI(); return false; }
    const dia = dataStr(t), v = (await kvPV()).filter(s => dataStr(s.t) === dia).sort((a, b) => a.n - b.n);
    if (!v.length) return true;
    const fh = await pastaH.getFileHandle('vendas_' + dia.replace(/-/g, '') + '.xlsx', { create: true });
    const w = await fh.createWritable(); await w.write(construirXlsx(v)); await w.close();
    pastaEstado = 'ok'; pastaErro = ''; pastaUltima = Date.now(); pastaUI(); return true;
  } catch (e) {
    pastaEstado = 'erro'; pastaErro = e.name === 'NoModificationAllowedError' || e.name === 'InvalidStateError' ? 'ficheiro aberto noutro programa?' : e.name; pastaUI();
    toast('A venda está guardada, mas a cópia para a pasta falhou: ' + pastaErro, 6000); return false;
  }
}
$('#b-pasta').addEventListener('click', pastaClique);

/* ---- separadores e atalhos ---- */
function irPara(t) {
  document.querySelectorAll('section').forEach(s => s.classList.toggle('on', s.id === t));
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  if (t === 'vendas') listarVendas(); else focoCod();
}
document.querySelector('nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) irPara(b.dataset.t); });
document.addEventListener('keydown', e => {
  if (posBloq) return;
  const modal = document.querySelector('.modal.on');
  if (e.key === 'Escape' && $('#pq').classList.contains('on')) { fecharPesquisa(); return; }
  if (modal && modal.id === 'recibo' && e.key === 'Enter' && document.activeElement.tagName !== 'BUTTON') { fecharRecibo(); return; }
  if (modal) return;
  if (e.key === 'F2') { e.preventDefault(); abrirPesquisa($('#cod').value); }
  else if (e.key === 'F9') { e.preventDefault(); finalizar(); }
});
window.addEventListener('beforeunload', e => { if (venda.lin.length) { e.preventDefault(); e.returnValue = ''; } });

/* ---- arranque ---- */
(async function init() {
  if (!await acIniciar()) return;   // sem código de acesso: ecrã de entrada (acesso.js)
  if (!acPode('pos')) { acBloquear('O teu código não dá acesso ao POS de emergência.'); return; }
  janelaUnica('bomdia-pos');
  $('#vd-dia').value = dataStr(Date.now());
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    artigos = (await kvGet('artigos')) || []; indexar(); infoArtigos();
    voltaSet = new Set((await kvGet('volta')) || []);
    codTaxa = (await kvGet('codTaxa')) || 'VALOR DEPOSITO';
    taxaVal = 0.10;   // taxa Volta fixa
    const r = await kvGet('pos_rascunho');
    if (r && r.lin && r.lin.length) { venda = Object.assign(novaVenda(), r); venda.extra = 0; venda.lin.filter(l => l.volta && !l.pai).forEach(l => voltaFilho(l, true)); toast('Venda em curso recuperada (' + r.lin.length + ' linha(s)).', 4500); }
  } catch (e) { toast('Aviso: armazenamento local indisponível (' + e.message + ')', 6000); }
  $('#pag').value = venda.pag; $('#doc').value = venda.doc; $('#rec').value = venda.rec; $('#cartao').value = venda.cartao; $('#obs').value = venda.obs;
  render(); focoCod(); pastaInit();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => { });
  let ok = false; try { ok = sessionStorage.getItem('posOk') === '1'; } catch (e) { }
  if (acTeste && !acTeste.pinPos) ok = true;
  const lista = atualizarLista();   // atualiza a lista já, mesmo antes do código
  if (!ok) await posPedirCodigo(); else posBloq = false;
  focoCod();
  if (!artigos.length) { $('#loading').style.display = 'flex'; await lista; $('#loading').style.display = 'none'; infoArtigos(); }
})();
