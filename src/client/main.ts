declare global { interface Window { __ready?: boolean; __stats?: unknown } }

const canvas = document.querySelector<HTMLCanvasElement>('#game')!
const ui = document.querySelector<HTMLElement>('#ui')!
const query = new URLSearchParams(location.search)

const style = document.createElement('style')
style.textContent = 'html,body{margin:0;height:100%;overflow:hidden;background:#1c2a2e;overscroll-behavior:none}#game{display:block;width:100vw;height:100vh;height:100dvh;touch-action:none}'
document.head.appendChild(style)

// ---------------------------------------------------------------------------
// INTEGRATION TICKET: start the real game here (menu, session, renderer, controls).
// demo.ts shows the whole loop: createRenderer + createControls, then per frame
// controls.frame -> renderer.frame, and controls.sample at 30 Hz.
// ---------------------------------------------------------------------------
function start() {
  window.__ready = true
}

if (query.get('demo') === '1') void import('./demo.ts').then((demo) => demo.run(canvas, ui, query))
else start()

export {}
