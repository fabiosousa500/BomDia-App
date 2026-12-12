'use strict';
/* ====================================================================
   Compras (fase 1): sugestão de encomenda aos fornecedores semanais, por loja.
   Dados: 3 ficheiros CSV tirados do ERP com consultas (só leitura), guardados SÓ neste
   aparelho (têm custos e vendas: nunca vão para o GitHub).
     1) documentos de fornecedor (2 anos) -> fornecedores, frequência e dias de entrega (últimos 12 meses)
     2) linhas de compra (2 anos)         -> artigos de cada fornecedor, custo com encargos, preço habitual, caixa
     3) vendas por semana         -> previsão com épocas (mesmas semanas dos anos anteriores)
   ==================================================================== */
const CMP_ARMS = [['1', 'Vales'], ['3', 'Cais']];
const CMP_SECS = { '1': ['1', '6'], '3': ['2'] };     // secções do ERP que entregam em cada armazém
const CMP_DIA = 864e5, CMP_BASE = Date.UTC(2000, 0, 3);   // 03/01/2000 = segunda-feira
const CMP_MARGEM = 0.25;        // margem de segurança: 25 % das vendas de uma semana
const CMP_ANTIGO = 60;          // preço com mais de 60 dias conta como antigo
const CMP_MIN_RECENTE = 0.6;    // previsão nunca abaixo de 60 % da média das últimas 8 semanas
let cmpD = null, cmpIdx = null, cmpFixo = {}, cmpEnc = {}, cmpMontado = false, cmpCarregado = false, cmpRes = null, cmpFiltro = 'enc';

/* ---------- utilitários ---------- */
const cmpNum = s => { let t = String(s == null ? '' : s).trim(); if (!t) return 0; if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); const n = parseFloat(t); return isNaN(n) ? 0 : n; };
function cmpData(s) {
  s = String(s || '').trim(); let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (m) return Date.UTC(+m[3], +m[2] - 1, +m[1]);
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN;
}
const cmpSem = t => Math.floor((t - CMP_BASE) / (7 * CMP_DIA));
const cmpHoje = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
const cmpFmt = t => { const d = new Date(t); return String(d.getUTCDate()).padStart(2, '0') + '/' + String(d.getUTCMonth() + 1).padStart(2, '0') + '/' + d.getUTCFullYear(); };
const cmpIso = t => new Date(t).toISOString().slice(0, 10);
const cmpQ = n => (Math.round(n * 10) / 10).toLocaleString('pt-PT', { maximumFractionDigits: 1 });
const cmpEur = n => n.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 3 }) + ' €';
const cmpMediana = a => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/* ---------- as consultas (para copiar para o Editor de Consultas do ERP) ---------- */
const CMP_JOIN = (t) => 'JOIN Mov_' + t + '_Lin l ON l.strCodSeccao = c.strCodSeccao AND l.strAbrevTpDoc = c.strAbrevTpDoc\n     AND l.strCodExercicio = c.strCodExercicio AND l.intNumero = c.intNumero\n';
const CMP_SQL = [
  ['1. Documentos de fornecedor (2 anos)',
    "SELECT c.dtmData AS Data, c.strAbrevTpDoc AS TipoDoc, c.strCodSeccao AS Seccao, c.intNumero AS Numero,\n  c.strNumExterno AS NumFornecedor, c.intCodEntidade AS CodFornecedor, f.strNome AS Fornecedor, c.fltTotal AS Total\nFROM Mov_Compra_Cab c\nLEFT JOIN Tbl_Fornecedores f ON f.intCodigo = c.intCodEntidade\nWHERE c.dtmData >= DATEADD(year, -2, GETDATE()) AND c.bitAnulado = 0\n  AND c.strAbrevTpDoc IN ('V/FAC', 'V/FAI', 'V/GR', 'VCRE', 'DEVF')\nORDER BY c.dtmData"],
  ['2. Linhas de compra (2 anos)',
    "SELECT c.dtmData AS Data, c.strAbrevTpDoc AS TipoDoc, c.strCodSeccao AS Seccao, c.intNumero AS Numero,\n  c.intCodEntidade AS CodFornecedor, l.strCodArmazem AS Armazem, l.strCodArtigo AS Artigo,\n  l.fltQuantidade AS Qtd, l.fltPrecoUnitario AS PrecoUnit, l.fltDesconto1 AS Desc1, l.fltDesconto2 AS Desc2,\n  l.fltDesconto3 AS Desc3, l.fltValorLiquido AS ValorLiquido, l.fltValorEncargosInt AS EncargosInt,\n  l.fltValorEncargosExt AS EncargosExt, l.fltCustoUnitario AS CustoUnit,\n  l.bitNaoMovStk AS NaoMovStk, l.bitConversao AS Conversao\nFROM Mov_Compra_Cab c\n" + CMP_JOIN('Compra') +
    "WHERE c.dtmData >= DATEADD(year, -2, GETDATE()) AND c.bitAnulado = 0\n  AND c.strAbrevTpDoc IN ('V/FAC', 'V/FAI', 'V/GR', 'VCRE', 'DEVF')\n  AND l.strCodArtigo <> ''\nORDER BY c.dtmData, c.intNumero, l.intNumLinha"],
  ['3. Vendas por semana (3 anos; depois basta o último mês: troca year, -3 por month, -1)',
    "SELECT DATEADD(day, -((DATEPART(weekday, c.dtmData) + @@DATEFIRST - 2) % 7), CAST(c.dtmData AS date)) AS Semana,\n  l.strCodArmazem AS Armazem, l.strCodArtigo AS Artigo,\n  SUM(CASE WHEN c.strAbrevTpDoc IN ('FS1','FS2','FAC','FACHT','GENT') THEN l.fltQuantidade\n           WHEN c.strAbrevTpDoc = 'DEV' THEN -l.fltQuantidade ELSE 0 END) AS Vendas,\n  SUM(CASE WHEN c.strAbrevTpDoc IN ('PRD','C/INT') THEN l.fltQuantidade ELSE 0 END) AS Perdas\nFROM Mov_Venda_Cab c\n" + CMP_JOIN('Venda') +
    "WHERE c.dtmData >= DATEADD(year, -3, GETDATE()) AND c.bitAnulado = 0\n  AND c.strAbrevTpDoc IN ('FS1','FS2','FAC','FACHT','GENT','DEV','PRD','C/INT')\n  AND l.bitNaoMovStk = 0 AND l.strCodArmazem <> '' AND l.strCodArtigo <> ''\nGROUP BY DATEADD(day, -((DATEPART(weekday, c.dtmData) + @@DATEFIRST - 2) % 7), CAST(c.dtmData AS date)),\n  l.strCodArmazem, l.strCodArtigo\nORDER BY Semana, Armazem, Artigo"],
];

