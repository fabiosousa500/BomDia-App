/* ================= Acessos (v48) =================
   - A lista de artigos é publicada TRANCADA (artigos.enc): só abre com a chave da lista.
   - Cada telemóvel entra com um código de acesso dado pelo Fábio:
       dono      → tudo, cria códigos, publica a lista, define o código do POS
       confiança → tudo, para sempre (tem a chave da lista)
       temporário→ só os ecrãs escolhidos, até à hora marcada (no máximo 1 dia); depois a lista é apagada do telemóvel
   - Os códigos são assinados pelo telemóvel do dono (ninguém os consegue alterar).
   - v53: quem tem Confiança também dá acessos (códigos BD2 em cadeia até ao dono); registo dos acessos no dono;
     só o dono retira acessos (os retirados seguem na lista e o telemóvel retirado sai da app).
   - O POS de emergência pede sempre o código do POS (só o Fábio sabe); a lista atualiza-se sem ele.
   Nada disto vai para nenhum servidor: tudo é feito no próprio telemóvel. */
'use strict';
const AC_PUB = { kty: 'EC', crv: 'P-256', x: 'NtGJV99zJqySbq4M5J-pZ5n88TghaI9sQhKHuWbr8hk', y: 'PLRXTF9q7tSGQZLVX6K8qIafaeOM5FvwZPYnchmk8p4' };
const AC_PERMS = [['precos', 'Preços (e stock)'], ['inv', 'Contagem (guias e inventários)'], ['fat', 'Faturas'], ['etq', 'Etiquetas e folhas de preços'], ['cmp', 'Compras (custos e vendas)'], ['pos', 'POS de emergência']];
const AC_REPO = 'fabiosousa500/BomDia-App', AC_RAMO = 'lista';
const AC_MAX = 24 * 3600e3;   // códigos temporários: no máximo 1 dia
const AC_LISTA = ['artigos', 'artigosData', 'listaHash', 'listaMudou', 'listaPub', 'listaId', 'listaDK', 'posPin', 'posPinNovo'];
const AC_DADOS = AC_LISTA.concat(['cmp_dados', 'cmp_fixo', 'cmp_enc']);   // dados das Compras (custos e vendas)
let acesso = null;
const acTeste = (typeof window !== 'undefined' && window.__acessoTeste) || null;   // só nos testes automáticos (lista sem chave)

/* ---- utilitários ---- */
const acS = () => crypto.subtle;
const acEnc = new TextEncoder(), acDec = new TextDecoder();
function acB64s(b) { b = new Uint8Array(b); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }
function acB64(b) { return acB64s(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function acUnB64(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; }
const acRand = n => crypto.getRandomValues(new Uint8Array(n));
const acDia = t => new Date(t).toISOString().slice(0, 10);   // dia em UTC (igual em todos os telemóveis)
async function acGzip(bytes, des) {
  const cs = des ? new DecompressionStream('gzip') : new CompressionStream('gzip');
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(cs)).arrayBuffer());
}
async function acAes(raw) { return acS().importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); }
async function acCifra(raw, dados) { const iv = acRand(12); return { iv: acB64(iv), c: acB64(await acS().encrypt({ name: 'AES-GCM', iv }, await acAes(raw), dados)) }; }
async function acDecifra(raw, o) { return new Uint8Array(await acS().decrypt({ name: 'AES-GCM', iv: acUnB64(o.iv) }, await acAes(raw), acUnB64(o.c))); }
async function acChaveDia(k, dia) {   // chave que só abre as listas publicadas nesse dia (para os códigos temporários)
  const h = await acS().importKey('raw', acUnB64(k), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await acS().sign('HMAC', h, acEnc.encode('dia:' + dia)));
}

/* ---- código do POS (guardado só como «impressão digital», nunca o número) ---- */
async function acPinHash(pin, s) {
  s = s || acB64(acRand(16));
  const k = await acS().importKey('raw', acEnc.encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
  const h = await acS().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: acUnB64(s), iterations: 150000 }, k, 256);
  return { s, i: 150000, h: acB64(h) };
}
async function acPinCerto(pin) {
  const p = await kvGet('posPinNovo') || await kvGet('posPin');
  if (!p || !p.h) return null;
  return (await acPinHash(pin, p.s)).h === p.h;
}

