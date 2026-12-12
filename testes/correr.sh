#!/bin/sh
# Corre todos os testes (precisa de node + playwright com chromium). Usa o artigos.csv da raiz.
cd "$(dirname "$0")"
F=0
for t in seg fatv lista ordem pltsep semdoc bal3 som vazio toastcam posseg posmob apagar compras folhas; do
  if NODE_OPTIONS="--require ./shim_doc.js" node $t.js > /tmp/teste_$t.txt 2>&1; then echo "OK     $t"; else echo "FALHA  $t (ver /tmp/teste_$t.txt)"; F=1; fi
done
exit $F
