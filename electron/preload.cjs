// What the page may ask of the app: hosting and finding games on the local network, by name, and nothing else.
const { contextBridge, ipcRenderer } = require('electron')
const tell = (name) => (...args) => ipcRenderer.send('lan', name, ...args)
contextBridge.exposeInMainWorld('yeetLan', {
  start: () => ipcRenderer.invoke('lan:start'),
  stop: tell('stop'),
  announce: tell('announce'),
  answer: tell('answer'),
  send: tell('send'),
  close: tell('close'),
  search: tell('search'),
  listen: (cb) => { ipcRenderer.on('lan', (_, event) => cb(event)) },
})
