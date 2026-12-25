const { app, BrowserWindow, ipcMain, net, protocol, shell } = require('electron')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { createHost, gameFile } = require('./host.cjs')

// Served from app://game instead of file://, because browsers refuse module scripts from plain files.
const DIST = path.join(__dirname, '..', 'dist')
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])

let window = null
const host = createHost(DIST, (event) => { if (window && !window.isDestroyed()) window.webContents.send('lan', event) })
const CALLS = ['stop', 'announce', 'answer', 'send', 'close', 'search']
/** Only our own page may call. */
const ours = (e) => e.senderFrame?.url.startsWith('app://game/') && e.senderFrame === window?.webContents.mainFrame

function createWindow() {
  window = new BrowserWindow({
    width: 1280, height: 800, autoHideMenuBar: true, backgroundColor: '#1f2a28', title: 'Yeet',
    // A minimised host must keep passing frames to the room.
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
  })
  const { webContents } = window
  webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' } })
  webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://game/')) e.preventDefault() })
  // The room lives in the page: when that is loaded again or crashes, it is gone.
  const over = () => { host.stop(); host.search(false) }
  webContents.on('did-start-navigation', (e) => { if (e.isMainFrame && !e.isSameDocument) over() })
  webContents.on('render-process-gone', over)
  window.on('close', over)
  window.on('closed', () => { window = null })
  webContents.once('did-finish-load', () => console.log('loaded', webContents.getURL()))
  window.loadURL('app://game/index.html')
}

app.whenReady().then(() => {
  protocol.handle('app', (request) => {
    const found = gameFile(DIST, new URL(request.url).pathname)
    if (!found) return new Response('not found', { status: 404 })
    return net.fetch(pathToFileURL(found.file).toString()).catch(() => new Response('not found', { status: 404 }))
  })
  ipcMain.handle('lan:start', (e) => (ours(e) ? host.start() : null))
  ipcMain.on('lan', (e, name, ...args) => { if (ours(e) && CALLS.includes(name)) host[name](...args) })
  createWindow()
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
