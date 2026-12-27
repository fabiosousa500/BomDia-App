# Acessos dados por Confiança, registo e retirar — plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quem tem Confiança pode dar acessos (temporários e de Confiança). Cada acesso novo tem número e quem o deu. O dono tem a lista «Acessos dados» e pode retirar acessos, incluindo tudo o que vem a seguir na cadeia.

**Architecture:**
- Códigos novos `BD2`: cada código leva uma cadeia de certificados ECDSA desde a chave de dono (`AC_PUB`). Cada pessoa de Confiança recebe um par de chaves próprio, certificado por quem lhe deu o acesso.
- Os retirados (só ids) vão no corpo cifrado do `artigos.enc`.
- O registo do dono vai no `artigos.enc`, cifrado com uma chave derivada da chave de dono.
- Sem servidor.

**Tech Stack:** JavaScript no navegador (WebCrypto: ECDSA P-256, AES-GCM, SHA-256), IndexedDB (`kvGet`/`kvSet`), testes Playwright (`testes/*.js`), Node para o `publicar.mjs` (repositório privado BomDia-Dados).

**Spec:** `docs/superpowers/specs/2026-12-27-acessos-delegados-design.md`

## Global Constraints
- Sem servidor, sem custos mensais. App e POS funcionam sem internet.
- Publicar a lista, mudar o código do POS e retirar acessos: **só o dono**.
- Temporários: no máximo 1 dia (`AC_MAX`), só os ecrãs escolhidos (`AC_PERMS`).
- Códigos antigos (`BD1`, `BD1D`) continuam a funcionar. `BD1` aparece como «antigo, sem registo».
- Nada de nomes, chaves ou códigos no repositório público. Testes só com chaves e artigos inventados.
- Textos para o utilizador em português de Portugal, simples. Design da app: amarelo `#FEC400`, preto, branco; vermelho `#c62828` só para avisos.
- Cada versão: subir `VERSAO`/`VERSAO_DATA`, entrada em `NOVIDADES`, cache nova em `sw.js` (confirmar que não fica vazio), correr `testes/correr.sh`.

## Review Focus
1. **Código alterado à mão** (nome, permissões, prazo ou um certificado da cadeia) → recusado com «Este código não é válido». → teste na Task 1.
2. **Link comprido demais para o WhatsApp:** cadeia com 3 pessoas de Confiança, o código tem de ficar abaixo de 3000 caracteres. → teste na Task 1.
3. **Dono num telemóvel novo:** entra com `BD1D`, recebe a lista e recupera o registo. → teste na Task 3.
4. **Link de registo aberto num telemóvel que não é o dono, ou aberto duas vezes:** é ignorado com explicação; não duplica. → teste na Task 3.
5. **Código dado por alguém já retirado:** um telemóvel que já conhece os retirados recusa-o à entrada. → teste na Task 2.

---

### Task 1: Códigos `BD2` com número e cadeia de certificados

**Files:**
- Modify: `acesso.js` (criar e ler códigos, objeto `acesso`)
- Create: `testes/acessos2.js` (chaves inventadas, mesmo servidor e `ctx()` que `testes/acesso.js`, porta 8221)
- Modify: `testes/correr.sh` (juntar `acessos2` à lista)