/* ---------- leitura dos ficheiros do ERP ---------- */
function cmpTipoFicheiro(cab) {
  const h = cab.map(x => norm(x).replace(/\s+/g, ''));
  if (h.includes('semana') && h.includes('vendas')) return 'vend';
  if (h.includes('custounit')) return 'lin';
  if (h.includes('numfornecedor') || (h.includes('fornecedor') && h.includes('total'))) return 'docs';
  return null;
}
function cmpLerFicheiro(texto) {
  const rows = parseCSV(texto).filter(r => r.some(c => String(c).trim()));
  if (rows.length < 2) throw new Error('ficheiro vazio');
  const tipo = cmpTipoFicheiro(rows[0]); if (!tipo) throw new Error('não reconheço as colunas deste ficheiro');
  const h = rows[0].map(x => norm(x).replace(/\s+/g, '')), c = n => h.indexOf(n);
  const b = rows.slice(1), s = v => String(v == null ? '' : v).trim();
  if (tipo === 'docs') {
    const [iD, iT, iS, iF, iN, iV] = ['data', 'tipodoc', 'seccao', 'codfornecedor', 'fornecedor', 'total'].map(c);
    return { tipo, linhas: b.map(r => [cmpData(r[iD]), s(r[iT]), s(r[iS]), s(r[iF]), s(r[iN]), iV >= 0 ? cmpNum(r[iV]) : 0]).filter(r => !isNaN(r[0])) };
  }
  if (tipo === 'lin') {
    const [iD, iT, iS, iF, iA, iR, iQ, iC, iEI, iEE, iNM] = ['data', 'tipodoc', 'seccao', 'codfornecedor', 'armazem', 'artigo', 'qtd', 'custounit', 'encargosint', 'encargosext', 'naomovstk'].map(c);
    return { tipo, linhas: b.map(r => [cmpData(r[iD]), s(r[iT]), s(r[iS]), s(r[iF]), s(r[iA]), s(r[iR]), cmpNum(r[iQ]),
      cmpNum(r[iC]) + (iEI >= 0 ? cmpNum(r[iEI]) : 0) + (iEE >= 0 ? cmpNum(r[iEE]) : 0), /^(true|1|sim)$/i.test(s(r[iNM])) ? 1 : 0]).filter(r => !isNaN(r[0]) && r[5]) };
  }
  const [iW, iA, iR, iV, iP] = ['semana', 'armazem', 'artigo', 'vendas', 'perdas'].map(c);
  return { tipo, linhas: b.map(r => [cmpSem(cmpData(r[iW])), s(r[iA]), s(r[iR]), cmpNum(r[iV]), iP >= 0 ? cmpNum(r[iP]) : 0]).filter(r => !isNaN(r[0]) && r[2]) };
}
// junta as vendas novas ao histórico: as semanas que vêm no ficheiro substituem as que já havia
function cmpJuntarVendas(vend, linhas) {
  let w0 = Infinity, w1 = -Infinity;
  for (const r of linhas) { if (r[0] < w0) w0 = r[0]; if (r[0] > w1) w1 = r[0]; }
  for (const k in vend) { const x = vend[k]; for (let w = Math.max(w0, x.s); w <= Math.min(w1, x.s + x.v.length - 1); w++) { x.v[w - x.s] = 0; if (x.p) x.p[w - x.s] = 0; } }
  for (const [w, arm, art, q, p] of linhas) {
    const k = art + '|' + arm; let x = vend[k];
    if (!x) x = vend[k] = { s: w, v: [] };
    if (w < x.s) { const d = x.s - w; x.v = new Array(d).fill(0).concat(x.v); if (x.p) x.p = new Array(d).fill(0).concat(x.p); x.s = w; }
    const i = w - x.s; while (x.v.length <= i) x.v.push(0);
    x.v[i] += q;
    if (p) { if (!x.p) x.p = []; while (x.p.length <= i) x.p.push(0); x.p[i] += p; }
  }
  return { w0, w1 };
}
async function cmpCarregarFicheiros(files) {
  if (!files.length) return;
  $('#loading').style.display = 'flex'; await new Promise(r => setTimeout(r, 50));
  const msgs = [];
  try {
    for (const f of files) {
      try {
        const x = cmpLerFicheiro(decodificarCSV(await f.arrayBuffer()));
        if (x.tipo === 'docs') { cmpD.docs = x.linhas; cmpD.info.docs = { t: Date.now(), n: x.linhas.length, nome: f.name }; msgs.push('✔ Documentos de fornecedor: ' + x.linhas.length + ' linhas'); }
        else if (x.tipo === 'lin') { cmpD.lin = x.linhas; cmpD.info.lin = { t: Date.now(), n: x.linhas.length, nome: f.name }; msgs.push('✔ Linhas de compra: ' + x.linhas.length + ' linhas'); }
        else {
          const r = cmpJuntarVendas(cmpD.vend, x.linhas);
          const iv = cmpD.info.vend || {};
          cmpD.info.vend = { t: Date.now(), n: x.linhas.length, nome: f.name, w0: Math.min(iv.w0 ?? Infinity, r.w0), w1: Math.max(iv.w1 ?? -Infinity, r.w1) };
          msgs.push('✔ Vendas: ' + x.linhas.length.toLocaleString('pt-PT') + ' linhas (' + cmpFmt(CMP_BASE + r.w0 * 7 * CMP_DIA) + ' a ' + cmpFmt(CMP_BASE + r.w1 * 7 * CMP_DIA + 6 * CMP_DIA) + ')');
        }
      } catch (e) { msgs.push('✖ ' + f.name + ': ' + e.message); }
    }
    await kvSet('cmp_dados', cmpD);
    cmpIdx = null; cmpRes = null;
  } finally { $('#loading').style.display = 'none'; }
  cmpRenderEstado(); cmpPreencherFornecedores();
  await dlg(msgs.join('\n'));
}

