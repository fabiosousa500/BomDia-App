// ---------------------------------------------------------------
// 1) Lista de artigos (TRANCADA, desde a v48)
// O ficheiro artigos.enc está no ramo «lista» do GitHub e só abre com a chave que vem no código de acesso (ver acesso.js).
// O dono publica-o na app (Mais → Acesso → Publicar lista nova do ERP). O artigos.csv do ERP nunca vai para este repositório.
// A app descarrega-o sozinha sempre que abre com internet e guarda uma cópia para funcionar offline.
// Colunas esperadas (por esta ordem ou com estes nomes):
//   Código de barras, Código artigo, Descrição do artigo, Preço 1
// Coluna opcional no fim: "Depósito" (valor do depósito Volta por unidade, ex: 0,10; vazio ou 0 = sem depósito).
// Se existir, o inventário mostra o depósito de cada artigo e o total.
var LISTA_URL = 'https://raw.githubusercontent.com/fabiosousa500/BomDia-App/lista/artigos.enc';

// ---------------------------------------------------------------
// 2) Envio do ficheiro .plt por email
// Cola aqui o endereço da "Aplicação Web" do Apps Script (Codigo_Envio.gs), que acaba em /exec,
// e a mesma palavra-passe (CHAVE) que escreveste nesse script.
// Se ficar vazio, o botão "Enviar por email" avisa que não está configurado
// (os botões Partilhar e Transferir funcionam sempre).
var ENVIO_URL = '';
var ENVIO_CHAVE = '';
