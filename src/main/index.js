import { app, BrowserWindow, protocol, session } from 'electron'
import log from 'electron-log'
import icon from '../../resources/icon.png?asset'
import { registerGmsslProtocol } from './gmssl-protocol'
// app.commandLine.appendSwitch(
//   'ppapi-flash-path',
//   '/Users/Aaron/workspace/electron-vue/resources/pepflashplayer.dll'
// )

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'gmssl',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true }
  }
])

function createWindow() {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      // contextIsolation: true,
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  // mainWindow.webContents.setWindowOpenHandler((details) => {
  //   shell.openExternal(details.url)
  //   return { action: 'deny' }
  // })

  // Load the national-cryptography site through the GmSSL protocol handler.
  mainWindow.loadURL('gmssl://test1.gmssl.cn/')
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app
  .whenReady()
  .then(async () => {
    log.transports.file.level = 'debug'
    log.transports.console.level = 'debug'
    log.info('Application started', {
      version: app.getVersion(),
      logFile: log.transports.file.getFile().path
    })
    registerGmsslProtocol(protocol, session.defaultSession.webRequest)

    // Set app user model id for windows
    // electronApp.setAppUserModelId('com.electron')

    // Default open or close DevTools by F12 in development
    // and ignore CommandOrControl + R in production.
    // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
    app.on('browser-window-created', (_, window) => {
      window.webContents.on('before-input-event', (event, input) => {
        if (input.type === 'keyDown') {
          if (input.code === 'F12') {
            if (window.webContents.isDevToolsOpened()) {
              window.webContents.closeDevTools()
            } else {
              window.webContents.openDevTools()
            }
          }
        }
      })
    })

    createWindow()

    app.on('activate', function () {
      // On macOS it's common to re-create a window in the app when the
      // dock icon is clicked and there are no other windows open.
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
  .catch((error) => {
    log.error('Failed to initialize the application:', error)
    app.quit()
  })

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app"s specific main process
// code. You can also put them in separate files and require them here.
