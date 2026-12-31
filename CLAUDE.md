# BomDia-App — notas para o Claude

App web (PWA) da loja **Bom Dia São Jorge** (Calheta, São Jorge, Açores), publicada no GitHub Pages
(https://fabiosousa500.github.io/BomDia-App/). Dono: Fábio. Fala sempre em **português de Portugal**, simples, sem jargão.

## Ficheiros
- `index.html` — app principal (tudo num ficheiro): Preços, Contagem (guias/inventários), Mais. Constantes `VERSAO`, `VERSAO_DATA` e lista `NOVIDADES` no código.
- `faturas.js` — confirmação de faturas de fornecedores (xls/xlsx/csv/PDF com texto/texto colado).
- `caixas.js` — caixas com EAN próprio ligadas à unidade (v57): `CX_BASE` (vai com a app para todos; acrescentar aqui as que o Fábio mandar) + kv `caixas` (só do telemóvel). Só conta se o código não estiver na lista do ERP.
- `etiquetas.js` — etiquetas de prateleira em PDF A4.
- `compras.js` — separador Compras (sugestão de encomenda aos fornecedores semanais). Dados do ERP carregados no aparelho (`cmp_dados`, `cmp_fixo`, `cmp_enc` no IndexedDB), nunca no repositório. Testes só com dados inventados (`testes/compras.js`).
- `folhas.js` — Folhas de preços (arcas de congelados), dentro de Etiquetas: uma folha por arca, artigos por ordem, A4 ao alto cortada a 20 cm; formato Lista (13 por mica, estilo das etiquetas: cabeçalho preto com logo, preço no bloco amarelo) ou Etiquetas de prateleira (3 × 5, `etqDesenhar`). Guarda os preços da última impressão (`folhas` no IndexedDB) e avisa quais folhas reimprimir.
- `pos.html` — POS de emergência (offline). **Não editar à mão**: editar `build/pos_main.js` e `build/pos_template.html` e correr `python3 build/assemble.py` (copia partes partilhadas do `index.html`).
- `sw.js` — service worker (rede primeiro, cache para offline). **Mudar o nome da cache (`precos-inv-vNN`) em cada versão.** Confirmar sempre que não fica vazio.
- Lista de artigos — exportação diária do ERP Eticadata (UTF-8/UTF-16, `;`). Colunas: Código de barras; Código artigo; Descrição; Preço 1; Balança; Taxas; Stock Arm 1; Stock Arm 3; Qtd embalagem; Preço linha. **Desde a v48 o `artigos.csv` NUNCA vai para este repositório** (está no `.gitignore`; o histórico antigo foi limpo). Publica-se só **trancada**: `artigos.enc` no ramo **`lista`** (um único commit, substituído com force; a app lê-o de raw.githubusercontent.com). As exportações ficam no repositório privado `fabiosousa500/BomDia-Dados` (`erp/artigos_AAAA-MM-DD.csv`), que tem também as chaves e o script `contas/acesso/publicar.mjs`.
- `acesso.js` — acessos (v48), partilhado pela app e pelo POS: ecrã de entrada, códigos de acesso assinados (ECDSA P-256; chave pública `AC_PUB`), lista trancada (AES-GCM; chave da lista no acesso de dono/confiança; os temporários levam só a chave da lista atual e as chaves do dia), código do POS (PBKDF2, vai dentro da lista).
  - **Dono** (Fábio): tudo + dar acessos + publicar a lista + mudar o código do POS. **Confiança**: tudo, para sempre. **Temporário**: só os ecrãs escolhidos (`precos`, `inv`, `fat`, `etq`, `cmp`, `pos`), no máximo 1 dia; ao acabar, apaga a lista e os dados das Compras do telemóvel. Sem «Preços», a Contagem não mostra preços nem stock.
  - O POS pede sempre o código do POS (só o Fábio sabe); a lista atualiza-se antes do código.
  - **Desde a v53** (pedido do Fábio, dez 2026): quem tem **Confiança** também dá acessos (temporários e de Confiança). Códigos `BD2`: número, quem deu e cadeia de certificados até à chave de dono; cada Confiança tem par de chaves próprio. **Só o dono** publica a lista, muda o código do POS e **retira** acessos. Registo «Acessos dados» no dono (kv `acReg`, vai cifrado no `artigos.enc` em `rg`, com chave derivada da chave de dono; volta ao trocar de telemóvel); em Confiança «Acessos que dei» + cópia ao Fábio por WhatsApp (link `#registo=BD2R…`). Retirados (só números) vão no corpo da lista (`rev`): ao receber, o telemóvel retirado — e tudo o que vem a seguir na cadeia — sai da app. Códigos `BD1` antigos continuam a funcionar (sem registo; Confiança antiga não dá acessos). O `publicar.mjs` mantém `pos`, `rev` e `rg` (teste: `contas/acesso/testar_publicar.mjs`).
  - Regras decididas com o Fábio (dez 2026) — não mudar sem perguntar. Nunca pôr chaves, códigos ou o código do POS neste repositório.
- `config.js` — `LISTA_URL`, `ENVIO_URL`/`ENVIO_CHAVE` (envio por email: em pausa; nunca pôr a chave aqui porque o repositório é público).
- `Codigo_Envio.gs` — Apps Script do envio por email (em pausa).
- `testes/` — testes Playwright (`testes/correr.sh`). Usam um `artigos.csv` na raiz, fora do git, copiado do BomDia-Dados pelo `correr.sh`. Nos testes a app entra como dono sem chave (`shim_doc.js`); `testes/acesso.js` usa chaves e artigos inventados.

## Design (uniforme em tudo: app, etiquetas, folhas, cartazes, Excel)
Pedido do Fábio: ter atenção ao design e manter **o mesmo estilo em tudo o que se faz**. Seguir sempre as etiquetas de prateleira (`etqDesenhar`) e a app:
- Cores: **amarelo `#FEC400`**, **preto `#000`/`#1b1b1b`** e branco. Cinzento `#666` só para notas. Vermelho `#c62828` só para avisos (não como cor de marca). Nada de azuis ou outras cores novas.
- Logo da Bom Dia (`logo.png` / `icon-192.png`) sempre presente.
- Letra **Arial bold**; nomes dos artigos em MAIÚSCULAS como nas etiquetas.
- Preço em **bloco amarelo de cantos redondos**, número grande e «€» pequeno; preço por kg/litro (obrigatório) em letra pequena por baixo do nome.
- Sem «€/kg» no preço grande; o preço por kg vai em letra pequena.
- Antes de inventar um layout novo, reutilizar o que já existe (etiquetas, cabeçalho preto da app com logo e amarelo).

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
- Códigos de caixa nas guias/inventário: o utilizador mete a quantidade (não multiplicar). Exceção (v57, pedida pelo Fábio): caixa ligada à unidade em `caixas.js` guarda o código da unidade e propõe as unidades da caixa, que se podem mudar.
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

## Compras automáticas
**Fase 1 feita (v42):** separador Compras para os semanais, por loja (`compras.js`). Por fazer: promoções detetadas nas faturas, mensais/bimestrais com encomenda conjunta e sugestão de transferência para o Cais, artigos parados, enviar encomendas.
- Preço habitual = último custo; se o último for uma descida > 5 % face ao anterior, é promoção e o habitual fica o anterior (subidas contam logo).
- Fornecedor semanal = ≥ 20 entregas nos últimos 12 meses numa secção, intervalo mediano ≤ 8 dias e ≥ 30 artigos no último ano (as compras vêm de 2 anos, mas a frequência conta só 12 meses).
Decidido com o Fábio (dezembro 2026). Ecrã novo «Compras» na app.

**Dados** (3 consultas SQL ao Eticadata, só leitura; ficheiros separados do `artigos.csv`, carregados na app e guardados só no telemóvel — **nunca no GitHub**, têm custos e vendas):
1. Documentos de fornecedor dos **últimos 2 anos** (data, nº, fornecedor, total) → lista de fornecedores e frequência/dia de cada um (descoberta automática; o utilizador confirma).
2. Linhas de compra dos **últimos 2 anos** (desde a v43): último preço e **custo com encargos** (o transporte é pago à parte e o ERP gera um encargo sobre o artigo — comparar fornecedores por este custo).
3. Vendas por **semana**, por artigo e armazém, **últimos 3 anos** (há 15 anos no ERP, mas não usar tudo). Consulta grande corre uma vez, fora de horas; depois só o último mês (a app junta ao histórico). Testar primeiro com 1 mês e contar linhas antes.
- **Tabelas do ERP** (SQL Server): `Mov_Compra_Cab`/`Mov_Compra_Lin`, `Mov_Venda_Cab`/`Mov_Venda_Lin` (ligar por `strCodSeccao`, `strAbrevTpDoc`, `strCodExercicio`, `intNumero`), `Tbl_Fornecedores` (`intCodigo`, `strNome`). Datas `dtmData`; anulados `bitAnulado = 1`; `bitNaoMovStk = 1` = linha que não mexe no stock (ex.: fatura convertida de guia) — contar quantidades só com `bitNaoMovStk = 0`.
- **Secções**: 1 = Vales, 2 = Cais, 6 = fornecedores do exterior (entram no armazém 1).
- **Tipos de compra**: V/FAC fatura, V/FAI fatura exterior, V/GR guia do fornecedor (datas de entrega), VCRE nota de crédito, DEVF devolução a fornecedor; V/DIN e PAG não têm artigos.
- **Tipos de venda**: vendas = FS1 (Cais), FS2 (Vales), FAC, FACHT (fatura-recibo), GENT (guia de entrega; só conta a linha que mexe no stock); DEV desconta; PRD (perdas) e C/INT em coluna à parte; fora: SVD (venda suspensa), GTA/GTRAN (transferências), FPRO, ORC, REC.
- **Custos**: `fltCustoUnitario` = preço líquido de descontos, sem IVA, **sem** encargos; `fltValorEncargosInt` + `fltValorEncargosExt` são **por unidade** (somar ao custo). Exterior pesa ~+9 % a +13 %.
- Consultas rápidas (menos de 1 s); vendas por semana em 3 anos ≈ 340 mil linhas / 18 MB.

**Aprendido na 1.ª análise (dez 2026)**
- Preço de um fornecedor com mais de **60 dias** conta como antigo: se o outro tem preço recente, ganha o recente (e mostrar nota com o preço antigo). Ideal no futuro: tabelas de preços dos fornecedores.
- Previsão nunca abaixo de **60 % da média das últimas 8 semanas** (artigos que antes não se vendiam nesta altura).
- Stock (desde a v47): conta o **stock total**. O negativo de uma loja desconta na outra (transferência por fazer); loja negativa conta 0; total ≤ 0 = sem stock; sempre com nota. Artigo sem vendas há 8 semanas → sugestão 0 com nota («rutura?» se vendia no ano passado).
- Caixa de compra deduzida das quantidades habituais compradas a esse fornecedor.
- Tirar das compras o artigo «VALOR DE DEPOSITO» (taxa Volta).
- Mostrar sempre, em abas, os artigos que ficam de fora (mais baratos no outro fornecedor, sem vendas na loja).

**Stock (regra do Fábio)**
- Olhar sempre para o **stock total** (Vales + Cais). Há transferências por fazer no ERP: uma loja pode ficar negativa porque vendeu mercadoria que veio da outra.
- Mostrar o stock de cada loja **tal como está no ERP**, com os negativos (não os passar a 0). Artigo com stock total ≤ 0 conta como sem stock (ex.: 1 no Vales e −1 no Cais = nenhum).

**Fornecedores**
- Analisar só artigos comprados no último ano. Vários fornecedores vendem o mesmo artigo: escolher o mais barato (com encargos), com troca manual.
- **Semanais** (2 neste momento): encomenda **separada por loja**, entregam em cada loja.
- **Mensais / bimestrais** (exterior): **uma encomenda para as duas lojas**; chega **toda ao Vales** (arm. 1); a app sugere quanto passar para o Cais conforme vendas e stock; o utilizador faz guia de transferência no ERP (mais tarde a app pode gerar o `.plt`).
- Se um mensal é mais barato, sugerir comprar-lhe para o ciclo todo e deixar o semanal para urgências (se a diferença for pequena, preferir o semanal).

**Cálculo**
- Quantidade = previsão de vendas até à entrega seguinte + margem de segurança − stock, arredondada à caixa («Qtd embalagem»).
- Previsão: mesmas semanas dos anos anteriores × ritmo deste ano (últimas semanas vs. mesmas semanas do ano passado).
- Épocas: verão (águas/refrigerantes), Natal (data fixa), **Páscoa e Espírito Santo alinhados pela data da Páscoa** (não pela semana do calendário). Artigos só de época: zero fora dela e aviso perto do fim para não comprar mais.
- Validade curta: não comprar para meses (por confirmar quais).

**Artigos parados**
- Parado numa loja e a vender na outra com pouco stock → sugerir transferência.
- Antes de comprar a um semanal, ver se a outra loja tem a mais.
- Parados nas duas lojas (fora de época não conta) → lista para promoção / deixar de comprar.

**Fora por agora:** enviar as encomendas aos fornecedores. A decisão final é sempre do utilizador (a app só sugere).
