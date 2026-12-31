# Activar las cuentas

La app funciona entera sin cuenta. Con estos pasos aparece en Ajustes el botón «Entrar con Google» y el progreso se comparte entre el móvil y el ordenador. Todo cabe en el plan gratuito **Spark**: no hay que dar una tarjeta en ningún momento. Si la consola te propone pasar a **Blaze**, di que no.

## En la consola de Firebase

1. Entra en https://console.firebase.google.com con tu cuenta de Google y pulsa **Crear un proyecto**. Ponle un nombre, por ejemplo `ruta-c1`. Desactiva Google Analytics y cualquier ayuda de IA que ofrezca: no hacen falta.
2. En el menú, **Compilación → Authentication → Comenzar**. En **Método de acceso**, elige **Google**, actívalo, escoge tu correo como correo de asistencia y guarda.
3. En la misma sección, **Configuración → Dominios autorizados → Agregar dominio**: escribe `jpg230.github.io` y agrégalo. Sin este paso, Google rechaza la entrada.
4. **Compilación → Firestore Database → Crear base de datos**. Edición **Standard**, ubicación `eur3 (europe-west)` y **modo de producción**. La ubicación no se puede cambiar después.
5. En Firestore, pestaña **Reglas**: borra lo que haya, pega entero el archivo [`firestore.rules`](firestore.rules) y pulsa **Publicar**. Es lo que impide que nadie vea los datos de otro.
6. Rueda dentada → **Configuración del proyecto → General → Tus apps**, icono **</>** (web). Ponle un nombre, **no** marques Firebase Hosting y pulsa **Registrar app**. Verás un bloque `const firebaseConfig = { … }`.

## Lo que hay que pegar

De ese bloque, estos cuatro datos, en [`src/firebase.config.ts`](src/firebase.config.ts) en lugar de `null`:

```ts
const config: FirebaseConfig | null = {
  apiKey: '…',
  authDomain: '….firebaseapp.com',
  projectId: '…',
  appId: '…',
}
```

No son secretos: viajan en cualquier web que use Firebase, y lo que protege los datos son las reglas del paso 5. Al subir el cambio a `main`, la app se publica sola con las cuentas activadas.

## Qué se guarda

En `users/{uid}/data`, una fila por intento terminado, tarjeta de repaso, pregunta dudosa, texto de Writing y tema abierto. No se suben los ejercicios a medias ni las grabaciones de Speaking. «Borrar todo», en Ajustes, borra también lo de la cuenta.

El plan gratuito permite 20.000 escrituras y 50.000 lecturas al día entre todos los usuarios. Una sesión larga de estudio gasta unas pocas decenas o cientos. Si algún día se superara el límite, la app sigue funcionando y sincroniza al día siguiente; no se cobra nada.

## Comprobaciones

`npm run emulador` (necesita Java 21) levanta el emulador de Firebase y comprueba las reglas, que dos personas no pueden ver lo del otro y que la misma persona en dos dispositivos no pierde nada. `npm test` pasa los mismos casos de sincronización con una nube simulada.
