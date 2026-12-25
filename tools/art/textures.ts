// Quiet seamless textures, drawn pixel by pixel from noise that wraps at the edges.
const SIZE = 512
const hash = (x: number, y: number, n: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453; return s - Math.floor(s) }
/** Smooth noise with `cells` lumps across the picture, -1 to 1. */
function noise(x: number, y: number, cx: number, cy: number, n: number) {
  const u = (x / SIZE) * cx, v = (y / SIZE) * cy, i = Math.floor(u), j = Math.floor(v), s = (t: number) => t * t * (3 - 2 * t), a = s(u - i), b = s(v - j)
  const at = (p: number, q: number) => hash(((p % cx) + cx) % cx, ((q % cy) + cy) % cy, n)
  return ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b) * 2 - 1
}
const KINDS: Record<string, (x: number, y: number) => [number, number, number]> = {
  // Printed poster stock: soft blotches, fibres, a few flecks.
  paper(x, y) {
    const k = noise(x, y, 4, 4, 1) * 3 + noise(x, y, 11, 11, 2) * 2.4 + noise(x, y, 90, 34, 3) * 2.2 + noise(x, y, 256, 256, 4) * 2.6 - (hash(x >> 1, y >> 1, 9) > 0.9985 ? 26 : 0)
    return [233 + k, 218 + k, 190 + k * 1.1]
  },
  // Four painted planks with grain, gaps and nails.
  crate(x, y) {
    const n = y >> 7, down = y & 127, gap = down < 3 ? -58 : down < 6 ? 15 : down > 124 ? -26 : 0
    const nail = [40, 472].some((c) => [30, 98].some((r) => Math.hypot(x - c - (n % 2) * 4, down - r) < 4.2)) ? -50 : 0
    const grain = noise(x, y, 7, 96, 11 + n) * 6 + noise(x, y, 18, 256, 21) * 5 + noise(x, y, 3, 8, 31) * 5
    const k = gap + nail + grain + (hash(n, 0, 5) - 0.5) * 14
    return [163 + k, 122 + k * 0.92, 84 + k * 0.8]
  },
  // Tent canvas: a plain weave with uneven threads.
  canvas(x, y) {
    const over = ((x >> 2) + (y >> 2)) & 1, across = Math.sin(((x & 3) + 0.5) / 4 * Math.PI), along = Math.sin(((y & 3) + 0.5) / 4 * Math.PI)
    const k = (over ? along : across) * 11 - 7 + noise(x, y, over ? 6 : 128, over ? 128 : 6, 41) * 5 + noise(x, y, 5, 5, 42) * 4
    return [214 + k, 200 + k, 166 + k]
  },
}
export function texture(canvas: HTMLCanvasElement, kind: string) {
  canvas.width = canvas.height = SIZE
  const g = canvas.getContext('2d')!, img = g.createImageData(SIZE, SIZE)
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) img.data.set([...KINDS[kind](x, y), 255], (y * SIZE + x) * 4)
  g.putImageData(img, 0, 0)
}
