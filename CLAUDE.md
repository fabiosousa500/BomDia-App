# BomDia-App — notas para o Claude

App web (PWA) da loja **Bom Dia São Jorge** (Calheta, São Jorge, Açores), publicada no GitHub Pages
(https://fabiosousa500.github.io/BomDia-App/). Dono: Fábio. Fala sempre em **português de Portugal**, simples, sem jargão.

## Ficheiros
- `index.html` — app principal (tudo num ficheiro): Preços, Contagem (guias/inventários), Mais. Constantes `VERSAO`, `VERSAO_DATA` e lista `NOVIDADES` no código.
- `faturas.js` — confirmação de faturas de fornecedores (xls/xlsx/csv/PDF com texto/texto colado).
- `etiquetas.js` — etiquetas de prateleira em PDF A4.
- `compras.js` — separador Compras (sugestão de encomenda aos fornecedores semanais). Dados do ERP carregados no aparelho (`cmp_dados`, `cmp_fixo`, `cmp_enc` no IndexedDB), nunca no repositório. Testes só com dados inventados (`testes/compras.js`).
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

## Compras automáticas
**Fase 1 feita (v42):** separador Compras para os semanais, por loja (`compras.js`). Por fazer: promoções detetadas nas faturas, mensais/bimestrais com encomenda conjunta e sugestão de transferência para o Cais, artigos parados, enviar encomendas.
- Preço habitual = último custo; se o último for uma descida > 5 % face ao anterior, é promoção e o habitual fica o anterior (subidas contam logo).
- Fornecedor semanal = ≥ 20 entregas no ano numa secção, intervalo mediano ≤ 8 dias e ≥ 30 artigos.
Decidido com o Fábio (dezembro 2026). Ecrã novo «Compras» na app.

**Dados** (3 consultas SQL ao Eticadata, só leitura; ficheiros separados do `artigos.csv`, carregados na app e guardados só no telemóvel — **nunca no GitHub**, têm custos e vendas):
1. Faturas de fornecedor do último ano (data, nº, fornecedor, total) → lista de fornecedores e frequência/dia de cada um (descoberta automática; o utilizador confirma).
2. Compras por artigo e fornecedor (último ano): último preço e **custo com encargos** (o transporte é pago à parte e o ERP gera um encargo sobre o artigo — comparar fornecedores por este custo).
3. Vendas por **semana**, por artigo e armazém, **últimos 3 anos** (há 15 anos no ERP, mas não usar tudo). Consulta grande corre uma vez, fora de horas; depois só o último mês (a app junta ao histórico). Testar primeiro com 1 mês e contar linhas antes.
- Estado: à espera do resultado da consulta `INFORMATION_SCHEMA.COLUMNS` (tabelas `%Compra%`, `%Venda%`, `%Fornec%`, `%Encarg%`) ou do SQL do `artigos.csv` para escrever as consultas finais. Não inventar nomes de tabelas.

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
