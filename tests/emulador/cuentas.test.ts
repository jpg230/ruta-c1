import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app'
import { connectAuthEmulator, GoogleAuthProvider, initializeAuth, inMemoryPersistence, signInWithCredential } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore/lite'
import { collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { cases } from '../sync.ts'

vi.stubEnv('VITE_EMULADOR', '1')
const { firestoreRemote } = await import('../../src/lib/cloud.ts')
let env: RulesTestEnvironment
const apps: FirebaseApp[] = []
beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-ruta-c1', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } }) })
afterAll(async () => { await env.cleanup(); await Promise.all(apps.map(deleteApp)) })

/** Un dispositivo con la sesión de Google iniciada de verdad, contra el emulador y con las reglas puestas. */
async function login(sub: string) {
  const app = initializeApp({ apiKey: 'demo', authDomain: 'localhost', projectId: 'demo-ruta-c1' }, `app${apps.length}`)
  apps.push(app)
  const auth = initializeAuth(app, { persistence: inMemoryPersistence }), fs = getFirestore(app)
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); connectFirestoreEmulator(fs, '127.0.0.1', 8080)
  const { user } = await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub, email: `${sub}@example.com`, email_verified: true })))
  return { uid: user.uid, remote: firestoreRemote(fs, user.uid), as: (uid: string) => firestoreRemote(fs, uid) }
}

describe('reglas', () => {
  const row = { table: 'attempts', id: '1', stamp: 1, json: '{}', at: serverTimestamp() }
  const of = (uid?: string) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore()
  it('cada uno lee y escribe lo suyo', async () => {
    await assertSucceeds(setDoc(doc(of('ana'), 'users/ana/data/1'), row))
    await assertSucceeds(getDoc(doc(of('ana'), 'users/ana/data/1')))
    await assertSucceeds(getDocs(collection(of('ana'), 'users/ana/data')))
  })
  it('nadie lee, escribe, borra ni lista lo de otro', async () => {
    for (const fs of [of('luis'), of()]) {
      await assertFails(getDoc(doc(fs, 'users/ana/data/1')))
      await assertFails(getDocs(collection(fs, 'users/ana/data')))
      await assertFails(getDocs(collectionGroup(fs, 'data')))
      await assertFails(setDoc(doc(fs, 'users/ana/data/2'), row))
      await assertFails(setDoc(doc(fs, 'users/ana/data/1'), { ...row, stamp: 9 }))
      await assertFails(deleteDoc(doc(fs, 'users/ana/data/1')))
    }
  })
  it('no se admite nada fuera de sitio ni con otra forma', async () => {
    const fs = of('ana'), at = doc(fs, 'users/ana/data/3')
    await assertFails(setDoc(doc(fs, 'users/ana'), { a: 1 }))
    await assertFails(setDoc(doc(fs, 'otra/cosa'), { a: 1 }))
    await assertFails(setDoc(at, { ...row, extra: 1 }))
    await assertFails(setDoc(at, { ...row, table: 'otra' }))
    await assertFails(setDoc(at, { ...row, json: 'x'.repeat(200001) }))
    await assertFails(setDoc(at, { ...row, at: new Date(0) }))
  })
})

describe('dos personas', () => {
  it('no pueden ver ni tocar lo del otro desde la app', async () => {
    const ana = await login('ana'), luis = await login('luis')
    await ana.remote.push([{ table: 'attempts', id: 'secreto', stamp: 1, json: '{"id":"secreto"}' }])
    expect((await luis.remote.pull(0)).rows).toEqual([])
    await expect(luis.as(ana.uid).pull(0)).rejects.toMatchObject({ code: 'permission-denied' })
    await expect(luis.as(ana.uid).push([{ table: 'attempts', id: 'x', stamp: 1, json: '{}' }])).rejects.toMatchObject({ code: 'permission-denied' })
    expect((await ana.remote.pull(0)).rows).toHaveLength(1)
  })
})

describe('la misma persona en dos dispositivos', async () => {
  // Cada caso, con una cuenta nueva.
  const accounts = await Promise.all(Array.from({ length: 12 }, (_, i) => login(`persona${i}`)))
  let i = 0
  cases(() => accounts[i++].remote)
})
