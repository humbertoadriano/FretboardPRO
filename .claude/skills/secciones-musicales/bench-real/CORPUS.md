# Banco real de secciones

La verdad de referencia viene de una persona que escuchó la grabación: anotaciones académicas publicadas o la estructura que
Beto da de una canción que conoce. Nunca del propio detector. El repositorio guarda solo las anotaciones (`*.truth.json`):
ni audio ni letra, que tienen derechos.

## Reglas
- **Dos grupos fijos.** `ajuste/` se puede usar para buscar causas y probar parámetros; `validacion/` solo se mide, nunca se
  mira para elegir un valor. Una canción no cambia de grupo después de usarla.
- **Un cambio se acepta** solo si en `validacion/` no empeora el promedio de ninguna métrica (límites F, letras F, nombres)
  y ninguna canción de validación baja más de 0.10 en alguna; además los bancos sintéticos (`bench*`, con y sin letra)
  no pueden empeorar. Mejorar una sola canción no basta.
- **Reporte por canción**, con y sin letra, y el promedio de cada grupo.
- **Grabación exacta.** La anotación vale para la grabación indicada (duración). Si el MP3 dura más de 5 s distinto, se
  avisa y no se usa hasta comprobar dónde caen las secciones.
- **Letra.** Se toma en la app (LRCLIB) y se guarda solo en la copia local del `.song.json`; se prueba también corrida
  ±0.5 y ±1 s, porque las letras sincronizadas suelen venir algo desfasadas.

## Canciones
Harmonix Set (Nieto et al., 2019; anotaciones con licencia MIT; `scripts/harmonix2truth.js` las convierte).

| Grupo | Canción | Artista | Grabación anotada | Duración |
|---|---|---|---|---|
| ajuste | Estrellitas y duendes | Juan Luis Guerra | MP3 de Beto (estructura dada por él) | 268 s |
| ajuste | Hips Don't Lie | Shakira feat. Wyclef Jean | The Best of Now That's What I Call Music! 10th Anniversary | 216 s |
| ajuste | Rolling in the Deep | Adele | Now That's What I Call Music! 38 | 226 s |
| ajuste | Wonderwall | Oasis | Wonderwall EP | 268 s |
| ajuste | Just the Way You Are | Bruno Mars | Now That's What I Call Music! 37 | 216 s |
| ajuste | Open Arms | Journey | NOW That's What I Call Power Ballads Hits | 199 s |
| ajuste | Teenage Dream | Katy Perry | Now That's What I Call Love | 228 s |
| ajuste | You Belong With Me | Taylor Swift | Now That's What I Call Music! 32 | 228 s |
| validación | She Wolf | Shakira | Now That's What I Call Music! 32 | 186 s |
| validación | Someone Like You | Adele | Now That's What I Call Music! 41 | 282 s |
| validación | Paradise | Coldplay | Now That's What I Call Music! 41 | 277 s |
| validación | Love You Like a Love Song | Selena Gomez & The Scene | Now That's What I Call Music! 41 | 186 s |
| validación | Part of Me | Katy Perry | Now That's What I Call Music! 43 | 213 s |
| validación | Last Friday Night (T.G.I.F.) | Katy Perry | Now That's What I Call Music! 59 | 230 s |
| validación | One More Night | Maroon 5 | Now That's What I Call Music! 44 | 219 s |
| validación | It Will Rain | Bruno Mars | Now That's What I Call Music! 42 | 254 s |

Canciones propias de Beto (su EP, con la estructura que él da) van a `validacion/`: son las mejores referencias porque él
sabe dónde empieza cada parte.

## Compás y tempo (banco de la rejilla métrica)
Para la elección de compás y tempo, que corre los límites de todas las secciones. La verdad viene de fuentes públicas de
tempo (karaoke-version, songbpm, getsongbpm, AcousticBrainz), que a veces dan el doble o la mitad; se anota la fuente.
Audio: los MP3 de Beto (no se guardan en el repo).

| Grupo | Canción | Artista / versión | Compás | Tempo de referencia | v1.4 | v1.5 |
|---|---|---|---|---|---|---|
| ajuste | Persiana Americana | Soda Stereo, oficial | 4 | ~102 (karaoke-version) | 3/4 ✗ | 4/4 ✓ |
| ajuste | Estrellitas y duendes | Juan Luis Guerra | 4 | (Beto) | 4/4 ✓ | 4/4 ✓ |
| ajuste | Oceano | Djavan, en vivo | 3 | ~93 estudio, 3 tiempos (songbpm) | 3/4 ✓ | 3/4 ✓ |
| ajuste | Fue | Soda Stereo, Gira Me Verás Volver | 4 | 130 o 65 (songbpm) | 4/4 ✓ | 4/4 ✓ |
| validación | Juegos de seducción | Soda Stereo, Gira Me Verás Volver | 4 | ~101 (karaoke-version) | 4/4 ✓ | 4/4 ✓ |
| validación | Mi Bendición | Juan Luis Guerra | 4 | 125 (AcousticBrainz) | 4/4 ✓ | 4/4 ✓ |
| validación | God Only Knows | The Beach Boys, Remastered 1996 | 4 | 117 (getsongbpm) | 4/4 ✓ | 4/4 ✓ |
| validación | El uno, el dos, el tres | Mecano | 4 | sin fuente | 4/4 ✓ (casi empate) | 4/4 ✓ |
| sin verdad | Cinco siglos igual | Ricardo Mollo y León Gieco | ¿? | sin fuente | 3/4 | 3/4 (dudoso) |

Las cuatro de ajuste se miraron para diseñar la regla; la regla no tiene parámetros ajustados.

## Estado (30-dic-2026)
Solo «Estrellitas y duendes» tiene audio medido (y se usó para ajustar v1.4, así que no vale como validación). Las demás
esperan su MP3.
