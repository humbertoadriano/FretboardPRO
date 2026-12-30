#!/bin/sh
# extrae la librería chordlab de index.html a cl-lib.js (para correr run.js / eval.js en node)
awk '/<script id="cl-lib">/{f=1;next} /<\/script>/{if(f){exit}} f' "${1:-index.html}" > "${2:-cl-lib.js}"
