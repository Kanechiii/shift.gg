// Desktop window for shift.gg. Opens the fictional example first and starts the
// bundled local service only after someone chooses a match data folder.
const { app, BrowserWindow, Menu, dialog, session } = require('electron')
const { spawn } = require('node:child_process')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const backend = path.join(process.resourcesPath, 'backend')
const program = path.join(backend, process.platform === 'win32' ? 'shift-gg-backend.exe' : 'shift-gg-backend')
const demo = pathToFileURL(path.join(backend, '_internal', 'web', 'dist', 'index.html')).href
// Exit codes shared with scout/app.py.
const problems = {
  3: ['Match data is closed', 'Access to match data ended with the hackathon judging period. The fictional example still works.'],
  4: ['This folder could not be opened', 'Choose the match data folder that contains the "val" and "meta" folders. It needs val/series.csv and meta/games.csv.'],
}

let win
let service // The running local service, once its page is showing.
let opening = false
const origins = new Set()

function start(folder) {
  return new Promise((resolve, reject) => {
    const child = spawn(program, [folder], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true })
    let text = ''
    // Closing stdin asks the service to stop. It also closes if this app crashes.
    child.stdin.on('error', () => {})
    child.stdout.on('data', (chunk) => {
      text += chunk
      const port = /^(\d+)\r?\n/.exec(text)
      if (port) resolve({ origin: 'http://127.0.0.1:' + port[1], stop: () => child.stdin.end() })
    })
    child.on('error', reject)
    child.on('exit', (code) => reject(Object.assign(new Error('Service stopped.'), { code })))
  })
}

async function show(url) {
  try {
    await win.loadURL(url)
    return true
  } catch {
    return false // The person kept their draft.
  }
}

async function openExample() {
  if (opening || !(await show(demo))) return
  release()
}

function release(next) {
  if (service) {
    origins.delete(service.origin)
    service.stop()
  }
  service = next
}

async function openFolder() {
  if (opening) return
  opening = true
  try {
    const choice = await dialog.showOpenDialog(win, {
      title: 'Open match data', buttonLabel: 'Open', properties: ['openDirectory'],
      message: 'For registered team members with their own copy of the match data. Choose the folder that contains "val" and "meta".',
    })
    if (choice.canceled) return
    const next = await start(choice.filePaths[0])
    origins.add(next.origin)
    if (await show(next.origin + '/')) {
      release(next)
    } else {
      origins.delete(next.origin)
      next.stop()
    }
  } catch (error) {
    const [message, detail] = problems[error.code] ||
      ['Match data could not be opened', 'Close shift.gg, open it again and retry. The fictional example still works.']
    await dialog.showMessageBox(win, { type: 'warning', message, detail, buttons: ['OK'] })
  } finally {
    opening = false
  }
}

function about() {
  return dialog.showMessageBox(win, {
    type: 'info', message: 'shift.gg ' + app.getVersion(), buttons: ['OK'],
    detail: 'Runs on this computer and makes no internet requests. Marks and notes disappear when you close it. Place names you type stay on this computer.\n\n' +
      "shift.gg isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone " +
      'officially involved in producing or managing Riot Games properties. Riot Games, and all associated ' +
      'properties are trademarks or registered trademarks of Riot Games, Inc.\n\n' +
      'License notices are in ' + path.join(process.resourcesPath, 'licenses'),
  })
}

function menu() {
  const mac = process.platform === 'darwin'
  return Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' }] : []),
    {
      label: 'File',
      submenu: [
        { id: 'open', label: 'Open match data…', accelerator: 'CmdOrCtrl+O', click: openFolder },
        { id: 'example', label: 'Fictional example', click: openExample },
        { type: 'separator' },
        { role: mac ? 'close' : 'quit' },
      ],
    },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' },
        { type: 'separator' }, { role: 'togglefullscreen' },
      ],
    },
    { role: 'windowMenu' },
    { role: 'help', submenu: [{ label: 'About shift.gg', click: about }] },
  ])
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 380, minHeight: 500, backgroundColor: '#f4f6fa',
    webPreferences: {
      // A partition without "persist:" stays in memory.
      partition: 'review', nodeIntegration: false, contextIsolation: true, sandbox: true,
      // The spell checker downloads its dictionaries.
      spellcheck: false, devTools: !app.isPackaged,
    },
  })
  const page = win.webContents
  page.setWindowOpenHandler(() => ({ action: 'deny' }))
  page.on('will-navigate', (event) => {
    if (event.url !== page.getURL()) event.preventDefault()
  })
  // Electron cancels the close silently when a page guards an unsaved draft.
  page.on('will-prevent-unload', (event) => {
    const answer = dialog.showMessageBoxSync(win, {
      type: 'question', message: 'Discard your marks and note?', buttons: ['Keep reviewing', 'Discard'],
      detail: 'They are kept only while this review is open. Print the brief first to keep a copy.',
      defaultId: 0, cancelId: 0,
    })
    if (answer === 1) event.preventDefault()
  })
  win.on('closed', () => {
    win = undefined
    release()
  })
  return show(demo)
}

// Chromium fetches component updates in the background unless told otherwise.
app.commandLine.appendSwitch('disable-component-update')
app.commandLine.appendSwitch('disable-background-networking')

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore()
    win?.focus()
  })
  app.on('window-all-closed', () => app.quit())
  app.whenReady().then(() => {
    const review = session.fromPartition('review')
    review.setPermissionRequestHandler((_page, _permission, answer) => answer(false))
    review.webRequest.onBeforeRequest((request, answer) => {
      const url = new URL(request.url)
      answer({ cancel: !(request.url === demo || url.protocol === 'data:' || origins.has(url.origin)) })
    })
    Menu.setApplicationMenu(menu())
    return createWindow()
  })
}
