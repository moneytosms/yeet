// Between maps: the map as a full poster, its name, how far the build really is, and one thing worth knowing.
import { MAPS } from '../../shared/maps.ts'
import type { MapId } from '../../shared/types.ts'
import { artImg } from './art.ts'
import { h, text } from './dom.ts'
import { MAP_PREVIEWS } from './logic.ts'
import './loading.css'

const TIPS = [
  'The best place to be is rarely the ground. Hook a roof.',
  'No fall damage. Jump off anything.',
  'Two seats in a buggy: one drives, one shoots.',
  'Ducks bounce. Send them round the corner.',
  'The air cannon is for people standing near edges.',
  'Every 75 seconds the whole match goes silly.',
  'Change class while you wait to get back in.',
]

export function loadingScreen(mapId: MapId) {
  const title = h('h2', {})
  const tip = h('p', { class: 'load-tip' }, TIPS[Math.floor(Math.random() * TIPS.length)])
  const fill = h('b'), count = h('em')
  const picture = h('div', { class: 'load-picture' })
  const el = h('section', { class: 'screen load', role: 'status', 'aria-live': 'polite' },
    picture,
    h('div', { class: 'load-sign' }, title, h('div', { class: 'load-bar' }, fill), count),
    tip)
  let shown: MapId | null = null
  function set(map: MapId, done: number) {
    if (map !== shown) {
      shown = map
      el.dataset.map = map
      text(title, MAPS[map].name)
      // A tiny picture of the map, there at once, under the real one as it arrives.
      picture.style.backgroundImage = `url("${MAP_PREVIEWS[map]}")`
      picture.replaceChildren(artImg(`map-${map}`, 'load-img', `maps/${map}.webp`))
    }
    const part = Math.max(0, Math.min(1, done))
    fill.style.transform = `scaleX(${part})`
    text(count, `${Math.round(part * 100)}%`)
  }
  set(mapId, 0)
  return { el, set }
}
