# Acessos dados por pessoas de Confiança, registo e retirar acessos — desenho

Data: 27/12/2026 · Pedido do Fábio (dono). Muda as regras dos acessos da v48 (decididas em dez 2026); mudança aprovada por ele nesta conversa.

## Porquê
O Fábio não quer ser o único a dar acessos (ex.: quando não está, ou ao trocar de telemóvel). Mas quer **saber quem tem acesso** e poder **retirar** um acesso no futuro.

## O que se quer
1. Quem tem acesso de **Confiança** pode dar acessos **temporários e de Confiança**, como o dono.
2. **Registo** de todos os acessos dados: nome, tipo, o que pode usar, prazo, **quem deu**, quando.
3. **Retirar** um acesso. Retirar uma pessoa de Confiança anula também os acessos que ela deu (e os que esses deram).

**Não objetivos:**
- Publicar a lista e mudar o código do POS continuam **só do dono**.
- Retirar acessos é **só do dono**.
- Não prender códigos ao telemóvel (ideia em espera).

**Anti-objetivos (seria falhar mesmo funcionando):**
- Pôr a chave de dono nas mãos de outras pessoas.
- Precisar de servidor, de internet sempre ou de custo mensal.
- A app deixar de funcionar sem internet.
- Pôr nomes, chaves ou códigos no repositório público.

## Restrições
- Sem servidor. Tudo no telemóvel. O único sítio partilhado é o `artigos.enc` no ramo `lista`, publicado pelo dono (token só no telemóvel dele, ou por mim com `contas/acesso/publicar.mjs` no BomDia-Dados).
- Retirar só tem efeito quando o telemóvel da pessoa abre a app **com internet** e recebe uma lista publicada depois do «Retirar».
- Os códigos antigos (v48–v52, sem número) continuam a funcionar e não se podem retirar um a um.
- Quem foi retirado e percebe de informática pode ainda abrir listas que já tinha. Para fechar de vez, há «mudar a chave da lista» (já existe por script; código novo para toda a gente).

## Abordagens
- **A. Dar a chave de dono a quem tem Confiança.** É simples, mas não se pode retirar ninguém sem trocar as chaves todas. Rejeitada.
- **B. Chave própria para cada pessoa de Confiança, assinada por quem a deu (cadeia até ao dono).** **Escolhida pelo Fábio.** Cada código diz quem o deu, e retirar corta a cadeia.
- **C. Servidor que confirma cada entrada.** Retirar seria imediato, mas obriga a ter internet e tem custo. Fica de fora pelas regras da app.

## Como funciona (B)
**Códigos novos (formato `BD2`):**
- Todos os códigos novos levam um **número** (`id` aleatório), o nome, o tipo, quando foi criado e o **id de quem deu**.
- Um código de Confiança leva:
  - a chave da lista (como hoje);
  - um **par de chaves próprio** (ECDSA P-256) criado por quem dá o acesso;
  - o **certificado** da pessoa: `{id, nome, chave pública, id de quem deu}`, assinado por quem deu;
  - a **cadeia de certificados** até ao dono.
- O código inteiro é assinado pela chave de quem deu. No caso do dono é a chave de dono (`AC_PUB`).
- A app verifica: cada certificado assinado pelo anterior, o primeiro pela chave de dono, e o código pela chave do último certificado.
- Os temporários dados por alguém de Confiança levam a mesma cadeia, as mesmas regras de hoje (máximo 1 dia, só os ecrãs escolhidos) e as chaves do dia, derivadas da chave da lista.
- O código de dono (`BD1D`) e os códigos `BD1` antigos continuam a funcionar. Os `BD1` aparecem como «antigo, sem registo».

**Registo:**
- O telemóvel de quem dá guarda «Acessos que dei».
- Quando quem dá **não é o dono**, a app abre o WhatsApp com uma **cópia para o Fábio** (sem número na app, a pessoa escolhe o contacto). A cópia tem um link `#registo=…` assinado. Ao tocar no telemóvel do dono, o acesso entra na lista **«Acessos dados»**.
- Os acessos que o dono dá entram logo na lista dele.
- A lista do dono vai **dentro do `artigos.enc`**, cifrada com uma chave que só o dono tem (derivada da chave de dono). Assim não se perde ao trocar de telemóvel: o dono entra com o seu código, recebe a lista e o registo volta. Ninguém mais o lê.
- **Ecrã do dono:** Mais → Acesso → **«Acessos dados»**.
  - Uma linha por acesso: nome, tipo, prazo, quem deu, data.
  - Estado: ativo / acabou / retirado.
  - Botão **«Retirar»**, com confirmação.

**Retirar:**
- «Retirar» junta o id à **lista de retirados**.
- A app propõe **publicar agora**. Volta a publicar a lista atual (o dono guarda o texto da última lista publicada) com a lista de retirados nova.
- A lista de retirados vai no corpo cifrado do `artigos.enc`. Todos os acessos a podem ler, porque só tem números.
- Ao receber uma lista, cada telemóvel guarda os retirados. Se o seu id ou algum id da sua cadeia lá estiver, **sai da app**: apaga a lista e os dados, como quando um temporário acaba, e mostra «O teu acesso foi retirado».
- Ao entrar com um código, a app também recusa se o código ou a sua cadeia estiverem nos retirados que já conhece.
- Os retirados ficam guardados mesmo quando a lista é apagada.
- O `publicar.mjs` (BomDia-Dados) mantém a lista de retirados e o registo da lista atual, como já faz com o código do POS.

**O que muda para quem tem Confiança:** em Mais → Acesso aparece «Dar acesso a alguém» (temporário ou Confiança) e «Acessos que dei». Publicar a lista e mudar o código do POS continuam só no telemóvel do dono.

## Deixado a quem faz
- Formato exato do `BD2` e dos certificados (compacto, base64url, para caber num link de WhatsApp).
- Testes em `testes/acesso.js`, sempre com chaves inventadas:
  - cadeia válida;
  - cadeia alterada é recusada;
  - Confiança dá Confiança e temporário;
  - retirar corta a cadeia;
  - códigos antigos continuam a funcionar;
  - registo pelo link;
  - registo sobrevive à troca de telemóvel.
- Atualizar o `CLAUDE.md` (regras dos acessos) e as NOVIDADES.
- Correr `build/assemble.py` se o POS for tocado (o `acesso.js` é partilhado).

## Escolhas minhas (o Fábio pode mudar)
- Só o dono retira acessos. Quem tem Confiança vê os que deu, mas pede ao Fábio para retirar.
- Os acessos dados por quem tem Confiança funcionam logo, sem esperar aprovação do Fábio.
- Os nomes do registo só o dono os vê.
- Acessos novos e retirados ficam guardados no telemóvel do dono na hora. Só seguem no `artigos.enc` (e só se tornam efetivos ou ficam a salvo de uma troca de telemóvel) quando ele publicar. Por isso, «Retirar» propõe logo publicar.
