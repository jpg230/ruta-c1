// Configuración web de Firebase. Es pública: lo que protege los datos son las reglas (firestore.rules).
// Mientras valga `null`, la app funciona sin cuentas y no se enseña el botón de entrar.
// Pasos para activarla: CUENTAS.md
export type FirebaseConfig = { apiKey: string; authDomain: string; projectId: string; appId: string }

const config: FirebaseConfig | null = null

/** `VITE_EMULADOR=1` compila una versión de pruebas que habla con el emulador local. */
export const emulator = !!import.meta.env.VITE_EMULADOR
export const firebaseConfig: FirebaseConfig | null = emulator ? { apiKey: 'demo', authDomain: 'localhost', projectId: 'demo-ruta-c1', appId: 'demo' } : config
