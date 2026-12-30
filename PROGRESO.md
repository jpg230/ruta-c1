# Progreso

**Estado: primera entrega en curso. Todavía no está lista para el visto bueno.**

Para continuar en otro ordenador: clonar `https://github.com/jpg230/ruta-c1`, copiar dentro `prompt-app-ingles-c1.md` (no está en el repositorio a propósito), ejecutar `npm install` y leer este archivo.

## Primera entrega

| Bloque | Estado |
|---|---|
| Consulta del formato oficial y de las muestras | hecho |
| Esquema del contenido, validador (`npm run content`) y puntuación | hecho |
| 24 ejercicios de examen (dos por parte: `001` examen, `002` exigente) | hecho, resueltos a ciegas y corregidos |
| 4 temas de gramática (65 ejercicios) | hecho, resueltos a ciegas y corregidos |
| 40 verbos irregulares y 40 phrasal verbs | hecho |
| Tarea de Writing con modelo comentado (`essay-001`) | hecho |
| Guiones de los 12 audios de Listening | hecho (dentro de cada `lis*.json`) |
| Audios de Listening | **pendiente**: se generan en GitHub Actions (ver abajo) |
| Juego de Speaking y sus 6 fotografías libres | **pendiente** |
| Aplicación: pantallas, motor, repaso, progreso, PWA | **en curso** |
| Pruebas unitarias | **pendiente** |
| Pruebas con navegador (390 y 1280 px) y capturas | **pendiente** |
| Publicación en GitHub Pages y comprobación en la dirección real | **pendiente** |
| `DECISIONES.md`, `CALIDAD.md`, `CONTENIDO.md`, `README.md` | **pendiente** |

## Audios: cómo generarlos

No hace falta generarlos en el ordenador. El flujo «Audios» (`.github/workflows/audio.yml`) usa Kokoro-82M y comprueba cada audio con Whisper.

1. `gh workflow run Audios`
2. Al terminar: `gh run download -n audios -D .cache/audios`
3. Revisar `report.json` (duración, silencios y diferencias con el guion).
4. Copiar los `.mp3` y `manifest.json` a `public/audio/` y ejecutar `npm run content`.

Solo se regeneran los audios cuyo guion o voces hayan cambiado.

## Segunda entrega

Sin empezar. No comienza hasta que la primera esté aprobada.
