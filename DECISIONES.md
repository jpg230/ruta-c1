# Decisiones

## Formato del examen
- El formato del encargo coincide con la web oficial.
- **Contracciones en la parte 4.** El *Handbook* dice que no se aceptan, pero la clave de la muestra oficial sí las admite. Se aceptan y cuentan como las palabras que representan.
- **Parte 8:** entre cuatro y seis secciones, como en el *Handbook*.
- **Tiempo orientativo por parte:** Cambridge no lo fija; se reparten los 90 minutos según la carga de cada una.
- **Modo examen de Listening:** 15 s de lectura por extracto en la parte 1, 45 s en la 2, 70 s en la 3 y 45 s en la 4.

## Audios
- **Se generan en GitHub Actions y no en el ordenador.** Windows bloqueó por directiva de control de aplicaciones el Python del entorno. No se ha intentado esquivar el bloqueo. En un repositorio público el servicio es gratuito.
- **Qwen3-TTS (1.7B, Apache 2.0) en lugar de Kokoro.** Al usuario las voces de Kokoro le sonaron robóticas. Con el mismo diálogo se compararon Kokoro, Chatterbox, Chatterbox Turbo y dos tamaños de Qwen3-TTS: Qwen tuvo la mejor naturalidad estimada (4,50 frente a 4,29 de Kokoro) y más variación de entonación (3,95 frente a 3,02 semitonos), con el texto igual de fiel.
- **Voces de referencia del corpus VCTK (CC BY 4.0).** Las voces inventadas por Qwen a partir de una descripción salían con acento americano. De 24 hablantes de VCTK se eligieron 11 que conservan el acento británico al imitarlos y dos americanos.
- **Voces más expresivas.** El usuario aprobó las voces y pidió más alegría. Se compararon otras seis maneras: subir la temperatura de Qwen, Chatterbox con tres grados de exageración, Chatterbox Turbo, CosyVoice 3 (perdía el acento británico) y Qwen a partir de una toma emotiva de la misma voz. Ganó la última. Medida después con las 12 voces y frases nuevas, es igual de natural (4,49 frente a 4,42) y tiene más energía (0,50 frente a 0,38), pero el medidor no aprecia más alegría (0,31 frente a 0,32) y la voz se parece algo menos a la original (0,71 frente a 0,81): se gana viveza más que alegría. Cada voz tiene una muestra alegre y otra molesta, hechas con Chatterbox (MIT) sobre la de VCTK y elegidas entre seis por ánimo y parecido con la original (`tools/audio/emocion.py`). La alegre de p236 se cambió a mano, porque la elegida perdía el acento británico: si se rehacen las muestras, hay que volver a medirlo. Cada intervención del guion lleva su ánimo en `mood`; la mayoría no lo lleva, porque una conversación normal no es siempre efusiva.
- La app descarga cada audio entero la primera vez y lo guarda. Así funciona después sin conexión.
- Un Listening sin audio no se muestra.
- **Guion durante la escucha:** el encargo lo daba solo al terminar; el usuario pidió poder leerlo mientras suena. Está cerrado por defecto y solo en modo práctica. Se resalta lo que suena y se puede saltar a cualquier intervención. Un intento con el guion abierto se guarda y sus fallos van al repaso, pero no cuenta en el nivel estimado.

## Listas de estudio
- **Verbos irregulares:** todos seguidos de la A a la Z; la agrupación por tipos es opcional.
- **Phrasal verbs:** inglés, español y ejemplo siempre a la vista. La nota que distingue uno de otro solo aparece donde hace falta.
- **Definición, pronunciación y matices** se abren al tocar la fila. En el móvil, también los botones de escuchar y añadir al repaso, para que la lista quede limpia.
- **Vocabulario de C1:** se retiraron las palabras de nivel B1-B2 que ya se dan por sabidas (*password*, *journalist*).
- **Repaso de las listas nuevas:** se completa la frase de ejemplo, como en Use of English; en las familias, a partir de la palabra base.
- **Temas y listas** se separan con un selector, porque con 19 temas las listas quedaban muy abajo en el móvil.
- **La pronunciación de las listas** usa la voz del dispositivo; se prefieren las neuronales y, entre ellas, la británica.

## Aplicación
- **Rutas con `#`:** GitHub Pages no permite redirigir rutas interiores, y así recargar nunca falla.
- **Práctica de examen por partes:** un selector enseña una parte cada vez, con lo hecho en cada una. Inicio propone siempre la parte menos practicada.
- **Pantalla recordada:** al abrir se recupera la última, con Inicio debajo en el historial para que «atrás» no cierre la app.
- **Deslizar para volver** ignora los primeros 24 píxeles (son del sistema), las tablas que se desplazan, los campos y la selección de texto.
- **El cronómetro no corta el ejercicio:** avisa al llegar a cero y sigue contando.
- **Tema dominado:** último intento con un 85 % o más.
- **Estimación de Cambridge:** media de los tres últimos intentos de cada parte, ponderada por puntos. Entre 200 y 210 se interpola hasta la puntuación máxima. No se da nota global.
- **Repaso:** FSRS con un 90 % de retención. Si se falla algo ya aprendido, cuenta como olvido.
- **Borrados del repaso:** se guardan como marca, para que una copia antigua no los devuelva.
- **Grabaciones de Speaking:** solo en memoria; se borran al cambiar de parte, salvo que las guardes.

## Simulacros y prueba de nivel
- **Reading y Use of English:** 90 minutos con cuenta atrás; al agotarse se corrige solo. Se puede saltar de una parte a otra y seguir otro día.
- **Listening:** las cuatro partes seguidas, con dos escuchas y sin controles de reproducción.
- **El contenido de los simulacros es exclusivo** y no aparece en la práctica por partes.
- **Prueba de nivel:** 24 preguntas de lengua, 4 de lectura y 4 de escucha. Orienta sobre por dónde empezar; no da una nota de Cambridge.

## Cuentas y sincronización
- **Una sola colección, `users/{uid}/data`,** con cada fila guardada como texto JSON. Las reglas quedan cortas y fáciles de revisar.
- **Sin cola de envíos:** cada dispositivo recuerda qué versión de cada fila tiene en común con la nube y sube las que han cambiado. Un corte a mitad no pierde ni duplica nada.
- **Los intentos nunca se pisan** (cada uno tiene su identificador). En el resto gana lo más reciente. Si un texto de Writing se cambia sin conexión en dos sitios, se conservan las dos versiones.
- **Los ejercicios a medias no se sincronizan:** el encargo pide guardar al terminar.
- **Al cerrar sesión, el progreso se queda en el dispositivo.** Si después entra otra persona, la app avisa antes de quitarlo.
- **Firebase solo se descarga** en quien abre Ajustes o ya tiene la sesión iniciada, y solo si hay configuración.

## Diseño
- Identidad basada en las marcas de sendero: verde pino, amarillo de baliza y ejercicios como hitos de un camino.
- Literata para los textos largos y Atkinson Hyperlegible Next para la interfaz, por su legibilidad.

## Fotografías
- De Wikimedia Commons, con licencia libre y atribución visible. Openverse rechazaba las consultas automáticas.
- No se descargan al instalar la app: se guardan la primera vez que se ven.

## Pruebas
- En el equipo de desarrollo se usa Edge, ya instalado, en lugar del navegador de Playwright.
