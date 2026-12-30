---
name: secciones-musicales
description: Identificación de secciones en canciones (intro, estrofa, pre-coro, coro, puente, solo, final) con bases académicas de análisis estructural musical (MIR). Úsala al diseñar, corregir, ajustar o evaluar la división por secciones de Fretboard Pro (CL.sections, CL.nameSections, secciones desde la cifra en Tocar), al revisar por qué una canción sale mal dividida, o al responder qué parte de una canción es cuál.
---

# Secciones de una canción: cómo se encuentran y cómo se sabe si están bien

Meta: que Beto confíe en las secciones que ve. Una sección mal cortada se nota en cuanto suena; por eso aquí manda la
medición contra estructura conocida, no la intuición.

## Honestidad (no negociable)
- El audio solo no alcanza la perfección. En corpus anotados como SALAMI o Harmonix, los métodos sin entrenamiento rondan
  F ≈ 0.5–0.7 en límites a ±3 s y bastante menos a ±0.5 s; los entrenados llegan más alto, y la etiqueta funcional (coro,
  estrofa) es aún más difícil (Nieto et al., 2020).
- Nunca digas que una división es "confiable" sin decir contra qué se midió: canciones sintéticas, corpus académico o la
  estructura que Beto confirmó de oído.
- Lo más confiable no es el audio: es la cifra con encabezados ([Coro], Estrofa 2:) alineada al audio. Si Beto la tiene,
  úsala; si no, dilo y ofrécelo.
- No reproduzcas letras de canciones en reportes ni en pruebas.

## Qué dice la literatura (lo que la app usa y por qué)
1. **Tres principios de estructura** (Paulus, Müller y Klapuri, 2010): *repetición* (lo que vuelve: coros, estrofas),
   *novedad* (dónde cambia la textura: entra la batería, cambia el arreglo) y *homogeneidad* (una sección suena pareja por
   dentro). Un buen método combina los tres; cada uno solo falla en casos distintos.
2. **Matriz de autosimilitud y novedad** (Foote, 2000): comparar cada compás con todos; un kernel de tablero de ajedrez a lo
   largo de la diagonal da una curva que sube en los cambios. Bueno para límites por timbre/energía; malo cuando la
   estrofa y el coro suenan igual.
3. **Agrupamiento espectral** (McFee y Ellis, 2014): grafo de recurrencia de la armonía (k vecinos mutuos, filtro de mediana
   en las diagonales) + continuidad del timbre entre compases vecinos, balanceados; los primeros vectores propios del
   laplaciano agrupados dan un tipo por compás. Es la base de `CL.sections`.
4. **Rasgos de estructura en series de tiempo** (Serrà, Müller, Grosche y Arcos, 2014): los límites salen de cambios en el
   *patrón de repetición* (matriz de retardos), y las letras de comparar *segmentos enteros*. La app compara segmentos
   enteros para asignar letras (v1.3).
5. **Rejilla métrica**: en pop, ~70 % de las secciones duran múltiplos de 4 compases y 3 de 4 repeticiones conservan su
   largo (medido en SALAMI/RWC). La búsqueda de cortes de la app premia 8/4/16 compases y tramos que reaparecen con el
   mismo largo. Un error de pulso o de primer tiempo corre todos los límites: revisa el compás antes de culpar a las secciones.
   **Compás (v1.5, en `CL.chooseMeter`)**: el pulso sale de la red RNN de madmom + DBN (Böck, Krebs y Widmer, 2016), que se
   corre con 3 y con 4 tiempos por compás. Se elige con dos señales independientes, cada una cerca de 1 con el compás
   equivocado: el *acento armónico* (los acordes cambian más en el tiempo 1; Goto y Muraoka, 1999; Papadopoulos y Peeters,
   2011), medido en la mejor fase para que un primer tiempo corrido no lo esconda, y el *contraste* de la activación de
   primer tiempo de la red en los «1» de cada candidato. Puntaje = producto. La v1.4 usaba solo la proporción de cambios en
   los «1» del DBN y leía como 3/4 el rock con acordes anticipados (Persiana Americana).
6. **Nombres funcionales** (Wang, Hung y Smith, 2022; Goto, 2006 para el coro): el coro es la parte que más se repite y
   suena más fuerte; la estrofa es la parte repetida que aparece primero antes del coro; el pre-coro antecede al coro cada
   vez; lo que suena una sola vez es puente; intro y final están en los bordes y no vuelven dentro de la canción.
7. **Cambio de tono** (Goto, 2003, RefraiD; Müller y Clausen, 2007): un coro que vuelve un tono más arriba no se parece al
   original en croma; hay que comparar bajo las 12 transposiciones. La app (v1.4, `CL.keyShift`) busca desde qué compás el
   final repite lo anterior transpuesto y lee ese tramo en el tono original.
