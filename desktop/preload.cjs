// What the game's page may ask the desktop shell to do: send a live stream through ffmpeg, keep stream
// keys in the system's keychain, and reach a WHIP address the player typed.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("kimiDesktop", {
  stream: {
    probe: () => ipcRenderer.invoke("stream:probe"),
    start: (o) => ipcRenderer.invoke("stream:start", o),
    write: (buf) => ipcRenderer.send("stream:write", buf),
    stop: () => ipcRenderer.invoke("stream:stop"),
    state: () => ipcRenderer.invoke("stream:state"),
    log: (text) => ipcRenderer.send("stream:log", text),
    logs: () => ipcRenderer.invoke("stream:logs"),
    openLog: () => ipcRenderer.invoke("stream:openlog"),
    onStatus: (fn) => ipcRenderer.on("stream:status", (_e, s) => fn(s)),
  },
  crash: { last: () => ipcRenderer.invoke("crash:last") },
  keys: { get: (id) => ipcRenderer.invoke("keys:get", id), set: (id, key) => ipcRenderer.invoke("keys:set", id, key) },
  net: { allow: (origin) => ipcRenderer.invoke("net:allow", origin) },
});
