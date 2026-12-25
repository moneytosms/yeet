// Playing on one Wi-Fi without internet: the part of "Play with friends" that hosts, lists and joins, and the
// card with the address that the host shows around.
import './lan.css'
import { renderSVG } from 'uqr'
import { parseAddress } from '../net/addresses.ts'
import { inApp, onPhone, search, type Found, type Hosting } from '../net/host.ts'
import { add, h, text } from './dom.ts'

export interface LanOptions {
  /** Opens a room on this device and goes in. */
  onHost(): void
  /** Joins the game at that address. Without a code, whatever is hosted there. */
  onJoin(server: string, code: string | null): void
}

let o: LanOptions
/** Called once by the game, before any panel is drawn. */
export function connectLan(options: LanOptions) { o = options }

/** For `<div data-slot="lan">` in the "Play with friends" sheet. It looks for games only while it can be seen. */
export function lanPanel(): HTMLElement {
  const field = h('input', {
    class: 'text', placeholder: '192.168.43.1:7777', 'aria-label': "Address on the host's screen", inputmode: 'url',
    autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 60,
  })
  const wrong = h('p', { class: 'm-error', role: 'alert' })
  const typed = h('form', {
    class: 'lan-typed', onsubmit: (e: Event) => {
      e.preventDefault()
      const server = parseAddress(field.value)
      text(wrong, server ? '' : 'An address looks like 192.168.43.1:7777. The host can see theirs.')
      if (server) o.onJoin(server, null)
      else field.focus()
    },
  }, field, h('button', { type: 'submit', class: 'btn second' }, 'Join'))

  const head = h('h3', {}, 'Same Wi-Fi, no internet')
  if (!inApp()) {
    return h('div', { class: 'lan' }, head,
      h('p', { class: 'lan-note' }, 'One of you hosts from the Yeet app, on a computer or an Android phone. Type the address on their screen:'),
      typed, wrong)
  }

  const games = h('ul', { class: 'lan-games', 'aria-live': 'polite' })
  const show = (list: Found[]) => {
    games.replaceChildren(...list.map((g) => h('li', {},
      g.old
        ? h('p', { class: 'lan-note' }, `${g.name} hosts with another version. Open ${g.server.slice(7)} in a browser to join.`)
        : h('button', { type: 'button', class: 'btn lan-game', onclick: () => o.onJoin(g.server, g.code) },
            h('strong', {}, `${g.name}'s game`), h('span', {}, `${g.players} / 8`)))),
      ...(list.length ? [] : [h('li', { class: 'lan-note' }, 'Looking for games on this Wi-Fi...')]))
  }
  show([])
  const el = h('div', { class: 'lan' }, head,
    h('button', { type: 'button', class: 'btn second lan-host', onclick: () => o.onHost() }, 'Host on this Wi-Fi'),
    games, typed, wrong)
  let stop: (() => void) | null = null
  new IntersectionObserver(([seen]) => {
    if (seen.isIntersecting) stop ??= search(show)
    else { stop?.(); stop = null }
  }).observe(el)
  return el
}

/** Puts how the others get in on top of the host's room screen. Closes to a button that opens it again. */
export function lanInvite(room: HTMLElement, host: Hosting, open: boolean) {
  const addresses = host.addresses
  const qr = h('div', { class: 'lan-qr', role: 'img', 'aria-label': 'QR code of the address' })
  const big = h('b', { class: 'lan-address' })
  const pick = (address: string) => {
    qr.innerHTML = renderSVG(`http://${address}`, { border: 2, blackColor: '#17261f', whiteColor: '#f6eedd' })
    text(big, address)
    others.replaceChildren(...addresses.filter((a) => a !== address).map((a) => h('button', { type: 'button', class: 'lan-other', onclick: () => pick(a) }, a)))
    also.hidden = addresses.length < 2
  }
  const others = h('span')
  const also = h('p', { class: 'lan-note' }, 'Does not open? Try ', others)
  const toggle = (on: boolean) => { card.hidden = !on; chip.hidden = on }
  const card = h('div', { class: 'lan-over' },
    h('div', { class: 'slab lan-card', role: 'dialog', 'aria-label': 'How friends join' },
      addresses.length ? qr : null,
      h('div', { class: 'lan-how' },
        h('h2', {}, addresses.length ? 'Get them in here' : 'No Wi-Fi yet'),
        h('p', {}, addresses.length
          ? 'Same Wi-Fi or hotspot, then scan this or type it into a browser:'
          : 'Turn on Wi-Fi or your hotspot, then leave this room and host again.'),
        addresses.length ? big : null,
        addresses.length ? also : null,
        h('p', { class: 'lan-note' }, onPhone() ? 'Keep Yeet open. Locking the phone or switching apps can stop the game for everyone.' : 'Closing Yeet or leaving this room ends the game for everyone.'),
        h('button', { type: 'button', class: 'btn primary', onclick: () => toggle(false) }, 'Got it'))))
  const chip = h('button', { type: 'button', class: 'btn lan-chip', onclick: () => toggle(true) }, addresses.length ? `Friends join at ${addresses[0]}` : 'No Wi-Fi yet')
  if (addresses.length) pick(addresses[0])
  toggle(open)
  const foot = room.querySelector('.y-room-actions') ?? room.querySelector('.m-room-foot')
  if (foot) foot.insertBefore(chip, foot.lastElementChild)
  add(room, card, foot ? null : chip)
}

/** For the guests when the game on somebody's device is over: too important for a line of small print. */
export function lanEnded(reason: string): HTMLElement {
  const card = h('div', { class: 'lan-over' },
    h('div', { class: 'slab lan-ended', role: 'alertdialog', 'aria-label': 'Game over' },
      h('h2', {}, 'That was it'), h('p', {}, reason),
      h('button', { type: 'button', class: 'btn primary', onclick: () => card.remove() }, 'OK')))
  return card
}