8. **Letra** (Mahedero et al., 2005; Watanabe et al., 2016; Fell et al., 2018): el coro es la parte cuya *letra* se repite;
   la estrofa repite la música con letra nueva. Es la señal que usa una persona y resuelve lo que el audio no puede (estrofa
   y coro con los mismos acordes). Con letra sincronizada (LRCLIB o del archivo), la app (v1.4, `CL.lyricBars`) premia
   cortes donde empieza a cantarse una parte o se calla la voz, junta lo que comparte líneas, une estrofas con letra
   distinta si su armonía se parece más que la de estrofa contra coro en esa misma canción, y nombra el Coro por la letra.
9. **Post-coro** (el *post-chorus* del pop; no hay un estudio de referencia tan claro como para el coro): parte que suena justo después de cada coro (un gancho, un «tu ru ru»).
   La app la nombra «Post-coro» cuando cada vez que aparece viene tras el coro.
10. **Anotación y evaluación**: SALAMI (Smith et al., 2011) y Harmonix Set (Nieto et al., 2019) como referencias; métricas
   de `mir_eval` (Raffel et al., 2014): *hit rate* de límites (F a ±0.5 s y ±3 s), F por pares de tramas para las letras y
   entropía condicional normalizada (Lukashevich, 2008). MSAF (Nieto y Bello, 2016) compara métodos con el mismo protocolo.

## Dónde vive en Fretboard Pro
- `index.html`, `<script id="cl-lib">`: `CL.sections(song)` (segmentación + letras), `CL.nameSections` (nombres),
  `CL.SECT` (parámetros), `CL.soundFeatures` (timbre por pulso desde el audio, para canciones analizadas antes de 1.1).
- Interfaz de Tocar: `initSections` (elige la fuente: cifra con encabezados → audio y letra sincronizada; `lyrSections`
  recalcula al llegar o ajustarse la letra), `chartHeads`/`chartSections`
  (secciones desde la cifra), `storeSections` (v2: guarda límites solo si Beto los editó; nombres aparte).
- Datos por canción: `beats`, `beatPos` (1 = primer tiempo), `tex` (13 cepstrales + 12 croma por pulso, cuantizados) y
  `post` (posteriores de acordes). Sin `tex` las secciones solo ven armonía y empeoran mucho (en el banco sintético, F de límites ~0.45 frente a ~0.9).

## Flujo para arreglar o ajustar
1. **Reproduce el fallo** con la canción concreta: pide a Beto el MP3 (o el `.song.json` en un .zip) y qué ve mal, con los
   minutos donde empiezan sus secciones. Esa es la verdad de referencia; anótala en `bench-real/ajuste/NOMBRE.truth.json`
   (una canción con la que se busca el fallo es de ajuste, nunca de validación).
2. **Mide antes de cambiar** con `scripts/`:
   - `scripts/extract-cl-lib.sh index.html cl-lib.js`
   - `python3 scripts/synth.py bench` (8 canciones difíciles) y `PYTHONHASHSEED=0 python3 scripts/synth.py bench2 random:11:12`
     y `... bench3 random:23:12` (validación: no se usa para ajustar).
   - `CL_MODELS=chordlab-modelos.bin node scripts/run.js bench/X.wav bench/X.song.json` (el analizador real en node, ~50 s por canción).
   - `python3 scripts/synth.py bench4 set4` (cambio de tono y post-coro) y `node scripts/addlyr.js bench Lbench 7`
     (letra sintética: el coro repite palabras, cada estrofa trae nuevas).
   - `node scripts/grid.js '{"wl":[1,2,3]}'` prueba combinaciones en todos los bancos a la vez (`SETS=...`, el último pesa como real).
   - `node scripts/eval.js - bench` (límites F con tolerancia de ¾ de compás, letras F por pares, nombres). Con
     `OPT='{"grp":0.8}'` se prueban parámetros de `CL.SECT`.
3. **Cambia una cosa a la vez** y compara en los tres bancos y en las canciones reales. Acepta un cambio solo si no empeora
   la validación. Ajustar solo con canciones sintéticas sobreajusta: ya pasó (elegir el número de tipos por canción mejoró
   un banco y empeoró los otros).
4. **Prueba la interfaz** en la vista previa de Vercel: analizar, editar, renombrar, recargar y volver a abrir.
5. **Mide en el banco real** (`node scripts/eval.js - bench-real/validacion`, con y sin letra) antes de proponer publicar.
6. **Reporta** con números por banco y por canción, qué no se probó (audio real, iPhone) y lo que todavía falla.

## Banco real (bench-real) y protocolo
- `bench-real/CORPUS.md`: canciones reales con estructura anotada por personas (Harmonix Set y las que da Beto),
  separadas en `ajuste/` y `validacion/`, con la grabación exacta de cada anotación y las reglas para aceptar un cambio.
- Ningún parámetro se acepta porque mejora una canción: tiene que no empeorar la validación real ni los bancos sintéticos.
- «Estrellitas y duendes» (en `ajuste/`): v1.3 límites F 0.00, letras F 0.49, nombres 0.64; v1.4 con letra 1.00/0.99/0.99
  (0.82/0.98/0.98 con la letra corrida ±1 s); solo audio 0.48/0.82/0.39. Se usó para ajustar: no prueba nada por sí sola.

