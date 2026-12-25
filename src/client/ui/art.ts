// The pictures rendered from the game's own models (public/art), each with something to show until it is there.
import { h } from './dom.ts'

const BASE = import.meta.env.BASE_URL
export const artSrc = (name: string) => `${BASE}art/${name}.webp`

/** An <img> of public/art/<name>.webp. If that is missing, `fallback` takes its place: another picture's path, or a node. */
export function artImg(name: string, cls: string, fallback?: string | (() => Node)): HTMLImageElement {
  const img = h('img', { class: cls, alt: '', decoding: 'async', draggable: 'false' })
  let tried = false
  img.addEventListener('error', () => {
    if (!tried && typeof fallback === 'string') { tried = true; img.src = BASE + fallback }
    else if (!tried && typeof fallback === 'function') { tried = true; img.replaceWith(fallback()) }
    else img.hidden = true
  })
  img.src = artSrc(name)
  return img
}
