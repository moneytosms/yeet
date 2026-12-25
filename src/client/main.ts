declare global { interface Window { __ready?: boolean; __stats?: unknown } }

const canvas = document.querySelector<HTMLCanvasElement>('#game')!
const ui = document.querySelector<HTMLElement>('#ui')!
const query = new URLSearchParams(location.search)

// A new version went out while this page was loading, so its files are gone: load the new page, at most every 10 seconds.
addEventListener('vite:preloadError', (e) => {
  try {
    if (Date.now() - Number(sessionStorage.getItem('reloaded') ?? 0) < 10_000) return
    sessionStorage.setItem('reloaded', String(Date.now()))
  } catch { return }
  e.preventDefault()
  setTimeout(() => location.reload(), 1500)
})

const style = document.createElement('style')
style.textContent = 'html,body{margin:0;height:100%;overflow:hidden;background:#1f3b2f;overscroll-behavior:none}#game{display:block;width:100vw;height:100vh;height:100dvh;touch-action:none}#loading{position:fixed;inset:0;z-index:20;display:grid;place-content:center;justify-items:center;gap:14px;color:#f6eedd;font:800 18px system-ui,sans-serif;text-transform:uppercase;letter-spacing:.08em;background:#1f3b2f center/cover no-repeat;text-shadow:0 2px 0 #17261f}#loading::before{content:"";position:absolute;inset:0;background:rgb(23 38 31 / .45)}#loading>*{position:relative}#loading i{width:min(280px,64vw);height:12px;border:2.5px solid #17261f;border-radius:3px;background:#efe3cc;overflow:hidden;box-shadow:0 4px 0 #17261f}#loading b{display:block;height:100%;width:0;background:#d95f45;transition:width .15s}'
document.head.appendChild(style)

function savedMap(): string {
  try {
    const raw = localStorage.getItem('map')
    return raw && ['island', 'volcano', 'canyon', 'city'].includes(raw) ? raw : 'island'
  } catch { return 'island' }
}

async function start() {
  // index.html loads the menu preview page itself.
  if (query.has('ui')) return
  const loading = document.createElement('div')
  loading.id = 'loading'
  loading.style.backgroundImage = `url(${import.meta.env.BASE_URL}maps/${savedMap()}.webp)`
  loading.innerHTML = '<span>Loading Yeet</span><i><b></b></i>'
  document.body.appendChild(loading)
  const bar = loading.querySelector('b')!
  // Code first, then models: each gets a share of the bar.
  bar.style.width = '10%'
  const [{ startGame }, { createRenderer }, { createControls }, { createAudio }, { ISLAND }] = await Promise.all([
    import('./game.ts'), import('./render/index.ts'), import('./input/index.ts'), import('./audio.ts'), import('../shared/map.ts'),
  ])
  bar.style.width = '30%'
  const renderer = await createRenderer(canvas, ISLAND, (done) => { bar.style.width = `${30 + done * 70}%` })
  loading.remove()
  startGame({ renderer, input: createControls(canvas, ui, ISLAND), audio: createAudio() })
  setInterval(() => { window.__stats = renderer.stats() }, 500)
  window.__ready = true
}

if (query.get('demo') === '1') void import('./demo.ts').then((demo) => demo.run(canvas, ui, query))
else void start()

export {}