**Interfaces:**
- Produces:
  - Formato do código: `'BD2.' + b64u(JSON payload) + '.' + b64u(assinatura)`.
  - Payload comum: `{ v:2, id, t:'conf'|'temp', n, c, de, dn, ch }`.
    - `id`: 9 bytes aleatórios em base64url.
    - `de`: id de quem deu (`'dono'` se foi o dono).
    - `dn`: nome de quem deu.
    - `ch`: cadeia de certificados, da raiz para a folha. Vazia se foi o dono.
  - Certificado: `{ d: b64u(JSON {id, n, x, y, de}), s: b64u(assinatura de quem o emitiu sobre d) }`.
  - Payload de Confiança junta: `{ k, sk: {x,y,d}, me: certificado da própria pessoa }`.
  - Payload temporário junta os campos de hoje: `{ p, e, dk, kd }`.
  - `acCriarCodigo(o: {n, t, p?, e?}) -> Promise<string>`: passa a funcionar para `dono` e `conf`.
    - Assina com a chave de dono, ou com `acesso.sk` se for Confiança.
    - `ch` = `acesso.ch.concat([acesso.me])` se for Confiança, ou `[]` se for o dono.
    - Guarda também `acCriarCodigo.ultimo = entrada de registo` (ver Task 3).
  - `acLerCodigo(txt) -> Promise<acesso>`:
    - Aceita `BD1D`, `BD1` (devolve com `antigo:true`) e `BD2`.
    - Verifica a cadeia: a chave começa em `AC_PUB`; cada `ch[i].s` é verificado com a chave atual e depois a chave passa a ser a de `ch[i]`; a assinatura do código é verificada com a chave final.
    - Para Confiança: `me` também é verificado com a chave final; `me.id === id`; `me.x`/`me.y` iguais aos de `sk`.
  - Objeto `acesso`:
    - Confiança: `{t:'conf', n, k, c, id, sk, me, ch, de, dn}`.
    - Temporário: o objeto de hoje mais `{id, ch, de, dn}`.
    - Dono: o de hoje mais `id:'dono'`.
  - `acPodeDar() -> boolean`: dono ou Confiança válido.
  - `acCadeiaIds(a = acesso) -> string[]`: ids de `a.ch` mais `a.id`.

- [ ] **Step 1: Escrever os testes que falham** em `testes/acessos2.js`:
  - `'dono dá Confiança BD2 a Ana: entra e acesso.ch.length===0, acesso.de==="dono"'`
  - `'Ana dá Confiança a Bruno: Bruno entra, acesso.ch.length===1, acesso.dn==="Ana"'`
  - `'Bruno dá temporário só Contagem a Carla: entra, só Contagem, acesso.ch.length===2'`
  - `'código com nome trocado à mão: «Este código não é válido»'` (muda `n` no payload, volta a codificar, mantém a assinatura)
  - `'certificado do meio trocado (chave pública de outra pessoa): recusado'`
  - `'cadeia com 3 Confianças: código < 3000 caracteres'`
  - `'código BD1 antigo de Confiança continua a entrar (antigo:true)'`
  - `'temporário dado por Confiança abre a lista publicada nesse dia'` (dono publica com `acTrancar`; Carla `atualizarLista(true)`; `artigos.length===150`)

- [ ] **Step 2: Correr e ver falhar**
  Run: `cd testes && NODE_OPTIONS="--require ./shim_doc.js" node acessos2.js`
  Expected: FALHA em todos menos o do `BD1` antigo.

- [ ] **Step 3: Fazer em `acesso.js`:** `acCriarCodigo`, `acLerCodigo`, `acPodeDar`, `acCadeiaIds`, e a assinatura com a chave de Confiança. Mensagens de erro iguais às de hoje.

- [ ] **Step 4: Correr `acessos2.js` e `acesso.js`**
  Expected: todos `OK`. O `testes/acesso.js` antigo continua todo `OK`.

- [ ] **Step 5: Commit** `acesso.js testes/acessos2.js testes/correr.sh`, com a mensagem «Acessos: códigos BD2 com número e cadeia (Confiança pode dar acessos)».

### Task 2: Retirados na lista e bloqueio

**Files:**
- Modify: `acesso.js` (`acTrancar`, `acObterLista`, `acEntrar`)
- Test: `testes/acessos2.js`

**Interfaces:**
- Consumes: `acCadeiaIds`, `acesso.id` (Task 1).
- Produces:
  - kv `'acRev'`: array de ids retirados. Fica **fora** de `AC_LISTA`/`AC_DADOS`, para não ser apagado ao sair.
  - `acRevogado(a = acesso) -> Promise<boolean>`: algum id de `acCadeiaIds(a)` está em `acRev`.
  - Corpo cifrado do `artigos.enc`: `{csv, pos, pub, rev}`, em que `rev` são os ids dos retirados (vêm do registo do dono, Task 3; até lá, kv `'acRevDono'`).
  - `acObterLista`: depois de decifrar, `kvSet('acRev', p.rev || [])`. Se `await acRevogado()`, chama `acSair('O teu acesso foi retirado. Fala com o Fábio.')` e lança `Error('acesso retirado')`.
  - `acEntrar`: se o código novo estiver retirado (`acRevogado(novo)`), lança `Error('Este acesso foi retirado. Fala com o Fábio.')`.

