# Testes
Precisa de Node e do Playwright com o Chromium (`npm i playwright && npx playwright install chromium`).
Correr a partir da raiz: `testes/correr.sh`. Cada teste abre a app num servidor local e usa um `artigos.csv` na raiz, que está fora do git (o `correr.sh` copia-o do repositório privado BomDia-Dados). Nos testes a app entra como «dono» sem chave (`shim_doc.js`); o `acesso.js` testa a lista trancada com chaves inventadas.
O `shim_doc.js` cria um documento «Inventário» nos testes que precisam de um (desde a v39 a app arranca sem documentos).
