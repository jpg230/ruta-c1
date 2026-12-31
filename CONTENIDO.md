# Formato del contenido

Todo el contenido son archivos JSON en `content/`. Para añadir algo basta con crear el archivo: el nombre debe coincidir con su `id`. El esquema completo está en `src/content/schema.ts` y `npm run content` comprueba cada archivo e indica qué falla. La compilación se detiene si hay un error.

| Carpeta o archivo | Qué contiene |
|---|---|
| `content/exercises/` | Un ejercicio de examen por archivo (`rue1-001`, `lis3-002`…) |
| `content/grammar/` | Un tema por archivo, con teoría y al menos 15 ejercicios |
| `content/lists/irregular-verbs.json` | Verbos irregulares |
| `content/lists/phrasal-verbs.json` | Phrasal verbs. `note` se ve siempre en la lista: resérvalo para distinguirlo de otro o para un error frecuente. `use` recoge matices y solo aparece al abrir la entrada |
| `content/lists/collocations.json`, `connectors.json`, `vocabulary.json` | Mismo formato: `en`, `es`, `example` con la expresión en **negrita**, `topic` (el grupo en que se muestra), y si hace falta `register` y `note` |
| `content/lists/word-families.json` | Familias: `base`, `es`, `noun`, `verb`, `adj`, `adv`. El `example` marca en negrita una forma derivada, que es la que se pregunta en el repaso |
| `content/lists/confusables.json` | Grupos de 2 a 4 palabras (`items`), cada una con un ejemplo en el que solo cabe ella |
| `content/writing/` | Tareas de Writing |
| `content/speaking/` | Juegos de Speaking; las fotos van en `public/photos/` |
| `content/level-test.json` | Prueba de nivel: preguntas de lengua (`band` B2 o C1), una lectura y dos escuchas |

## Ejercicios de examen

Campos comunes: `id`, `part`, `level` (`examen` o `exigente`), `title`, `topic` y, si se reserva a un simulacro, `mock: true`. Cada pregunta lleva `n` (desde 1), `why` (por qué es correcta) y `others` (por qué no las demás: un objeto por letra o un solo texto). `grammar` enlaza con un tema.

Los simulacros son los ejercicios `-m1`, `-m2` y `-m3`: llevan `mock: true`, no salen en la práctica y el simulacro aparece cuando están todas sus partes (y, en Listening, sus audios).

| `part` | Particularidades |
|---|---|
| `rue1` | `text` con huecos `{{0}}` (ejemplo) a `{{8}}`; `options` (4) y `answer` por letra |
| `rue2` | `example` y, por pregunta, `answers` con todas las palabras válidas |
| `rue3` | Como `rue2`, más `stem` (palabra de partida) |
| `rue4` | `lead`, `key`, `before`, `after` y `sets`: cada conjunto combina cualquier `first` con cualquier `second`; cada mitad vale un punto |
| `rue5` | `intro`, `text`, 6 preguntas con 4 opciones y `evidence` |
| `rue6` | `sections` A–D, 4 preguntas |
| `rue7` | `text` mezcla párrafos y números de hueco; `options` A–G; `spare` explica el sobrante |
| `rue8` | `lead` (inicio común de las preguntas), `sections`, 10 preguntas |
| `lis1` | Tres `extracts`, cada uno con `audio`, `speakers`, `script`, `context` y 2 preguntas |
| `lis2` | `heading`, y por pregunta `before`, `after`, `answers` |
| `lis3` | 6 preguntas con 4 opciones |
| `lis4` | `tasks` (2, con 8 opciones); preguntas 1–5 de la primera y 6–10 de la segunda |

- `evidence` son citas **exactas** del texto o del guion: se resaltan en la corrección.
- En `answers` basta una forma: se admiten solas las contracciones, la grafía británica o americana y las mayúsculas.
- En los textos en español se puede usar `**negrita**` y `*cursiva*`.

## Audios

En `script`, cada turno tiene `s` (quién habla), `t` (texto), `gap` (pausa previa, en segundos) `say` si la voz debe leerlo de otra forma y `mood` si se dice con un ánimo marcado (`alegre`, `divertido`, `molesto` o `triste`; esta última, de momento, suena como la voz normal). `speakers` asigna nombre, voz (una de las muestras de `tools/audio/voces`) y, si hace falta, `speed`.

Los audios se generan con el flujo «Audios» de GitHub Actions, que solo rehace los que han cambiado, cada uno en una máquina, y los comprueba con Whisper. Tarda entre 15 minutos y una hora larga:

1. `gh workflow run Audios`
2. `gh run download -n audios -D .cache/audios`
3. Revisar `report.json` y copiar los `.mp3` y `manifest.json` a `public/audio/`.

Un Listening sin su audio no se muestra en la app; el validador lo avisa.

## Revisión a ciegas

`node scripts/content.ts --blind CARPETA` exporta los ejercicios sin soluciones. Quien los resuelva deja un JSON `{ "rue1-001": { "1": "C" } }`, y `node scripts/content.ts --check ARCHIVO` lo compara con la clave. `--report` muestra extensiones y reparto de letras.
