#!/bin/sh
# Corre todos os testes (precisa de node + playwright com chromium).
# Usam um artigos.csv na raiz (fora do git: nunca é publicado). Se não existir, copia a última exportação
# do repositório privado BomDia-Dados (ou do ficheiro indicado em ARTIGOS_CSV).
cd "$(dirname "$0")"
if [ ! -f ../artigos.csv ]; then
  SRC="${ARTIGOS_CSV:-$(ls ../../bomdia-dados/erp/artigos_*.csv 2>/dev/null | sort | tail -1)}"
  if [ -z "$SRC" ] || [ ! -f "$SRC" ]; then echo "Falta o artigos.csv (liga o repositório BomDia-Dados ou indica ARTIGOS_CSV=...)"; exit 1; fi
  cp "$SRC" ../artigos.csv && echo "artigos.csv copiado de $SRC"
fi
F=0
# o service worker (app sem internet) nunca pode ir vazio
if ! grep -q "const C = 'precos-inv-v" ../sw.js || ! grep -q "addEventListener('fetch'" ../sw.js; then echo "FALHA  sw.js vazio ou sem cache"; F=1; else echo "OK     sw.js"; fi
for t in seg fatv lista ordem pltsep semdoc bal3 som vazio toastcam posseg posmob apagar compras folhas acesso acessos2 camara qr offline caixas; do
  if NODE_OPTIONS="--require ./shim_doc.js" node $t.js > /tmp/teste_$t.txt 2>&1; then echo "OK     $t"; else echo "FALHA  $t (ver /tmp/teste_$t.txt)"; F=1; fi
done
exit $F
