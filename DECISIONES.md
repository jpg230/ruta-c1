# Decisiones

## Formato del examen
- El formato del encargo coincide con la web oficial.
- **Contracciones en la parte 4.** El *Handbook* dice que no se aceptan, pero la clave de la muestra oficial sí las admite. Se aceptan y cuentan como las palabras que representan.
- **Parte 8:** entre cuatro y seis secciones, como en el *Handbook*.
- **Tiempo orientativo por parte:** Cambridge no lo fija; se reparten los 90 minutos según la carga de cada una.
- **Modo examen de Listening:** 15 s de lectura por extracto en la parte 1, 45 s en la 2, 70 s en la 3 y 45 s en la 4.

## Audios
- **Se generan en GitHub Actions y no en el ordenador.** Windows bloqueó por directiva de control de aplicaciones el Python del entorno. No se ha intentado esquivar el bloqueo. En un repositorio público el servicio es gratuito, y el modelo es el mismo: Kokoro-82M.
- La app descarga cada audio entero la primera vez y lo guarda. Así funciona después sin conexión.
- Un Listening sin audio no se muestra.

## Aplicación
- **Rutas con `#`:** GitHub Pages no permite redirigir rutas interiores, y así recargar nunca falla.
- **Pantalla recordada:** al abrir se recupera la última, con Inicio debajo en el historial para que «atrás» no cierre la app.
- **Deslizar para volver** ignora los primeros 24 píxeles (son del sistema), las tablas que se desplazan, los campos y la selección de texto.
- **El cronómetro no corta el ejercicio:** avisa al llegar a cero y sigue contando.
- **Tema dominado:** último intento con un 85 % o más.
- **Estimación de Cambridge:** media de los tres últimos intentos de cada parte, ponderada por puntos. Entre 200 y 210 se interpola hasta la puntuación máxima. No se da nota global.
- **Repaso:** FSRS con un 90 % de retención. Si se falla algo ya aprendido, cuenta como olvido.
- **Borrados del repaso:** se guardan como marca, para que una copia antigua no los devuelva.
- **Grabaciones de Speaking:** solo en memoria; se borran al cambiar de parte, salvo que las guardes.
- **Repaso, estadísticas y fusión** son funciones puras, preparadas para la sincronización de la segunda entrega. Por ahora no aparece ningún botón de entrar.

## Diseño
- Identidad basada en las marcas de sendero: verde pino, amarillo de baliza y ejercicios como hitos de un camino.
- Literata para los textos largos y Atkinson Hyperlegible Next para la interfaz, por su legibilidad.

## Fotografías
- De Wikimedia Commons, con licencia libre y atribución visible. Openverse rechazaba las consultas automáticas.

## Pruebas
- En el equipo de desarrollo se usa Edge, ya instalado, en lugar del navegador de Playwright.
