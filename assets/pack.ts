// Model files are stored gzipped, a third of the size: web servers do not squeeze .glb files on the way out by themselves.
// The game unpacks them in src/client/render/unpack.ts.
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { NodeIO, type Document } from '@gltf-transform/core'

export const writePacked = async (path: string, doc: Document) => writeFileSync(path, gzipSync(await new NodeIO().writeBinary(doc), { level: 9 }))