/* ---------- índice das compras: preço habitual, caixa e fornecedores semanais ---------- */
function cmpIndexar() {
  if (cmpIdx) return cmpIdx;
  const hoje = cmpHoje(), porArt = new Map(), nomes = {}, entregas = {};
  const valor = {};
  for (const [t, tipo, sec, f, nome, tot] of cmpD.docs) {
    if (nome) nomes[f] = nome;
    if (tipo === 'V/FAC' || tipo === 'V/FAI' || tipo === 'V/GR') { const k = f + '|' + sec; (entregas[k] = entregas[k] || new Set()).add(t); }
    if (tipo === 'V/FAC' || tipo === 'V/FAI') valor[f] = (valor[f] || 0) + (tot || 0);
  }
  const artsF = {}, artsF1 = {};   // artigos de cada fornecedor (2 anos / último ano)
  for (const [t, tipo, sec, f, arm, art, q, custo, nm] of cmpD.lin) {
    if ((tipo !== 'V/FAC' && tipo !== 'V/FAI') || q <= 0 || custo <= 0) continue;
    let a = porArt.get(art); if (!a) porArt.set(art, a = {});
    const x = a[f] || (a[f] = { c: [], q: [] });
    x.c.push([t, custo]); x.q.push(q);
    (artsF[f] = artsF[f] || new Set()).add(art);
    if (t >= hoje - 365 * CMP_DIA) (artsF1[f] = artsF1[f] || new Set()).add(art);
  }
  for (const a of porArt.values()) for (const f in a) {
    const x = a[f]; x.c.sort((p, q) => p[0] - q[0]);
    const ult = x.c[x.c.length - 1]; x.ult = ult[0]; x.ultC = ult[1];
    // preço habitual = último custo; só se o último for uma descida (> 5 %) face ao que se pagava antes
    // é tratado como promoção e o habitual fica o anterior. Uma subida de preço conta logo.
    const ant = x.c.slice(-6, -1).map(p => Math.round(p[1] * 1000) / 1000), cont = new Map();
    ant.forEach(v => cont.set(v, (cont.get(v) || 0) + 1));
    let antes = null, best = 0; for (const [v, n] of cont) if (n > best || (n === best && v === ant[ant.length - 1])) { best = n; antes = v; }
    if (antes !== null && best < 2) antes = ant[ant.length - 1];
    x.promo = antes !== null && x.ultC < antes * 0.95;
    x.hab = x.promo ? antes : x.ultC;
    // caixa: menor quantidade que divide pelo menos 80 % das compras
    const qs = x.q.filter(v => v > 0); x.cx = 1;
    if (qs.length && qs.every(v => Math.abs(v - Math.round(v)) < 1e-6)) {
      for (const m of [...new Set(qs.map(Math.round))].sort((p, q) => p - q)) if (m > 1 && qs.filter(v => Math.round(v) % m === 0).length >= 0.8 * qs.length) { x.cx = m; break; }
    }
    delete x.q;
  }
  // fornecedores semanais: entregas de 8 em 8 dias ou menos, pelo menos 20 entregas no ano e 30 artigos
  const forn = {};
  for (const k in entregas) {
    const [f, sec] = k.split('|'), todas = [...entregas[k]].sort((a, b) => a - b);
    const ts = todas.filter(t => t >= hoje - 365 * CMP_DIA);   // frequência e nº de entregas: só os últimos 12 meses
    if (!ts.length) continue;
    const iv = ts.slice(1).map((t, i) => (t - ts[i]) / CMP_DIA);
    const x = forn[f] || (forn[f] = { f, nome: nomes[f] || ('Fornecedor ' + f), secs: {}, n: 0, valor: valor[f] || 0 });
    const dias = [0, 0, 0, 0, 0, 0, 0]; ts.filter(t => t >= hoje - 120 * CMP_DIA).forEach(t => dias[new Date(t).getUTCDay()]++);
    x.secs[sec] = { n: ts.length, med: cmpMediana(iv), dias, ult: ts[ts.length - 1] };
    x.n += ts.length;
  }
  const semanais = Object.values(forn).filter(x => (artsF1[x.f] || new Set()).size >= 30 && Object.values(x.secs).some(s => s.n >= 20 && s.med <= 8)).map(x => x.f);
  return cmpIdx = { porArt, forn, semanais, artsF };
}

