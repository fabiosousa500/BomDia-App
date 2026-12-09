# BomDia-App — notas para o Claude

App web (PWA) da loja **Bom Dia São Jorge** (Calheta, São Jorge, Açores), publicada no GitHub Pages
(https://fabiosousa500.github.io/BomDia-App/). Dono: Fábio. Fala sempre em **português de Portugal**, simples, sem jargão.

## Ficheiros
- `index.html` — app principal (tudo num ficheiro): Preços, Contagem (guias/inventários), Mais. Constantes `VERSAO`, `VERSAO_DATA` e lista `NOVIDADES` no código.
- `faturas.js` — confirmação de faturas de fornecedores (xls/xlsx/csv/PDF com texto/texto colado).
- `etiquetas.js` — etiquetas de prateleira em PDF A4.
- `pos.html` — POS de emergência (offline). **Não editar à mão**: editar `build/pos_main.js` e `build/pos_template.html` e correr `python3 build/assemble.py` (copia partes partilhadas do `index.html`).
- `sw.js` — service worker (rede primeiro, cache para offline). **Mudar o nome da cache (`precos-inv-vNN`) em cada versão.** Confirmar sempre que não fica vazio.
- `artigos.csv` — exportação diária do ERP Eticadata (UTF-8/UTF-16, `;`). Colunas: Código de barras; Código artigo; Descrição; Preço 1; Balança; Taxas; Stock Arm 1; Stock Arm 3; Qtd embalagem; Preço linha. É **público** (tem preços e stock).
- `config.js` — `LISTA_URL`, `ENVIO_URL`/`ENVIO_CHAVE` (envio por email: em pausa; nunca pôr a chave aqui porque o repositório é público).
- `Codigo_Envio.gs` — Apps Script do envio por email (em pausa).
- `testes/` — testes Playwright (`testes/correr.sh`). Usam o `artigos.csv` da raiz.

## Regras de negócio (decididas com o Fábio — não mudar sem perguntar)
- Armazéns: **1 = Bom Dia Vales**, **3 = Bom Dia Cais**.
- Ficheiro `.plt` (importação no ERP): uma linha por leitura `codigo|armazem|||quantidade` com CRLF, ponto decimal.
  - Guias e inventário: **cada linha da guia sai separada**, pela «Ordem do ficheiro» (o utilizador pode mudar posições). «Somar» soma na mesma linha; «Nova linha» sai separada. O ERP aceita linhas repetidas (no inventário soma-as sozinho).
  - Faturas: uma linha por linha da fatura, **pela ordem da fatura**; linhas duplicadas ficam separadas.
  - **Taxa Volta**: linha `VALOR DEPOSITO|arm|||total` **sempre a última**, com o total (guias, inventários e faturas). No POS é diferente: cada artigo tem a sua linha Volta por baixo.
- Ao picar um artigo já picado (guias, inventário, faturas, também balança e caixas GS1): mostra a quantidade anterior e as opções **Somar / Nova linha / Alterar**. Na fatura o Enter faz Somar.
- Artigo novo: quantidade 1 já selecionada.
- Contagem sem documentos mostra «Ainda não há guias nem inventários» (não criar documento automático).
- «Qtd embalagem» menor que 1 é de propósito no ERP: não «corrigir».
- Códigos de caixa nas guias/inventário: o utilizador mete a quantidade (não multiplicar).
- Balança: prefixos 29 (peso) / 27 (preço); regras por família na coluna Balança.
- Etiquetas: 65 × 35 mm, 3 × 8 por A4, margens 7,5 mm laterais e 5 mm em cima; Arial bold; só preço por kg/litro (dose e preço por unidade desligados, `ETQ_DOSE=false`); Volta à direita por cima do preço.
- Só uma janela da app/POS grava de cada vez (Web Locks); gravações com controlo de revisão (`kvGravarV`); cópia de segurança `docs_bak`.
- POS: offline, adapta-se a telemóvel (≤700 px); vendas numeradas sem nunca sobrescrever (`kvAdd`).
- **Nunca** sugerir escrever diretamente na base de dados do ERP; usar o ecrã do ERP ou importação.
- Sem custos mensais; inventário e POS têm de ser rápidos e funcionar sem internet.

## Ao fazer uma versão nova
1. Subir `VERSAO`/`VERSAO_DATA` e acrescentar a entrada em `NOVIDADES` (texto simples para o utilizador).
2. Mudar o nome da cache em `sw.js`.
3. Se mexeste no POS ou nas partes partilhadas do `index.html`, correr `python3 build/assemble.py`.
4. Correr `testes/correr.sh`.
