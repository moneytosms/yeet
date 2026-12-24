const { app, BrowserWindow, net, protocol, shell } = require('electron')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

// Served from app://game instead of file://, because browsers refuse module scripts from plain files.
const DIST = path.join(__dirname, '..', 'dist')
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])

function createWindow() {
  const window = new BrowserWindow({
    width: 1280, height: 800, autoHideMenuBar: true, backgroundColor: '#1f2a28',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  })
  window.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' } })
  window.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://game/')) e.preventDefault() })
  window.webContents.once('did-finish-load', () => console.log('loaded', window.webContents.getURL()))
  window.loadURL('app://game/index.html')
}

app.whenReady().then(() => {
  protocol.handle('app', (request) => {
    const file = path.normalize(path.join(DIST, decodeURIComponent(new URL(request.url).pathname)))
    if (!file.startsWith(DIST + path.sep)) return new Response('not found', { status: 404 })
    return net.fetch(pathToFileURL(file).toString()).catch(() => new Response('not found', { status: 404 }))
  })
  createWindow()
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
