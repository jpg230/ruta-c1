# Ruta C1

Aplicación web instalable y gratuita para preparar el C1 Advanced: gramática, Reading and Use of English, Listening, Writing y Speaking. Funciona en el móvil y en el ordenador, también sin conexión, y guarda el progreso en el propio dispositivo.

**https://jpg230.github.io/ruta-c1/**

Proyecto independiente, sin vinculación con Cambridge University Press & Assessment. Textos, preguntas y audios originales.

## Desarrollo

Hace falta Node 24 o posterior.

```
npm install
npm run dev        # servidor local
npm run content    # valida el contenido y genera el índice
npm test           # pruebas unitarias
npm run build
npm run e2e        # pruebas de navegador sobre la compilación
npm run emulador    # reglas y sincronización con el emulador de Firebase (Java 21)
npm run e2e:cuentas # entrar con Google y sincronizar, también con el emulador
npm run capturas   # con CAPTURAS=1: capturas de todas las pantallas en capturas/
```

Las pruebas de navegador usan el de Playwright (`npx playwright install chromium`) o uno ya instalado: `NAVEGADOR=msedge` o `NAVEGADOR=chrome`. Con `URL_APP=https://jpg230.github.io/ruta-c1/` se prueba la dirección publicada.

Cada cambio en `main` se valida, se prueba y se publica solo en GitHub Pages.

- [CONTENIDO.md](CONTENIDO.md): cómo añadir ejercicios, temas y listas sin tocar el código
- [CALIDAD.md](CALIDAD.md): nivel de los ejercicios y revisiones hechas
- [DECISIONES.md](DECISIONES.md): decisiones tomadas y su motivo
- [PROGRESO.md](PROGRESO.md): hecho y pendiente

El código tiene licencia MIT. Cada fotografía conserva la suya, indicada en la app y en `content/speaking/`. Voces: sintéticas, creadas con Qwen3-TTS (Apache 2.0) a partir de muestras adaptadas del corpus CSTR VCTK 0.92 (CC BY 4.0), algunas de ellas con Chatterbox (MIT); ver [`tools/audio/voces`](tools/audio/voces/LEEME.md).