/* ---------- previsão de vendas ---------- */
function cmpPrevisor(hoje) {
  const wHoje = cmpSem(hoje), ult8 = []; for (let i = 1; i <= 8; i++) ult8.push(wHoje - i);
  const sem = (x, w) => x && w >= x.s && w < x.s + x.v.length ? x.v[w - x.s] : 0;
  const rec = x => ult8.reduce((t, w) => t + sem(x, w), 0) / 8;
  function semana(x, w) {
    if (!x) return 0;
    const r = rec(x);
    if (x.s > wHoje - 60) return r;                         // menos de um ano de histórico: ritmo recente
    const base = [];
    for (const y of [1, 2]) { const c = w - 52 * y; if (c - 1 < x.s) continue; base.push((sem(x, c - 1) + 2 * sem(x, c) + sem(x, c + 1)) / 4); }
    if (!base.length) return r;
    const ly8 = ult8.reduce((t, v) => t + sem(x, v - 52), 0), ri = ult8.reduce((t, v) => t + sem(x, v), 0);
    const ritmo = ly8 >= 4 ? Math.min(2, Math.max(0.5, ri / ly8)) : 1;
    return Math.max(base.reduce((a, b) => a + b, 0) / base.length * ritmo, CMP_MIN_RECENTE * r);
  }
  function periodo(x, ini, fim) {                            // vendas previstas de ini até fim (inclusive)
    let t = 0; const cache = {};
    for (let d = ini; d <= fim; d += CMP_DIA) { const w = cmpSem(d); if (!(w in cache)) cache[w] = semana(x, w); t += cache[w] / 7; }
    return t;
  }
  return { sem, rec, semana, periodo, wHoje };
}

