# Testes
Precisa de Node e do Playwright com o Chromium (`npm i playwright && npx playwright install chromium`).
Correr a partir da raiz: `testes/correr.sh`. Cada teste abre a app num servidor local e usa o `artigos.csv` da raiz.
O `shim_doc.js` cria um documento «Inventário» nos testes que precisam de um (desde a v39 a app arranca sem documentos).
