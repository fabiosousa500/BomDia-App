/**
 * ENVIO DO FICHEIRO .plt POR EMAIL (serviço usado pela app "Preços e Inventário")
 *
 * Como instalar:
 *  1. Vai a script.google.com > Novo projeto, apaga o código que lá estiver e cola este ficheiro.
 *  2. Muda a CHAVE abaixo (uma palavra-passe tua) e, se quiseres, limita os domínios permitidos.
 *  3. Implementar > Nova implementação > tipo "Aplicação Web":
 *       Executar como: Eu      |      Quem tem acesso: Qualquer pessoa
 *     Autoriza quando pedir e copia o endereço que acaba em /exec.
 *  4. Cola esse endereço (ENVIO_URL) e a mesma CHAVE (ENVIO_CHAVE) no ficheiro config.js da app.
 *
 * Os emails saem da TUA conta Google (limite diário da Google: cerca de 100 destinatários numa conta normal).
 * Sempre que mudares este código tens de fazer Implementar > Gerir implementações > Editar > Nova versão.
 */
var CONFIG = {
  CHAVE: 'MUDA-ESTA-PALAVRA-PASSE',
  // Deixa vazio para aceitar qualquer endereço, ou limita, por exemplo: ['empresa.pt', 'gmail.com']
  DOMINIOS_PERMITIDOS: [],
  MAX_CARACTERES: 3000000
};

// ---------- validação (sem serviços Google) ----------
function validarPedido(d, cfg) {
  if (!d || typeof d !== 'object') return 'pedido inválido';
  if (d.chave !== cfg.CHAVE) return 'chave inválida';
  if (typeof d.para !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.para)) return 'email inválido';
  if (cfg.DOMINIOS_PERMITIDOS.length) {
    var dom = d.para.split('@')[1].toLowerCase();
    if (cfg.DOMINIOS_PERMITIDOS.map(function (x) { return x.toLowerCase(); }).indexOf(dom) < 0) return 'domínio não permitido';
  }
  if (typeof d.texto !== 'string' || !d.texto.length) return 'ficheiro vazio';
  if (d.texto.length > cfg.MAX_CARACTERES) return 'ficheiro demasiado grande';
  return '';
}
function nomeSeguro(nome) {
  var n = String(nome || 'inventario.plt').replace(/[^\w.\-]/g, '_').slice(0, 80);
  return /\.plt$/i.test(n) ? n : n + '.plt';
}

// ---------- parte Google ----------
function resposta(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    var erro = validarPedido(d, CONFIG);
    if (erro) return resposta({ ok: false, erro: erro });
    var nome = nomeSeguro(d.nome);
    var assunto = String(d.assunto || nome).slice(0, 150);
    MailApp.sendEmail({
      to: d.para,
      subject: 'Guia/Inventário: ' + assunto,
      body: 'Ficheiro em anexo: ' + nome + '\n' + (d.linhas ? d.linhas + ' linhas.\n' : '') + '\nEnviado pela app Preços e Inventário.',
      attachments: [Utilities.newBlob(d.texto, 'application/octet-stream', nome)]
    });
    return resposta({ ok: true });
  } catch (err) {
    return resposta({ ok: false, erro: String(err && err.message ? err.message : err) });
  }
}

function doGet() { return resposta({ ok: true, servico: 'envio .plt' }); }
