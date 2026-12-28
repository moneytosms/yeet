// The web game as an installed app: its own window without the address bar, and playable without internet.
import { inApp } from './net/host.ts'
import { add, h } from './ui/dom.ts'

interface InstallEvent extends Event { prompt(): Promise<unknown> }

let ask: InstallEvent | null = null
const buttons = new Set<HTMLElement>()
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
const installed = () => inApp() || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || !!(navigator as { standalone?: boolean }).standalone
const possible = () => !installed() && (!!ask || (ios && isSecureContext))
const refresh = () => {
  for (const b of buttons) {
    if (b.isConnected) b.hidden = !possible()
    else buttons.delete(b)
  }
}

// Fires before the menu exists, so main.ts loads this file first.
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e as InstallEvent; refresh() })
addEventListener('appinstalled', () => { ask = null; refresh() })

/** Only shows where the browser can install: iPhones have no prompt, so there it explains the way. */
export function installButton(...label: (Node | string)[]): HTMLElement {
  const b = h('button', {
    type: 'button', class: 'btn m-top-btn', 'aria-label': 'Install', title: 'Install',
    onclick: () => {
      if (!ask) return void add(document.getElementById('ui')!, iosCard())
      void ask.prompt()
      // Good for one use; the browser sends another if it was declined.
      ask = null
      refresh()
    },
  }, ...label)
  b.hidden = !possible()
  // Not in the page yet, which refresh() takes for thrown away.
  requestAnimationFrame(() => { buttons.add(b); refresh() })
  return b
}

function iosCard(): HTMLElement {
  const card = h('div', { class: 'lan-over' },
    h('div', { class: 'slab lan-ended', role: 'dialog', 'aria-label': 'Install Yeet' },
      h('h2', {}, 'Put Yeet on your Home Screen'),
      h('p', {}, 'Tap Share in your browser, then Add to Home Screen. Open it from there: no address bar, and it works without internet.'),
      h('button', { type: 'button', class: 'btn primary', onclick: () => card.remove() }, 'Got it')))
  return card
}

/** Saves the whole game on this device in the background. */
export function keepOffline() {
  if (!import.meta.env.PROD || inApp() || !('serviceWorker' in navigator)) return
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((e) => console.warn('offline play:', e))
}