/* ---------- cálculo da sugestão ---------- */
function cmpEscolherFornecedor(art, ix, hoje) {
  const precos = ix.porArt.get(art) || {};
  if (cmpFixo[art] && precos[cmpFixo[art]]) return { f: cmpFixo[art], fixo: true };
  const cand = ix.semanais.filter(f => precos[f]);
  if (!cand.length) return null;
  const rec = cand.filter(f => precos[f].ult >= hoje - CMP_ANTIGO * CMP_DIA);
  const uso = rec.length ? rec : cand;
  return { f: uso.reduce((a, b) => precos[b].hab < precos[a].hab ? b : a), fixo: false };
}
function cmpCalcular(forn, arm, e1, e2) {
  const ix = cmpIndexar(), hoje = cmpHoje(), P = cmpPrevisor(hoje);
  const dias = Math.max(1, Math.round((e2 - hoje) / CMP_DIA) + 1);
  const nomeF = f => (ix.forn[f] ? ix.forn[f].nome : f).replace(/\s*[-,].*$/, '').slice(0, 22);
  const linhas = [];
  for (const art of ix.artsF[forn] || []) {
    const a = artigos[idxCod.get(art)];
    const desc = a ? a.desc : '(não está na lista de artigos)';
    if (art === codTaxa || /^valor\s+de?\s*deposito/i.test(desc)) continue;     // taxa Volta: não se compra
    const precos = ix.porArt.get(art), meu = precos[forn];
    const esc1 = cmpEscolherFornecedor(art, ix, hoje);
    // stock total (Vales + Cais): há transferências por fazer, por isso o negativo de uma loja desconta na outra
    const st = a && a.stk ? a.stk.find(s => s.l === 'Arm. ' + arm) : null;
    const stkErp = st ? st.q : 0, stkOutra = a && a.stk ? a.stk.filter(s => s !== st).reduce((t, s) => t + s.q, 0) : 0;
    const stk = stkErp + stkOutra <= 0 ? 0 : Math.max(0, stkErp + Math.min(0, stkOutra));
    const x = cmpD.vend[art + '|' + arm];
    const prev = P.periodo(x, hoje, e2), media8 = P.rec(x), ultSem = P.sem(x, P.wHoje - 1);
    const perdas = x && x.p ? x.p.slice(Math.max(0, P.wHoje - 52 - x.s)).reduce((t, v) => t + v, 0) : 0;
    const notas = [];
    let cat = 'todos', sug = 0;
    const outros = ix.semanais.filter(f => f !== forn && precos[f]).map(f => ({ f, nome: nomeF(f), hab: precos[f].hab, ult: precos[f].ult, antigo: precos[f].ult < hoje - CMP_ANTIGO * CMP_DIA }));
    if (esc1 && esc1.f !== forn) cat = 'outro';
    if (media8 === 0 && ultSem === 0) {
      const ano = x ? P.sem(x, P.wHoje - 52) + P.sem(x, P.wHoje - 51) : 0;
      notas.push('Não vende há 8 semanas' + (ano > 0 ? ' (no ano passado vendia nesta altura: rutura?)' : ''));
    } else if (cat !== 'outro') {
      const margem = CMP_MARGEM * prev * 7 / dias, need = prev + margem - stk, cx = meu.cx;
      if (need > 0) { sug = cx * Math.round(need / cx + 0.1); if (sug === 0 && stk < 1 && prev >= 1) sug = cx; }
    }
    if (cat !== 'outro' && prev <= 0.05 && stkErp >= 0 && !sug) cat = 'semv';
    if (cat === 'todos' && sug > 0) cat = 'enc';
    const outraNome = arm === '1' ? 'Cais' : 'Vales';
    if (stkErp < 0) notas.push('Stock negativo aqui no ERP (' + cmpQ(stkErp) + '; ' + outraNome + ' ' + cmpQ(stkOutra) + '): deve haver transferência por fazer. Conta como 0');
    else if (stkErp > 0 && stkErp + stkOutra <= 0) notas.push('Stock total ' + cmpQ(stkErp + stkOutra) + ' (aqui ' + cmpQ(stkErp) + ', ' + outraNome + ' ' + cmpQ(stkOutra) + '): conta como sem stock');
    else if (stkOutra < 0 && stkErp > 0) notas.push(outraNome + ' negativo no ERP (' + cmpQ(stkOutra) + '): transferência por fazer? Conta aqui com ' + cmpQ(stk) + ' em vez de ' + cmpQ(stkErp));
    if (meu.promo) notas.push('🏷️ Última compra em promoção: ' + cmpEur(meu.ultC) + ' (habitual ' + cmpEur(meu.hab) + ')');
    for (const o of outros) {
      if (o.hab < meu.hab && o.antigo && cat !== 'outro') notas.push(o.nome + ': ' + cmpEur(o.hab) + ' mas a última compra foi a ' + cmpFmt(o.ult) + ' (pode ter deixado de vender ou mudado o preço)');
      if (cat === 'outro' && esc1.f === o.f) notas.push((esc1.fixo ? '📌 Fixado em ' : 'Mais barato em ') + o.nome + ': ' + cmpEur(o.hab) + (o.antigo ? ' (preço antigo)' : ''));
    }
    if (meu.ult < hoje - 365 * CMP_DIA) notas.push('Última compra a este fornecedor: ' + cmpFmt(meu.ult) + ' (há mais de um ano)');
    if (cmpFixo[art] === forn) notas.push('📌 Fixado neste fornecedor');
    if (perdas > 0) notas.push('Perdas no último ano: ' + cmpQ(perdas));
    if (sug > 0 && meu.cx > 1 && sug >= 2 * (prev + 0.01) && sug > stk + prev * 2) notas.push('Caixa de ' + meu.cx + ' para ~' + cmpQ(prev) + ' previstos');
    linhas.push({ art, desc, cat, stkErp, stkOutra, stk, prev, media8, ultSem, cx: meu.cx, custo: meu.hab, sug, notas, fixo: cmpFixo[art] || '' });
  }
  const ordem = { enc: 0, todos: 1, semv: 2, outro: 3 };
  linhas.sort((p, q) => ordem[p.cat] - ordem[q.cat] || q.sug * q.custo - p.sug * p.custo || q.prev - p.prev || p.desc.localeCompare(q.desc));
  return { forn, arm, e1, e2, dias, linhas, nome: ix.forn[forn] ? ix.forn[forn].nome : forn };
}