- [ ] **Step 1: Testes que falham:**
  - `'dono retira Ana e publica: Ana ao atualizar sai da app com «foi retirado»'`
  - `'Bruno (dado pela Ana) também sai'`
  - `'Carla (temporário do Bruno) também sai'`
  - `'Daniel (dado pelo dono) continua'`
  - `'telemóvel que já conhece os retirados recusa um código novo da Ana à entrada'`
  - `'acRev fica guardado depois de sair'`

- [ ] **Step 2: Correr e ver falhar.**
- [ ] **Step 3: Fazer** `acRevogado` e as mudanças em `acTrancar`/`acObterLista`/`acEntrar`.
- [ ] **Step 4: Correr `acessos2.js` e `acesso.js`:** todos `OK`.
- [ ] **Step 5: Commit**, com a mensagem «Acessos: retirados seguem na lista e bloqueiam a cadeia».

### Task 3: Registo de acessos (dono e «Acessos que dei»)

**Files:**
- Modify: `acesso.js`
- Test: `testes/acessos2.js`

**Interfaces:**
- Consumes: Tasks 1 e 2.
- Produces:
  - Entrada de registo: `{id, n, t, p, e, c, de, dn}`. No dono pode ter também `r` (data em que foi retirado).
  - kv `'acReg'` (só dono): objeto `{[id]: entrada}`. kv `'acDei'` (Confiança): array de entradas.
  - `acCriarCodigo`:
    - no dono: junta a entrada a `acReg`;
    - em Confiança: junta-a a `acDei` e devolve também o link de registo em `acCriarCodigo.ultimoRegisto`.
  - Link de registo: `acLink('') + '#registo=' + 'BD2R.' + b64u(JSON {e: entrada, ch}) + '.' + assinatura`, assinado pela chave de quem deu, com a cadeia de quem deu.
  - `acLerRegisto(txt) -> Promise<entrada>`: verifica como na Task 1.
  - Na app do dono, o `#registo=` (arranque e `hashchange`) chama `acJuntarRegisto(entrada)`, que não duplica pelo `id`. Mostra «✔ Acesso de X (dado por Y) juntado aos Acessos dados».
  - Noutro telemóvel, mostra «Este link é para o telemóvel do Fábio» e não faz mais nada.
  - `acRetirar(id) -> Promise<void>` (só dono): marca `r: Date.now()`. Os ids com `r` são o `rev` da Task 2 (substitui `acRevDono`).
  - `artigos.enc` ganha `rg: acCifra(chaveRegisto, gzip(JSON acReg))`.
    - `chaveRegisto = SHA-256(acEnc.encode('bomdia-registo:' + acesso.sk.d))` (32 bytes).
    - `acObterLista` no dono decifra `f.rg` e junta ao `acReg` local; em caso de conflito, fica a entrada com `r`.
  - `acTrancar` guarda kv `'listaCsv'` (texto da lista, só no dono) para voltar a publicar depois de retirar.

- [ ] **Step 1: Testes que falham:**
  - `'dono dá acesso: aparece em acReg'`
  - `'Ana dá acesso ao Bruno: acDei da Ana tem o Bruno; o link de registo aberto no dono junta o Bruno com dn==="Ana"'`
  - `'o mesmo link aberto duas vezes não duplica'`
  - `'link de registo aberto num telemóvel de Confiança: mensagem «é para o telemóvel do Fábio», acReg não muda'`
  - `'dono num telemóvel novo (BD1D noutro contexto) recebe a lista e recupera acReg com o Bruno'`
  - `'o artigos.enc não deixa ler nomes do registo'` (texto não contém «Bruno»)

