// Uploadthing — 2 Go gratuits, sans CB.
// Deux usages dans ce module :
//   1. `uploadRouter`  — définition FileRouter à monter dans une app Next.js/Express
//                        (importée par une éventuelle UI future).
//   2. `uploadFile()`  — helper direct côté Node pour les scripts de test et
//                        l'intégration (ex. bob-actions.js qui attache un PDF).

import { createUploadthing } from 'uploadthing/server'
import { UTApi } from 'uploadthing/server'
import 'dotenv/config'

const f = createUploadthing()

// --- 1. FileRouter (pour une app web) -----------------------------------
export const uploadRouter = {
  taskAttachment: f({
    image: { maxFileSize: '4MB', maxFileCount: 1 },
    pdf:   { maxFileSize: '8MB', maxFileCount: 1 },
  })
    .middleware(async ({ req }) => {
      const token = req.headers.get('authorization')?.replace('Bearer ', '')
      if (!token) throw new Error('Non authentifié')
      return { token }
    })
    .onUploadComplete(async ({ file }) => {
      console.log('Fichier uploadé :', file.url)
      return { url: file.url, name: file.name }
    }),
}

// --- 2. Upload direct côté Node (scripts / intégration) -----------------
let _utapi = null
function getUTApi() {
  if (!process.env.UPLOADTHING_SECRET) {
    throw new Error('UPLOADTHING_SECRET manquant dans .env')
  }
  if (!_utapi) _utapi = new UTApi({ token: process.env.UPLOADTHING_SECRET })
  return _utapi
}

/**
 * Upload un File/Blob vers Uploadthing et retourne { url, name }.
 * Pour lire un fichier local depuis un script Node :
 *   import { readFile } from 'node:fs/promises'
 *   const buf = await readFile('./demo.pdf')
 *   const file = new File([buf], 'demo.pdf', { type: 'application/pdf' })
 *   const { url, name } = await uploadFile(file)
 */
export async function uploadFile(file) {
  const utapi = getUTApi()
  const res = await utapi.uploadFiles(file)
  if (res.error) throw res.error
  return { url: res.data.url, name: res.data.name }
}

export async function deleteFile(fileKey) {
  const utapi = getUTApi()
  await utapi.deleteFiles(fileKey)
}