/* ---------- ecrã ---------- */
function cmpMontar() {
  if (cmpMontado) return; cmpMontado = true;
  $('#cmp').innerHTML =
    '<div class="card" style="margin-top:0"><div class="big">🛒 Compras</div><div class="muted">Sugestão de encomenda aos fornecedores semanais, por loja. Os dados ficam só neste aparelho.</div>' +
    '<div id="cmp-estado" style="margin:8px 0"></div>' +
    '<label class="sec" style="display:block;text-align:center;padding:12px;border-radius:8px;background:#e3e7ee;cursor:pointer;font-size:16px">📂 Carregar ficheiros do ERP<input type="file" id="cmp-file" accept=".csv,.txt" multiple hidden></label>' +
    '<details style="margin-top:8px"><summary class="muted">Como tirar os ficheiros do ERP (consultas)</summary><p class="muted">No Eticadata: Editor de Consultas → Nova → Tipo «Consulta» → separador «Query SQL» → cola a consulta → Validar → Gravar → Pré-visualizar → exportar para CSV. Depois carrega aqui os ficheiros (podes escolher os 3 de uma vez).</p>' +
    CMP_SQL.map((q, i) => '<div style="margin:8px 0"><b>' + esc(q[0]) + '</b> <button class="sec cmp-cp" data-i="' + i + '" style="padding:4px 10px;font-size:13px">Copiar</button><pre style="white-space:pre-wrap;font-size:11px;background:#f4f4f4;padding:6px;border-radius:6px;max-height:120px;overflow:auto">' + esc(q[1]) + '</pre></div>').join('') + '</details></div>' +
    '<div class="card" id="cmp-form" hidden>' +
    '<label>Fornecedor</label><select id="cmp-forn"></select>' +
    '<label>Loja</label><select id="cmp-arm">' + CMP_ARMS.map(a => '<option value="' + a[0] + '">' + a[0] + ' · ' + a[1] + '</option>').join('') + '</select>' +
    '<div class="row"><div><label>Entrega desta encomenda</label><input type="date" id="cmp-e1" class="cmp-dt"></div><div><label>Entrega seguinte</label><input type="date" id="cmp-e2" class="cmp-dt"></div></div>' +
    '<div class="muted" id="cmp-padrao" style="font-size:13px"></div>' +
    '<button class="pri" id="cmp-calc" style="width:100%;margin-top:8px;font-size:18px;padding:14px">Calcular sugestão</button></div>' +
    '<div id="cmp-res"></div>';
  $('#cmp-file').addEventListener('change', e => { cmpCarregarFicheiros([...e.target.files]); e.target.value = ''; });
  $('#cmp').addEventListener('click', cmpClique);
  $('#cmp').addEventListener('change', cmpMudou);
  $('#cmp-forn').addEventListener('change', cmpDatasPadrao);
  $('#cmp-arm').addEventListener('change', cmpDatasPadrao);
  $('#cmp-calc').addEventListener('click', () => {
    const e1 = cmpData($('#cmp-e1').value), e2 = cmpData($('#cmp-e2').value);
    if (isNaN(e1) || isNaN(e2) || e2 <= e1) { toast('Confirma as datas: a entrega seguinte tem de ser depois desta.', 4000); return; }
    $('#loading').style.display = 'flex';
    setTimeout(() => { try { cmpRes = cmpCalcular($('#cmp-forn').value, $('#cmp-arm').value, e1, e2); cmpFiltro = 'enc'; cmpRender(); $('#cmp-res').scrollIntoView({ block: 'start' }); } finally { $('#loading').style.display = 'none'; } }, 30);
  });
}
async function cmpAbrir() {
  cmpMontar();
  if (!cmpCarregado) {
    cmpCarregado = true;
    try { cmpD = (await kvGet('cmp_dados')) || null; cmpFixo = (await kvGet('cmp_fixo')) || {}; cmpEnc = (await kvGet('cmp_enc')) || {}; } catch (e) { }
    if (!cmpD) cmpD = { docs: [], lin: [], vend: {}, info: {} };
  }
  cmpRenderEstado(); cmpPreencherFornecedores();
}
function cmpRenderEstado() {
  const i = cmpD.info, l = (k, t) => i[k] ? '✔ ' + t + ': ' + i[k].n.toLocaleString('pt-PT') + ' linhas, carregado a ' + cmpFmt(cmpData(cmpIso(i[k].t))) : '✖ ' + t + ': falta carregar';
  const v = i.vend ? ' (semanas de ' + cmpFmt(CMP_BASE + i.vend.w0 * 7 * CMP_DIA) + ' a ' + cmpFmt(CMP_BASE + i.vend.w1 * 7 * CMP_DIA) + ')' : '';
  const velha = i.vend && cmpHoje() - (CMP_BASE + i.vend.w1 * 7 * CMP_DIA) > 21 * CMP_DIA;
  $('#cmp-estado').innerHTML = '<div style="font-size:14px">' + esc(l('docs', 'Documentos de fornecedor')) + '<br>' + esc(l('lin', 'Linhas de compra')) + '<br>' + esc(l('vend', 'Vendas por semana') + v) + '</div>' +
    (velha ? '<div class="warn">As vendas mais recentes têm mais de 3 semanas. Tira a consulta 3 do último mês e carrega-a.</div>' : '') +
    (!artigos.length ? '<div class="warn">Falta a lista de artigos (stock): atualiza-a em «Mais».</div>' : '');
  $('#cmp-form').hidden = !(i.docs && i.lin && i.vend);
}
function cmpPreencherFornecedores() {
  if (!cmpD || !cmpD.info.docs || !cmpD.info.lin) return;
  const ix = cmpIndexar(), sel = $('#cmp-forn'), atual = sel.value;
  const sem = ix.semanais.map(f => ix.forn[f]).sort((a, b) => b.valor - a.valor || b.n - a.n);
  sel.innerHTML = sem.map(x => '<option value="' + esc(x.f) + '">' + esc(x.nome) + '</option>').join('') || '<option value="">(nenhum fornecedor semanal encontrado)</option>';
  if (atual && sem.some(x => x.f === atual)) sel.value = atual;
  cmpDatasPadrao();
}
// datas propostas: próximo dia habitual de entrega (a partir de amanhã) e a seguinte pelo intervalo habitual
function cmpDatasPadrao() {
  const ix = cmpIndexar(), x = ix.forn[$('#cmp-forn').value]; if (!x) return;
  const secs = CMP_SECS[$('#cmp-arm').value].map(s => x.secs[s]).filter(Boolean);
  const dias = [0, 0, 0, 0, 0, 0, 0]; secs.forEach(s => s.dias.forEach((n, i) => dias[i] += n));
  const med = Math.round(cmpMediana(secs.map(s => s.med))) || 7, hoje = cmpHoje();
  const melhor = dias.indexOf(Math.max(...dias));
  let e1 = hoje + CMP_DIA; while (new Date(e1).getUTCDay() !== melhor) e1 += CMP_DIA;
  const e2 = e1 + Math.max(med, 1) * CMP_DIA;
  $('#cmp-e1').value = cmpIso(e1); $('#cmp-e2').value = cmpIso(e2);
  const nd = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  $('#cmp-padrao').textContent = secs.length ? 'Costuma entregar nesta loja à ' + nd[melhor] + ', de ' + med + ' em ' + med + ' dias. Última entrega: ' + cmpFmt(Math.max(...secs.map(s => s.ult))) + '.' : 'Este fornecedor não costuma entregar nesta loja.';
}
const cmpChave = () => cmpRes.forn + '|' + cmpRes.arm;
function cmpQtd(l) { const e = cmpEnc[cmpChave()]; return e && e.e1 === cmpRes.e1 && e.q && l.art in e.q ? e.q[l.art] : l.sug; }
function cmpRender() {
  const r = cmpRes; if (!r) { $('#cmp-res').innerHTML = ''; return; }
  const cont = { enc: 0, todos: 0, outro: 0, semv: 0 }; let total = 0, nEnc = 0;
  for (const l of r.linhas) { cont[l.cat]++; const q = cmpQtd(l); if (q > 0) { total += q * l.custo; nEnc++; } }
  const arm = CMP_ARMS.find(a => a[0] === r.arm)[1];
  const filtros = [['enc', 'A encomendar', nEnc], ['todos', 'Todos', r.linhas.filter(l => l.cat === 'enc' || l.cat === 'todos').length], ['outro', 'Mais barato noutro', cont.outro], ['semv', 'Sem vendas', cont.semv]];
  const vis = r.linhas.filter(l => cmpFiltro === 'enc' ? cmpQtd(l) > 0 && l.cat !== 'outro' : cmpFiltro === 'todos' ? l.cat === 'enc' || l.cat === 'todos' : l.cat === cmpFiltro);
  $('#cmp-res').innerHTML =
    '<div class="card" style="position:sticky;top:0;z-index:5"><b>' + esc(r.nome) + ' · ' + esc(arm) + '</b><div class="muted" style="font-size:13px">Entrega ' + cmpFmt(r.e1) + ' · tem de durar até ' + cmpFmt(r.e2) + '</div>' +
    '<div style="font-size:20px;font-weight:bold;margin-top:4px">' + nEnc + ' artigos · ' + esc(eur(total)) + ' <span class="muted" style="font-size:13px">sem IVA</span></div>' +
    '<div class="row" style="margin-top:8px">' + filtros.map(f => '<button class="' + (cmpFiltro === f[0] ? 'pri' : 'sec') + ' cmp-filtro" data-f="' + f[0] + '" style="padding:8px 6px;font-size:13px">' + f[1] + ' (' + f[2] + ')</button>').join('') + '</div>' +
    '<div class="row" style="margin-top:8px"><button class="sec" id="cmp-csv" style="font-size:14px">⬇️ Transferir (CSV)</button><button class="red" id="cmp-repor" style="font-size:14px">Repor sugestões</button></div></div>' +
    (vis.length ? vis.map(cmpItem).join('') : '<div class="vazio"><b>Nada nesta lista.</b></div>');
}
function cmpItem(l) {
  const q = cmpQtd(l), ix = cmpIdx;
  const info = 'Stock ' + cmpQ(l.stk) + (l.stk !== l.stkErp ? ' (ERP aqui ' + cmpQ(l.stkErp) + ', outra loja ' + cmpQ(l.stkOutra) + ')' : '') + ' · média 8 sem. ' + cmpQ(l.media8) + ' · previsão ' + cmpQ(l.prev) + ' · cx ' + l.cx;
  const outro = l.cat === 'outro';
  const fixar = l.fixo === cmpRes.forn ? '<button class="sec cmp-fix" data-a="' + esc(l.art) + '" data-f="" style="padding:4px 8px;font-size:12px">📌 Tirar fixação</button>'
    : '<button class="sec cmp-fix" data-a="' + esc(l.art) + '" data-f="' + esc(cmpRes.forn) + '" style="padding:4px 8px;font-size:12px">📌 Fixar neste fornecedor</button>';
  return '<div class="item" style="align-items:flex-start' + (l.cat === 'semv' || outro ? ';background:#f4f4f4' : '') + '"><div class="t"><b style="white-space:normal">' + esc(l.desc) + '</b>' +
    '<span class="muted cods">' + esc(l.art) + ' · ' + esc(cmpEur(l.custo)) + '</span><span class="muted" style="display:block;font-size:12px">' + esc(info) + '</span>' +
    (l.notas.length ? '<span style="display:block;font-size:12px;color:#8a5a00">' + l.notas.map(esc).join('<br>') + '</span>' : '') + '<div style="margin-top:4px">' + fixar + '</div></div>' +
    '<div style="width:78px;text-align:right">' + (outro ? '<span class="muted" style="font-size:12px">noutro fornecedor</span>' :
      '<input type="text" inputmode="decimal" class="cmp-q" data-a="' + esc(l.art) + '" value="' + esc(String(q).replace('.', ',')) + '" style="width:70px;text-align:right;font-size:18px;padding:8px;margin:0' + (q > 0 ? ';background:var(--am)' : '') + '">' +
      '<div class="muted" style="font-size:11px">' + (l.sug !== q ? 'sug. ' + esc(String(l.sug)) : '&nbsp;') + '</div>') + '</div></div>';
}
async function cmpClique(e) {
  const b = e.target.closest('button'); if (!b) return;
  if (b.classList.contains('cmp-cp')) {
    const t = CMP_SQL[+b.dataset.i][1];
    try { await navigator.clipboard.writeText(t); toast('✔ Consulta copiada'); } catch (err) { toast('Não consegui copiar: seleciona o texto e copia à mão.', 4000); }
  } else if (b.classList.contains('cmp-filtro')) { cmpFiltro = b.dataset.f; cmpRender(); }
  else if (b.classList.contains('cmp-fix')) {
    const a = b.dataset.a; if (b.dataset.f) cmpFixo[a] = b.dataset.f; else delete cmpFixo[a];
    await kvSet('cmp_fixo', cmpFixo);
    cmpRes = cmpCalcular(cmpRes.forn, cmpRes.arm, cmpRes.e1, cmpRes.e2); cmpRender();
    toast(b.dataset.f ? '📌 Fixado: a app deixa de trocar este artigo de fornecedor.' : 'Fixação tirada.');
  } else if (b.id === 'cmp-repor') {
    if (!await dlg('Repor as quantidades sugeridas? As alterações que fizeste nesta encomenda perdem-se.')) return;
    delete cmpEnc[cmpChave()]; await kvSet('cmp_enc', cmpEnc); cmpRender();
  } else if (b.id === 'cmp-csv') {
    const r = cmpRes, arm = CMP_ARMS.find(a => a[0] === r.arm)[1];
    const linhas = r.linhas.filter(l => l.cat !== 'outro' && cmpQtd(l) > 0);
    if (!linhas.length) { toast('Não há nada para encomendar.'); return; }
    const csv = ['Código;Descrição;Quantidade;Custo unitário;Valor'].concat(linhas.map(l => { const q = cmpQtd(l); return [l.art, '"' + l.desc.replace(/"/g, '""') + '"', String(q).replace('.', ','), l.custo.toFixed(3).replace('.', ','), (q * l.custo).toFixed(2).replace('.', ',')].join(';'); })).join('\r\n');
    transferir('﻿' + csv, 'Encomenda_' + r.nome.replace(/[^A-Za-z0-9]+/g, '_').slice(0, 20) + '_' + arm + '_' + cmpIso(r.e1) + '.csv');
  }
}
async function cmpMudou(e) {
  const i = e.target; if (!i.classList || !i.classList.contains('cmp-q')) return;
  const v = cmpNum(i.value), k = cmpChave();
  const e1 = cmpEnc[k] && cmpEnc[k].e1 === cmpRes.e1 ? cmpEnc[k] : (cmpEnc[k] = { e1: cmpRes.e1, q: {} });
  e1.q[i.dataset.a] = v < 0 ? 0 : v; e1.t = Date.now();
  await kvSet('cmp_enc', cmpEnc);
  const y = window.scrollY; cmpRender(); window.scrollTo(0, y);
}