/* ---- códigos de acesso ---- */
async function acPubKey() { return acS().importKey('jwk', window.__acPubTeste || AC_PUB, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']); }
async function acAssinar(dados) {
  if (!acesso || acesso.t !== 'dono') throw new Error('só o telemóvel do dono cria códigos');
  const sk = await acS().importKey('jwk', Object.assign({}, acesso.sk, { key_ops: ['sign'] }), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const p = acB64(acEnc.encode(JSON.stringify(dados)));
  return 'BD1.' + p + '.' + acB64(await acS().sign({ name: 'ECDSA', hash: 'SHA-256' }, sk, acEnc.encode(p)));
}
// lê um código (ou a mensagem inteira com o link) e devolve o acesso, ou lança um erro com a explicação
async function acLerCodigo(txt) {
  const m = String(txt || '').match(/BD(?:1D?|2)\.[A-Za-z0-9_\-]+(\.[A-Za-z0-9_\-]+)?/);
  if (!m) throw new Error('Não encontrei nenhum código. Copia a mensagem toda que o Fábio te mandou.');
  const cod = m[0], pt = cod.split('.');
  let d;
  try { d = JSON.parse(acDec.decode(acUnB64(pt[1]))); } catch (e) { throw new Error('O código está incompleto. Copia a mensagem toda outra vez.'); }
  if (pt[0] === 'BD1D') {   // código do dono: traz a chave de assinar; confirma que é a certa
    const sk = await acS().importKey('jwk', Object.assign({}, d.sk, { key_ops: ['sign'] }), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    const t = acEnc.encode('teste'), sig = await acS().sign({ name: 'ECDSA', hash: 'SHA-256' }, sk, t);
    if (!await acS().verify({ name: 'ECDSA', hash: 'SHA-256' }, await acPubKey(), sig, t)) throw new Error('Este código de dono não é válido.');
    return { t: 'dono', id: 'dono', n: d.n || 'Fábio', k: d.k, sk: d.sk, c: Date.now() };
  }
  if (pt[0] === 'BD2') return acLerBD2(pt, d);
  if (pt.length !== 3 || !await acS().verify({ name: 'ECDSA', hash: 'SHA-256' }, await acPubKey(), acUnB64(pt[2]), acEnc.encode(pt[1])))
    throw new Error('Este código não é válido (pode ter sido alterado). Pede um código novo ao Fábio.');
  if (d.t === 'conf' && d.k) return { t: 'conf', n: d.n, k: d.k, c: d.c, antigo: true };
  if (d.t === 'temp') {
    if (!(d.e > Date.now())) throw new Error('Este código já acabou (' + acHora(d.e) + '). Pede um código novo ao Fábio.');
    if (d.e - d.c > AC_MAX + 6e5) throw new Error('Este código não é válido.');
    return { t: 'temp', n: d.n, p: d.p || [], e: d.e, c: d.c, dk: d.dk || null, kd: d.kd || {}, antigo: true };
  }
  throw new Error('Este código não é válido.');
}
// link aberto com a app já aberta (só muda o #): entra na mesma
if (typeof window !== 'undefined') window.addEventListener('hashchange', () => {
  const hs = decodeURIComponent(location.hash || '');
  if (!acTeste && /BD2R\./.test(hs)) { history.replaceState(null, '', location.pathname + location.search); acAbrirRegisto(hs).then(msg => { if (typeof toast === 'function') toast(msg, 6000); else alert(msg); }); return; }
  if (!acTeste && /BD(?:1D?|2)\./.test(hs)) { history.replaceState(null, '', location.pathname + location.search); acEntrar(hs).catch(e => acBloquear(e.message)); }
});
function acHora(t) { return new Date(t).toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
/* ---- códigos BD2 (v53): cada código leva número, quem o deu e a cadeia de certificados até ao dono ----
   certificado = { d: base64({id, n, x, y, de}), s: assinatura de quem o emitiu }
   código = 'BD2.' + base64(dados) + '.' + assinatura da chave de quem deu (dono ou Confiança) */
const acId = () => acB64(acRand(9));
const acCert = c => JSON.parse(acDec.decode(acUnB64(c.d)));
async function acImpPub(x, y) { return acS().importKey('jwk', { kty: 'EC', crv: 'P-256', x, y }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']); }
async function acImpPriv(j) { return acS().importKey('jwk', { kty: 'EC', crv: 'P-256', x: j.x, y: j.y, d: j.d, key_ops: ['sign'] }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']); }
async function acSig(key, txt) { return acB64(await acS().sign({ name: 'ECDSA', hash: 'SHA-256' }, key, acEnc.encode(txt))); }
async function acVer(key, sig, txt) { try { return await acS().verify({ name: 'ECDSA', hash: 'SHA-256' }, key, acUnB64(sig), acEnc.encode(txt)); } catch (e) { return false; } }
async function acRevogado(a) { const rv = (await kvGet('acRev')) || []; return acCadeiaIds(a || acesso).some(id => id !== 'dono' && rv.includes(id)); }
function acPodeDar() { return acValido() && (acesso.t === 'dono' || (acesso.t === 'conf' && !!acesso.sk && !!acesso.me)); }
function acCadeiaIds(a) { a = a || acesso; if (!a) return []; return (a.ch || []).map(c => acCert(c).id).concat(a.id ? [a.id] : []); }
async function acCriarCodigo(o) {   // o: { n, t:'conf'|'temp', p:[...], e } — dono ou Confiança
  if (!acPodeDar()) throw new Error(acesso && acesso.t === 'conf' ? 'este acesso é antigo e não dá acessos: pede um código novo ao Fábio' : 'este acesso não dá acessos');
  const minha = await acImpPriv(acesso.sk), c = Date.now(), id = acId();
  const base = { v: 2, id, t: o.t, n: o.n, c, de: acesso.id, dn: acesso.n, ch: acesso.t === 'dono' ? [] : acesso.ch.concat([acesso.me]) };
  if (o.t === 'conf') {
    const kp = await acS().generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']), j = await acS().exportKey('jwk', kp.privateKey);
    const cd = acB64(acEnc.encode(JSON.stringify({ id, n: o.n, x: j.x, y: j.y, de: acesso.id })));
    Object.assign(base, { k: acesso.k, sk: { x: j.x, y: j.y, d: j.d }, me: { d: cd, s: await acSig(minha, cd) } });
  } else {
    const e = Math.min(o.e, c + AC_MAX), kd = {};
    for (const dia of new Set([acDia(c), acDia((c + e) / 2), acDia(e)])) kd[dia] = acB64(await acChaveDia(acesso.k, dia));
    const ld = await kvGet('listaDK');
    Object.assign(base, { p: o.p, e, dk: ld ? [ld.id, ld.dk] : null, kd });
  }
  const p = acB64(acEnc.encode(JSON.stringify(base)));
  const cod = 'BD2.' + p + '.' + await acSig(minha, p);
  // registo: no dono vai para «Acessos dados»; em Confiança para «Acessos que dei» + link para o Fábio
  const ent = { id, n: o.n, t: o.t, p: base.p || null, e: base.e || null, c, de: acesso.id, dn: acesso.n };
  acCriarCodigo.ultimoRegisto = null;
  if (acesso.t === 'dono') await acJuntarRegisto(ent);
  else {
    const dei = (await kvGet('acDei')) || []; dei.push(ent); await kvSet('acDei', dei);
    const rp = acB64(acEnc.encode(JSON.stringify({ e: ent, ch: acesso.ch.concat([acesso.me]) })));
    acCriarCodigo.ultimoRegisto = acLink('').replace('#acesso=', '#registo=') + 'BD2R.' + rp + '.' + await acSig(minha, rp);
  }
  return cod;
}
// verifica uma cadeia de certificados a partir da chave de dono; devolve { key, ultimo } (chave e id do último)
async function acVerCadeia(ch) {
  let key = await acPubKey(), ant = 'dono';
  for (const c of ch || []) {
    if (!c || !await acVer(key, c.s, c.d)) return null;
    let cd; try { cd = acCert(c); } catch (e) { return null; }
    if (cd.de !== ant) return null;
    key = await acImpPub(cd.x, cd.y); ant = cd.id;
  }
  return { key, ultimo: ant };
}
/* ---- registo dos acessos (só o dono): kv «acReg» = { id: {id, n, t, p, e, c, de, dn, r?} } ---- */
async function acJuntarRegisto(ent) {
  const g = (await kvGet('acReg')) || {};
  if (g[ent.id]) return false;
  g[ent.id] = ent; await kvSet('acReg', g); return true;
}
async function acRetirar(id) {
  if (!acesso || acesso.t !== 'dono') throw new Error('só o dono retira acessos');
  const g = (await kvGet('acReg')) || {};
  if (!g[id]) g[id] = { id, n: '?', c: Date.now() };
  g[id].r = Date.now(); await kvSet('acReg', g);
}
// link «#registo=» que uma pessoa de Confiança manda ao Fábio; devolve a mensagem para mostrar
async function acAbrirRegisto(txt) {
  const m = String(txt || '').match(/BD2R\.([A-Za-z0-9_\-]+)\.([A-Za-z0-9_\-]+)/);
  const mal = 'Este link de registo não é válido.';
  if (!m) return mal;
  let d; try { d = JSON.parse(acDec.decode(acUnB64(m[1]))); } catch (e) { return mal; }
  const v = d && d.e && await acVerCadeia(d.ch);
  if (!v || d.e.de !== v.ultimo || !await acVer(v.key, m[2], m[1])) return mal;
  const x = d.e, curto = v => typeof v === 'string' ? v.slice(0, 80) : null;
  if (typeof x.id !== 'string' || !/^[A-Za-z0-9_-]{12}$/.test(x.id) || (x.t !== 'conf' && x.t !== 'temp')) return mal;
  const ent = { id: x.id, n: curto(x.n) || '?', t: x.t, p: Array.isArray(x.p) ? x.p.filter(q => typeof q === 'string').slice(0, 10) : null,
    e: typeof x.e === 'number' ? x.e : null, c: typeof x.c === 'number' ? x.c : Date.now(), de: x.de, dn: curto(x.dn) };   // nunca «r»: só o dono retira
  if (!acesso || acesso.t !== 'dono') return 'Este link é para o telemóvel do Fábio (registo dos acessos).';
  const novo = await acJuntarRegisto(ent);
  return novo ? '✔ Acesso de ' + ent.n + ' (dado por ' + (ent.dn || '?') + ') juntado aos Acessos dados.' : 'Este acesso (' + ent.n + ') já estava nos Acessos dados.';
}
// chave do registo dentro da lista: só quem tem a chave de dono a consegue fazer
async function acChaveRegisto() { return new Uint8Array(await acS().digest('SHA-256', acEnc.encode('bomdia-registo:' + acesso.sk.d))); }
async function acLerBD2(pt, d) {
  const mal = () => new Error('Este código não é válido (pode ter sido alterado). Pede um código novo ao Fábio.');
  if (pt.length !== 3 || d.v !== 2 || !d.id || !Array.isArray(d.ch)) throw mal();
  const v = await acVerCadeia(d.ch); if (!v) throw mal();
  const key = v.key;
  if (d.de !== v.ultimo || !await acVer(key, pt[2], pt[1])) throw mal();
  const comum = { n: d.n, c: d.c, id: d.id, de: d.de, dn: d.dn, ch: d.ch };
  if (d.t === 'conf') {
    if (!d.k || !d.sk || !d.me || !await acVer(key, d.me.s, d.me.d)) throw mal();
    const me = acCert(d.me); if (me.id !== d.id || me.x !== d.sk.x || me.y !== d.sk.y || me.de !== d.de) throw mal();
    return Object.assign({ t: 'conf', k: d.k, sk: d.sk, me: d.me }, comum);
  }
  if (d.t === 'temp') {
    if (!(d.e > Date.now())) throw new Error('Este código já acabou (' + acHora(d.e) + '). Pede um código novo ao Fábio.');
    if (d.e - d.c > AC_MAX + 6e5) throw mal();
    return Object.assign({ t: 'temp', p: d.p || [], e: d.e, dk: d.dk || null, kd: d.kd || {} }, comum);
  }
  throw mal();
}
function acLink(cod) { return location.origin + location.pathname.replace(/[^/]*$/, '') + '#acesso=' + cod; }

/* ---- estado deste telemóvel ---- */
function acValido(a) { a = a || acesso; return !!a && (a.t !== 'temp' || Date.now() < a.e); }
function acPode(p) { if (!acValido()) return false; return acesso.t !== 'temp' || acesso.p.includes(p); }
async function acApagarDados(soLista) { for (const k of (soLista ? AC_LISTA : AC_DADOS)) { try { await kvDel(k); } catch (e) { } } }
async function acSair(msg) {
  try { if (acesso && acesso.t === 'temp') localStorage.setItem('acUltimo', JSON.stringify({ n: acesso.n, p: acesso.p, e: acesso.e })); } catch (e) { }
  await acApagarDados(); try { await kvDel('acesso'); } catch (e) { }
  acesso = null; try { sessionStorage.removeItem('posOk'); } catch (e) { }
  acBloquear(msg || '');
}
// arranque: lê o código do link (#acesso=...), confirma o acesso guardado; devolve true se pode continuar
async function acIniciar() {
  if (acTeste) { acesso = acTeste; return true; }
  const hs = decodeURIComponent(location.hash || '');
  if (/BD(?:1D?|2)\./.test(hs)) {
    history.replaceState(null, '', location.pathname + location.search);   // tira o código da barra de endereço
    try { await acEntrar(hs, true); return false; } catch (e) { acBloquear(e.message); return false; }
  }
  try { acesso = await kvGet('acesso'); } catch (e) { acesso = null; }
  if (acesso && acesso.t === 'dono' && acesso.id !== 'dono') { acesso.id = 'dono'; await kvSet('acesso', acesso); }   // dono vindo da v52
  if (/BD2R\./.test(hs)) { history.replaceState(null, '', location.pathname + location.search); const msg = await acAbrirRegisto(hs); setTimeout(() => { if (typeof toast === 'function') toast(msg, 6000); else alert(msg); }, 800); }
  if (!acesso) { await acApagarDados(true); acBloquear(''); return false; }
  if (!acValido()) { await acSair('O teu acesso terminou em ' + acHora(acesso.e) + '. Pede um código novo ao Fábio.'); return false; }
  if (acesso.t === 'temp') {   // fecha sozinho à hora marcada
    setInterval(() => { if (acesso && !acValido()) acSair('O teu acesso terminou. Pede um código novo ao Fábio.'); else acAvisoFim(); }, 20000);
    setTimeout(acAvisoFim, 1500);
    document.addEventListener('visibilitychange', () => { if (acesso && !acValido()) acSair('O teu acesso terminou. Pede um código novo ao Fábio.'); });
  }
  return true;
}
async function acEntrar(txt, recarregar) {
  const novo = await acLerCodigo(txt);
  if (novo.t !== 'dono' && await acRevogado(novo)) throw new Error('Este acesso foi retirado. Fala com o Fábio.');
  const ant = await kvGet('acesso');
  // quem muda de acesso (ou entra pela 1.ª vez) começa com a lista limpa
  if (novo.t === 'temp' || (ant && (ant.t !== novo.t || ant.k !== novo.k))) await acApagarDados();
  else if (!ant) await acApagarDados(true);
  await kvSet('acesso', novo); acesso = novo;
  try { sessionStorage.removeItem('posOk'); } catch (e) { }
  if (recarregar !== false) location.reload();
  return novo;
}
const acEsc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function acDescricao(a) {
  a = a || acesso; if (!a) return 'Sem acesso';
  if (a.t === 'dono') return '👑 Dono (' + acEsc(a.n || 'Fábio') + ')';
  if (a.t === 'conf') return '🤝 Confiança: ' + acEsc(a.n) + ' (acesso total, sem prazo)' + (a.dn ? '<br><small>Dado por ' + acEsc(a.dn) + '</small>' : '') + ((a.antigo || !a.sk) ? '<br><small>Acesso antigo: para dares acessos, pede um código novo ao Fábio.</small>' : '');
  return '⏱ Temporário: ' + acEsc(a.n) + ' — até ' + acHora(a.e) + '<br><small>Pode usar: ' + (AC_PERMS.filter(p => a.p.includes(p[0])).map(p => p[1]).join(', ') || 'nada') + '</small>';
}

/* ---- ecrã de entrada (bloqueio) ---- */
function acBloquear(msg) {
  let el = document.getElementById('ac-bloq');
  if (!el) {
    const st = document.createElement('style');
    st.textContent = '#ac-bloq{position:fixed;inset:0;z-index:200;background:#000;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:safe center;padding:24px;font-family:Arial,sans-serif;text-align:center;overflow:auto}' +
      '#ac-bloq img{height:64px;margin-bottom:14px}#ac-bloq h2{color:#FEC400;margin:0 0 8px;font-size:22px}#ac-bloq p{margin:6px 0;max-width:420px;line-height:1.4}' +
      '#ac-bloq textarea{width:100%;max-width:420px;height:90px;font-size:15px;border-radius:10px;border:0;padding:10px;margin:12px 0 8px;box-sizing:border-box}' +
      '#ac-bloq button{width:100%;max-width:420px;background:#FEC400;color:#000;font-weight:bold;font-size:18px;border:0;border-radius:10px;padding:14px;cursor:pointer}' +
      '#ac-bloq button.wa{background:#1b1b1b;color:#FEC400;border:2px solid #FEC400;margin-top:12px;font-size:16px}' +
      '#ac-bloq input[type=text]{width:100%;max-width:420px;font-size:16px;border-radius:10px;border:0;padding:10px;box-sizing:border-box}' +
      '#ac-form{width:100%;max-width:420px;text-align:left}#ac-ps label{display:flex;gap:10px;align-items:center;margin:6px 0;font-size:15px;color:#fff}#ac-bloq>*{flex-shrink:0}#ac-ps input{width:20px;height:20px}' +
      '#ac-bloq .er{background:#c62828;color:#fff;border-radius:10px;padding:10px 12px;font-weight:bold;max-width:420px}#ac-bloq small{color:#bbb}';
    document.head.appendChild(st);
    el = document.createElement('div'); el.id = 'ac-bloq';
    el.innerHTML = '<img src="logo.png" alt="Bom Dia São Jorge"><h2>🔒 Precisa de código de acesso</h2>' +
      '<p>Esta app é só para a equipa da Bom Dia. Pede um código ao Fábio.</p><p class="er" id="ac-msg" hidden></p>' +
      '<p><small>Toca no link que recebeste, ou cola aqui a mensagem toda:</small></p>' +
      '<textarea id="ac-cod" placeholder="Cola aqui o código" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea>' +
      '<button id="ac-ok">Entrar</button>' +
      '<button id="ac-pedir" class="wa">📱 Pedir acesso ao Fábio por WhatsApp</button>' +
      '<div id="ac-form" hidden><p><small>O teu nome</small></p><input type="text" id="ac-nome" autocomplete="off" placeholder="ex.: João">' +
      '<p><small>Preciso de</small></p><div id="ac-ps">' + AC_PERMS.map(p => '<label><input type="checkbox" value="' + p[0] + '">' + p[1] + '</label>').join('') + '</div>' +
      '<p><small>Quando / quanto tempo (opcional)</small></p><input type="text" id="ac-nota" autocomplete="off" placeholder="ex.: hoje à tarde, para o inventário">' +
      '<button id="ac-env" class="wa">Abrir o WhatsApp</button></div>';
    document.body.appendChild(el);
    el.querySelector('#ac-pedir').onclick = () => {
      const f = el.querySelector('#ac-form'); f.hidden = !f.hidden;
      let u = null; try { u = JSON.parse(localStorage.getItem('acUltimo') || 'null'); } catch (e) { }
      if (u) { el.querySelector('#ac-nome').value = el.querySelector('#ac-nome').value || u.n || ''; el.querySelectorAll('#ac-ps input').forEach(i => { if (u.p && u.p.includes(i.value)) i.checked = true; }); }
      if (!f.hidden) el.querySelector('#ac-nome').focus();
    };
    el.querySelector('#ac-env').onclick = () => {
      const n = el.querySelector('#ac-nome').value.trim(), m = el.querySelector('#ac-msg');
      if (!n) { m.textContent = 'Escreve o teu nome.'; m.hidden = false; return; }
      const p = [...el.querySelectorAll('#ac-ps input:checked')].map(i => i.value);
      let u = null; try { u = JSON.parse(localStorage.getItem('acUltimo') || 'null'); } catch (e) { }
      acPedirWhatsApp({ n, p, nota: el.querySelector('#ac-nota').value.trim(), acabou: u && u.n === n ? u.e : null });
    };
    el.querySelector('#ac-ok').onclick = async () => {
      const m = el.querySelector('#ac-msg');
      try { await acEntrar(el.querySelector('#ac-cod').value); } catch (e) { m.textContent = e.message; m.hidden = false; }
    };
  }
  const m = el.querySelector('#ac-msg'); m.textContent = msg || ''; m.hidden = !msg;
  el.style.display = 'flex';
}

/* ---- pedir acesso ou mais tempo por WhatsApp (sem número: a pessoa escolhe o contacto do Fábio) ---- */
function acPedirWhatsApp(o) {
  const ps = AC_PERMS.filter(p => (o.p || []).includes(p[0])).map(p => p[1]);
  let t = 'Olá Fábio! Sou ' + o.n + '. ';
  if (o.acabou) t += 'O meu acesso à app Bom Dia ' + (o.acabou > Date.now() ? 'acaba' : 'acabou') + ' às ' + acHora(o.acabou) + '. Podes dar-me mais tempo?';
  else t += 'Preciso de acesso à app Bom Dia.';
  if (ps.length) t += '\nPara: ' + ps.join(', ') + '.';
  if (o.nota) t += '\n' + o.nota;
  t += '\nObrigado!';
  window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank');
  return t;
}
// acesso temporário: aviso nos últimos 30 minutos, com botão para pedir mais tempo
function acAvisoFim() {
  if (!acesso || acesso.t !== 'temp' || acesso.e - Date.now() > 30 * 6e4 || document.getElementById('ac-fim')) return;
  const d = document.createElement('div'); d.id = 'ac-fim';
  d.style.cssText = 'position:fixed;left:10px;right:10px;top:64px;z-index:120;background:#1b1b1b;color:#fff;border:2px solid #FEC400;border-radius:12px;padding:10px 12px;font:bold 15px Arial,sans-serif;display:flex;gap:8px;align-items:center;box-shadow:0 4px 14px #0005';
  d.innerHTML = '<span style="flex:1">⏱ O teu acesso acaba às ' + acHora(acesso.e) + '.</span><button id="ac-fim-p" style="background:#FEC400;color:#000;border:0;border-radius:8px;padding:8px 10px;font-weight:bold">Pedir mais tempo</button><button id="ac-fim-x" style="background:none;color:#fff;border:0;font-size:18px">✕</button>';
  document.body.appendChild(d);
  d.querySelector('#ac-fim-p').onclick = () => acPedirWhatsApp({ n: acesso.n, p: acesso.p, acabou: acesso.e });
  d.querySelector('#ac-fim-x').onclick = () => { d.style.display = 'none'; };
}

/* ---- lista trancada ---- */
// descarrega a lista; devolve { igual:true } se não mudou, ou { txt, id, pub }
async function acObterLista(url, igualA) {
  if (acTeste && acTeste.plano) {   // testes: lista sem chave
    const r = await fetch('artigos.csv', { cache: 'no-cache' }); if (!r.ok) throw new Error('HTTP ' + r.status);
    const txt = decodificarCSV(await r.arrayBuffer()); return { txt, id: hashTexto(txt), pub: null };
  }
  if (!acValido()) throw new Error('sem acesso');
  const r = await fetch(window.__listaUrlTeste || url, { cache: 'no-cache' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  let f; try { f = await r.json(); } catch (e) { throw new Error('ficheiro inválido'); }
  if (!f || f.v !== 1 || !f.c) throw new Error('ficheiro inválido');
  if (igualA && f.id === igualA) return { igual: true, id: f.id };
  let dk = null;
  if (acesso.k) dk = await acDecifra(acUnB64(acesso.k), f.wk).catch(() => null);
  else if (acesso.dk && acesso.dk[0] === f.id) dk = acUnB64(acesso.dk[1]);
  else if (acesso.kd && acesso.kd[f.data] && f.wd) dk = await acDecifra(acUnB64(acesso.kd[f.data]), f.wd).catch(() => null);
  if (!dk) throw new Error(acesso.t === 'temp' ? 'o teu código não abre esta lista nova; continua a usar a que tens' : 'a chave deste telemóvel não abre a lista (foi mudada?). Pede um código novo ao Fábio');
  const p = JSON.parse(acDec.decode(await acGzip(await acDecifra(dk, f), true)));
  // acessos retirados pelo dono: este telemóvel sai se o seu acesso (ou quem lho deu) estiver na lista
  await kvSet('acRev', p.rev || []);
  if (acesso.t === 'dono') await acJuntarPublicado(f, p);   // o registo dos acessos volta (ex.: telemóvel novo)
  if (acesso.t !== 'dono' && await acRevogado()) { await acSair('O teu acesso foi retirado. Fala com o Fábio.'); throw new Error('acesso retirado'); }
  // código do POS: vem dentro da lista (só quem tem acesso o vê)
  if (p.pos) {
    await kvSet('posPin', p.pos);
    const nv = await kvGet('posPinNovo'); if (nv && nv.h === p.pos.h) await kvDel('posPinNovo');
  }
  if (acesso.t !== 'temp') await kvSet('listaDK', { id: f.id, dk: acB64(dk) });
  return { txt: p.csv, id: f.id, pub: f.pub || null };
}
// só o dono: junta ao registo deste telemóvel o registo (rg) e os retirados (rev) de uma lista publicada
async function acJuntarPublicado(f, p) {
  const g = (await kvGet('acReg')) || {};
  if (f.rg) {
    try {
      const vem = JSON.parse(acDec.decode(await acGzip(await acDecifra(await acChaveRegisto(), f.rg), true)));
      for (const [k, x] of Object.entries(vem)) { if (!g[k]) g[k] = x; else if (x.r && !g[k].r) g[k].r = x.r; }
    } catch (e) { }
  }
  for (const id of (p && p.rev) || []) { if (!g[id]) g[id] = { id, n: '?', c: 0, r: 1 }; else if (!g[id].r) g[id].r = Date.now(); }
  await kvSet('acReg', g);
}
// só o dono, antes de trancar: lê a lista publicada para não perder o registo nem os retirados (ex.: outro telemóvel do dono)
async function acLerPublicada() {
  let r;
  try { r = await fetch(window.__listaUrlTeste || LISTA_URL, { cache: 'no-cache' }); } catch (e) { r = null; }
  if (r && r.status === 404) return;   // ainda não há lista publicada
  try {
    if (!r || !r.ok) throw 0;
    const f = await r.json(), dk = await acDecifra(acUnB64(acesso.k), f.wk);
    await acJuntarPublicado(f, JSON.parse(acDec.decode(await acGzip(await acDecifra(dk, f), true))));
  } catch (e) { throw new Error('Não consegui ler a lista publicada (sem internet?). Tenta outra vez com internet, para não perder o registo dos acessos.'); }
}
// só o dono: números dos acessos retirados (seguem na lista)
async function acRevDono() { const g = (await kvGet('acReg')) || {}; return Object.values(g).filter(x => x.r).map(x => x.id); }
// só o dono: tranca uma lista (texto CSV) e devolve o ficheiro artigos.enc (texto JSON)
async function acTrancar(csv) {
  if (!acesso || acesso.t !== 'dono') throw new Error('só o dono publica a lista');
  await acLerPublicada();
  const pos = await kvGet('posPinNovo') || await kvGet('posPin') || null;
  const pub = Date.now(), dia = acDia(pub), id = acB64(acRand(9)), dk = acRand(32);
  const rev = await acRevDono();
  const corpo = await acCifra(dk, await acGzip(acEnc.encode(JSON.stringify({ csv, pos, pub, rev }))));
  const f = { v: 1, id, data: dia, pub, wk: await acCifra(acUnB64(acesso.k), dk), wd: await acCifra(await acChaveDia(acesso.k, dia), dk), iv: corpo.iv, c: corpo.c };
  f.rg = await acCifra(await acChaveRegisto(), await acGzip(acEnc.encode(JSON.stringify((await kvGet('acReg')) || {}))));
  await kvSet('listaDK', { id, dk: acB64(dk) }); await kvSet('listaCsv', csv);
  return { texto: JSON.stringify(f), id, pub };
}
// só o dono: publica artigos.enc no ramo «lista» do GitHub (um único commit, sem histórico), com o token guardado neste telemóvel
async function acPublicarGitHub(texto, token) {
  const api = (u, m, b) => fetch('https://api.github.com/repos/' + AC_REPO + u, { method: m || 'GET', headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' }, body: b ? JSON.stringify(b) : undefined })
    .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error((j && j.message) || ('HTTP ' + r.status)); e.status = r.status; throw e; } return j; });
  const blob = await api('/git/blobs', 'POST', { content: acB64s(acEnc.encode(texto)), encoding: 'base64' });
  const tree = await api('/git/trees', 'POST', { tree: [{ path: 'artigos.enc', mode: '100644', type: 'blob', sha: blob.sha }] });
  const cm = await api('/git/commits', 'POST', { message: 'Lista de artigos (trancada) ' + new Date().toLocaleString('pt-PT'), tree: tree.sha, parents: [] });
  try { await api('/git/refs/heads/' + AC_RAMO, 'PATCH', { sha: cm.sha, force: true }); }
  catch (e) { if (e.status === 404 || e.status === 422) await api('/git/refs', 'POST', { ref: 'refs/heads/' + AC_RAMO, sha: cm.sha }); else throw e; }
}