## Lo que se sabe que falla (y qué haría falta)
- Sin letra, «Estrellitas» sigue mal (estrofas 3 y 4 sin letra común con las 1 y 2): en grabaciones reales las tomas de
  una misma estrofa cambian de arreglo y el audio no alcanza. La letra sincronizada lo resuelve.
- Con letra, una estrofa de 16 compases se parte en dos estrofas de 8 cuando su música se repite (es la convención de
  Beto; SALAMI a veces la anota como una sola).
- Un puente con letra nueva y acordes muy parecidos a la estrofa puede quedar como estrofa.
- Estrofa y coro con los mismos acordes y arreglo parecido (frecuente en bachata, cumbia, baladas): el audio solo no los
  separa. Solución: secciones desde la cifra con encabezados, o una señal de voz/letra.
- Pre-coro corto pegado a la estrofa cuando siempre aparecen juntos.
- Progresiones rotadas (el coro empieza en el 2.º acorde de la estrofa): la primera estrofa puede cortarse 6/4/6.
- Con grabaciones reales, dos tomas de la misma parte casi nunca se parecen tanto como en las sintéticas: agrupar segmentos
  desde cero dejó «Estrellitas y duendes» con 13 letras. Por eso la reagrupación solo une las letras del agrupamiento por
  compases, nunca las parte. Cualquier umbral de parecido se valida con audio real antes de publicarlo.
- Tempo al doble o a la mitad (Fue y El uno, el dos, el tres salen a ~65 bpm; una base pública da 130 para Fue): la
  activación de pulso de la red apoya el tempo lento y no hay verdad fiable, así que no se corrige. Las secciones se
  miden en compases, así que el corte casi no cambia; sí cambia cuántos compases dura cada parte.
- 6/8 o compases compuestos: la app solo elige entre 3 y 4 tiempos. Con «Cinco siglos igual» las dos señales dan
  ambiguo (ambas por encima de 1 en 3 y en 4).
- La novedad de Foote como término extra de los cortes (`CL.SECT.wn`, apagado) no mejoró en sintéticas; probarla con
  canciones reales anotadas antes de activarla.

## Fuentes
- Fell, M., Nechaev, Y., Cabrio, E. y Gandon, F. (2018). Lyrics segmentation: Textual macrostructure detection using
  convolutions. COLING.
- Foote, J. (2000). Automatic audio segmentation using a measure of audio novelty. IEEE ICME.
- Goto, M. (2003). A chorus-section detecting method for musical audio signals. IEEE ICASSP (RefraiD, con modulación).
- Goto, M. (2006). A chorus section detection method for musical audio signals and its application to a music listening
  station. IEEE Trans. Audio, Speech, and Language Processing, 14(5).
- Lukashevich, H. (2008). Towards quantitative measures of evaluating song segmentation. ISMIR.
- Paulus, J., Müller, M. y Klapuri, A. (2010). Audio-based music structure analysis. ISMIR.
- Smith, J. B. L., Burgoyne, J. A., Fujinaga, I., De Roure, D. y Downie, J. S. (2011). Design and creation of a large-scale
  database of structural annotations. ISMIR (SALAMI).
- Mahedero, J. P. G., Martínez, Á., Cano, P., Koppenberger, M. y Gouyon, F. (2005). Natural language processing of lyrics. ACM Multimedia.
- Müller, M. y Clausen, M. (2007). Transposition-invariant self-similarity matrices. ISMIR.
- McFee, B. y Ellis, D. P. W. (2014). Analyzing song structure with spectral clustering. ISMIR.
- Raffel, C. et al. (2014). mir_eval: A transparent implementation of common MIR metrics. ISMIR.
- Serrà, J., Müller, M., Grosche, P. y Arcos, J. L. (2014). Unsupervised music structure annotation by time series structure
  features and segment similarity. IEEE Trans. Multimedia, 16(5).
- Watanabe, K., Matsubayashi, Y., Orita, N., Okazaki, N., Inui, K., Fukayama, S., Nakano, T., Smith, J. y Goto, M. (2016).
  Modeling discourse segments in lyrics using repeated patterns. COLING.
- Nieto, O. y Bello, J. P. (2016). Systematic exploration of computational music structure research. ISMIR (MSAF).
- Nieto, O. et al. (2019). The Harmonix Set: Beats, downbeats, and functional segment annotations of western popular music. ISMIR.
- Nieto, O., Mysore, G. J., Wang, C., Smith, J. B. L., Schlüter, J., Grill, T. y McFee, B. (2020). Audio-based music
  structure analysis: Current trends, open challenges, and applications. TISMIR, 3(1).
- Wang, J.-C., Hung, Y.-N. y Smith, J. B. L. (2022). To catch a chorus, verse, intro, or anything else: Analyzing a song
  with structural functions. IEEE ICASSP.
