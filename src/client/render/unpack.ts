// Model files are gzipped (see assets/pack.ts). A server may have unpacked one already, so the first bytes decide.
export async function unpack(res: Response): Promise<ArrayBuffer> {
  const raw = await res.arrayBuffer(), b = new Uint8Array(raw)
  if (b[0] !== 0x1f || b[1] !== 0x8b) return raw
  if (typeof DecompressionStream !== 'undefined') return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  // Phones from before 2023.
  const { gunzipSync } = await import('three/examples/jsm/libs/fflate.module.js')
  return gunzipSync(b).buffer as ArrayBuffer
}
