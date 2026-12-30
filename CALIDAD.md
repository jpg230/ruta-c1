# Calidad de los ejercicios

## Qué hace difíciles las muestras oficiales

Observado en el *Handbook* y las muestras gratuitas de Cambridge. Se han usado solo como referencia de nivel; no se ha copiado ni adaptado nada.

| Parte | Extensión aproximada | Dónde está la dificultad |
|---|---|---|
| 1 | 150-180 palabras | Las cuatro opciones comparten significado; decide la collocation, la preposición o el matiz |
| 2 | 150-180 | Palabras gramaticales dentro de expresiones, no solo artículos y preposiciones sueltas |
| 3 | 150-180 | Prefijos negativos, plurales y cambios internos que obligan a entender la frase |
| 4 | 3-6 palabras por respuesta | Dos cambios a la vez, normalmente uno gramatical y otro léxico |
| 5 | unas 770 | Actitud, inferencia y finalidad; las opciones incorrectas recogen algo que el texto sí dice |
| 6 | unas 560 en cuatro textos | Encontrar quién coincide o discrepa sobre un asunto que cada texto trata de pasada |
| 7 | unas 780 con párrafos | Referencias, tiempos y conectores; el párrafo sobrante trata del mismo tema |
| 8 | 650-700 | La pregunta parafrasea; hay ideas parecidas en varias secciones |
| Listening 1 | un minuto por extracto | Postura y acuerdo, no datos |
| Listening 2 | unas 490 | Se mencionan varias palabras del mismo campo y solo una responde |
| Listening 3 | unas 830 | Opiniones matizadas y rectificaciones |
| Listening 4 | unas 610 | Dos tareas a la vez; cada hablante roza varias opciones |

## Revisión de la primera entrega

Cada ejercicio se resolvió en una pasada independiente, con subagentes que no veían las soluciones.

| | Preguntas | Coinciden con la clave |
|---|---|---|
| Primera pasada: 24 ejercicios de examen y 4 temas de gramática | 237 | 237 |
| Segunda pasada: 16 ejercicios de examen modificados | 118 | 118 |

- **Revisados:** 24 ejercicios de examen y 65 de gramática.
- **Corregidos:** 20 ejercicios de examen y los 4 temas. Que la clave coincidiera no bastó: los revisores señalaron opciones incorrectas defendibles, enunciados mejorables, datos dudosos y cinco ejercicios más fáciles que la muestra oficial (`rue2-001`, `rue4-001`, `lis2-001`, `lis3-001`, `lis4-001`), que se endurecieron.
- **Descartados:** ninguno.
- **Sin segunda pasada:** `rue2-002`, `rue4-002`, `lis1-001` y los temas de gramática, porque después de la primera solo tuvieron cambios menores o respuestas admitidas añadidas.
- **Speaking y Writing:** tienen comprobación mecánica, no revisión independiente.

Los revisores son modelos de lenguaje: detectan claves erróneas y ambigüedades, pero no sustituyen el juicio de un profesor sobre el nivel.

## Comprobación mecánica

`npm run content` verifica en cada compilación número de preguntas, extensión, límite de palabras de la parte 4, reparto de letras, identificadores únicos, textos repetidos, que las citas existan y que la propia clave obtenga la puntuación máxima.

## Audios

Los 12 audios se transcribieron con Whisper `small.en` y se compararon con el guion.

| | Resultado |
|---|---|
| Diferencias con el guion | entre 0 % y 2,9 %; casi todas son cifras o grafías («forty» y «40») |
| Cortes o silencios anómalos | ninguno |
| Ritmo | entre 176 y 198 palabras por minuto |

Ocho se regeneraron porque la primera versión superaba en varios casos las 200 palabras por minuto. La naturalidad de las voces no se ha juzgado de oído.
