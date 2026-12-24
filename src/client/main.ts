declare global { interface Window { __ready?: boolean; __stats?: unknown } }

const canvas = document.querySelector<HTMLCanvasElement>('#game')!
const ui = document.querySelector<HTMLElement>('#ui')!
const query = new URLSearchParams(location.search)

const style = document.createElement('style')
style.textContent = 'html,body{margin:0;height:100%;overflow:hidden;background:#1c2a2e;overscroll-behavior:none}#game{display:block;width:100vw;height:100vh;height:100dvh;touch-action:none}'
document.head.appendChild(style)

async function start() {
  // index.html loads the menu preview page itself.
  if (query.has('ui')) return
  const [{ startGame }, { createRenderer }, { createControls }, { createAudio }, { ISLAND }] = await Promise.all([
    import('./game.ts'), import('./render/index.ts'), import('./input/index.ts'), import('./audio.ts'), import('../shared/map.ts'),
  ])
  const renderer = await createRenderer(canvas, ISLAND)
  startGame({ renderer, input: createControls(canvas, ui, ISLAND), audio: createAudio() })
  setInterval(() => { window.__stats = renderer.stats() }, 500)
  window.__ready = true
}

if (query.get('demo') === '1') void import('./demo.ts').then((demo) => demo.run(canvas, ui, query))
else void start()

export {}