- [ ] **Step 2: Correr e ver falhar.**
- [ ] **Step 3: Fazer** as funções acima.
- [ ] **Step 4: Correr `acessos2.js` e `acesso.js`:** todos `OK`.
- [ ] **Step 5: Commit**, com a mensagem «Acessos: registo dos acessos dados (dono e Confiança)».

### Task 4: Ecrãs (Mais → Acesso)

**Files:**
- Modify: `index.html` (`#ac-card`, `acAplicar`, `#ac-dar`)
- Test: `testes/acessos2.js`

**Interfaces:**
- Consumes: `acPodeDar`, `acCriarCodigo`, `acCriarCodigo.ultimoRegisto`, `acReg`, `acDei`, `acRetirar`, kv `listaCsv`, `acPublicarUI(csv)`.
- Produces (ids dos elementos):
  - `#ac-dar` passa para fora de `#ac-dono` (num `#ac-darbox` visível com `acPodeDar()`).
  - `#ac-reg` (botão «👥 Acessos dados», só dono) abre `#ac-lista`.
    - Uma linha por entrada, mais recentes primeiro: nome, tipo, prazo, «dado por», data, estado (ativo / acabou / **retirado** a vermelho).
    - Botão `[data-retirar=id]` com confirmação: «Retirar o acesso de X?\nTambém deixam de funcionar os acessos que X deu.».
    - Depois de retirar: `dlg('Publicar agora a lista para o retirar já?')` → `acPublicarUI(await kvGet('listaCsv'))`.
  - `#ac-dei` (botão «Acessos que dei», só Confiança): lista só de leitura.
  - Em Confiança, ao criar um código, o ecrã «Código criado» junta o botão `#acd-avisar`: «📱 Enviar cópia ao Fábio», que chama `window.open('https://wa.me/?text=' + texto com o link de registo)`.

- [ ] **Step 1: Testes que falham:**
  - `'Confiança vê «Dar acesso» e «Acessos que dei», não vê publicar nem código do POS'`
  - `'temporário não vê «Dar acesso»'`
  - `'dono: «Acessos dados» lista Ana e Bruno com «dado por»'`
  - `'Retirar Ana: linha fica retirado e pergunta se publica'`
  - `'Confiança cria código: botão «Enviar cópia ao Fábio» abre o WhatsApp com #registo='`

- [ ] **Step 2: Correr e ver falhar.**
- [ ] **Step 3: Fazer** os ecrãs no estilo dos cartões que já existem (`.card`, `.pri`, `.sec`, `.red`).
- [ ] **Step 4: Correr `acessos2.js`:** todos `OK`.
- [ ] **Step 5: Commit**, com a mensagem «Acessos: ecrãs para dar, ver e retirar acessos».

### Task 5: Script de publicação, documentação e versão

**Files:**
- Modify: `/home/user/bomdia-dados/contas/acesso/publicar.mjs` (repositório privado)
- Modify: `CLAUDE.md` (secção `acesso.js`), `index.html` (`VERSAO` v53, `NOVIDADES`), `sw.js` (`precos-inv-v53`), comentário no topo de `acesso.js`

**Interfaces:**
- Consumes: formato do `artigos.enc` das Tasks 2 e 3.
- Produces: `publicar.mjs` mantém, a partir do `enc_atual`, o `pos`, o `rev` (corpo) e o `rg` (envelope, copiado tal como está).

- [ ] **Step 1:** No BomDia-Dados, publicar uma lista de teste com o `enc_atual` de um `artigos.enc` criado pela app nos testes. Confirmar que `rev` e `rg` passam para o ficheiro novo (com um script de verificação em Node que decifra com `chaves/dono.json`).
- [ ] **Step 2:** Atualizar `CLAUDE.md`: Confiança dá acessos; registo; retirar só o dono; retirados seguem na lista.
- [ ] **Step 3:** Versão v53, NOVIDADES (texto simples), cache `precos-inv-v53`; `head -1 sw.js` mostra a cache nova.
- [ ] **Step 4:** `sh testes/correr.sh`: todos `OK`, incluindo `sw.js`, `offline`, `acesso` e `acessos2`.
- [ ] **Step 5:** Commit nos dois repositórios. Na app, PR + merge para publicar.
