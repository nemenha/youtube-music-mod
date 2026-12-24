const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow, dialog, ipcMain, Menu, shell, session } = require('electron');
const { ElectronBlocker } = require('@ghostery/adblocker-electron');
const { DiscordPresence } = require('./discord-presence');
const { autoUpdater } = require('electron-updater');
const { getConfigPath, loadConfig } = require('./config');
const { ThemeManager } = require('./theme-manager');

app.setPath('userData', path.join(app.getPath('appData'), 'youtube-music-mod'));

const MUSIC_URL = 'https://music.youtube.com/';
const ALLOWED_HOSTS = [
  'youtube.com',
  'youtube-nocookie.com',
  'google.com',
  'googleusercontent.com',
];
const AUTO_UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

let mainWindow = null;
let splashWindow = null;
let presence = null;
let themeManager = null;
let adblockerReady = false;
let themeMenuOpen = false;
let updateCheckInProgress = false;

function isAllowedSite(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'https:') return false;

    return ALLOWED_HOSTS.some((host) => (
      url.hostname === host || url.hostname.endsWith(`.${host}`)
    ));
  } catch {
    return false;
  }
}

function getWindowIconPath() {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'app-icon.png')
    : path.join(__dirname, '..', 'build', 'icon.png');
}

function escapeDesktopExec(value) {
  return value.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('%', '%%');
}

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 320,
    height: 320,
    frame: false,
    resizable: false,
    movable: false,
    show: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    backgroundColor: '#11130f',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  splashWindow.once('ready-to-show', () => splashWindow?.show());
  splashWindow.on('closed', () => {
    splashWindow = null;
  });
  splashWindow.loadFile(path.join(__dirname, 'loading.html'), {
    query: { icon: pathToFileURL(getWindowIconPath()).href },
  }).catch((error) => {
    console.warn(`Could not show the loading screen: ${error.message}`);
    splashWindow?.close();
  });
}

function revealMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (!mainWindow.isVisible()) {
    mainWindow.show();
    mainWindow.focus();
  }

  if (splashWindow && !splashWindow.isDestroyed()) {
    splashWindow.close();
  }
  splashWindow = null;
}

async function integrateAppImage() {
  if (process.platform !== 'linux' || !app.isPackaged || !process.env.APPIMAGE) return;

  const dataHome = process.env.XDG_DATA_HOME || path.join(app.getPath('home'), '.local', 'share');
  const iconDirectory = path.join(dataHome, 'icons', 'hicolor', '512x512', 'apps');
  const applicationsDirectory = path.join(dataHome, 'applications');
  const desktopDirectory = app.getPath('desktop');
  const iconDestination = path.join(iconDirectory, 'youtube-music-mod.png');
  const appImagePath = path.resolve(process.env.APPIMAGE);
  const execPath = `"${escapeDesktopExec(appImagePath)}"`;
  const entry = [
    '[Desktop Entry]',
    'Type=Application',
    'Version=1.0',
    'Name=YouTube Music Mod',
    'Comment=YouTube Music desktop player',
    `Exec=${execPath}`,
    'Icon=youtube-music-mod',
    'Terminal=false',
    'Categories=AudioVideo;Audio;Player;',
    'StartupWMClass=youtube-music-mod',
  ].join('\n') + '\n';

  try {
    fs.mkdirSync(iconDirectory, { recursive: true });
    fs.mkdirSync(applicationsDirectory, { recursive: true });
    fs.mkdirSync(desktopDirectory, { recursive: true });
    fs.copyFileSync(getWindowIconPath(), iconDestination);

    for (const directory of [applicationsDirectory, desktopDirectory]) {
      const desktopEntryPath = path.join(directory, 'youtube-music-mod.desktop');
      fs.writeFileSync(desktopEntryPath, entry, { mode: 0o755 });
      fs.chmodSync(desktopEntryPath, 0o755);
    }
  } catch (error) {
    console.warn(`Could not add YouTube Music Mod to the desktop: ${error.message}`);
  }
}

async function enableAdBlocking() {
  const cachePath = path.join(app.getPath('userData'), 'adblock-engine.bin');

  try {
    const blocker = await ElectronBlocker.fromPrebuiltAdsAndTracking(fetch, {
      path: cachePath,
      read: (file) => fs.promises.readFile(file),
      write: (file, data) => fs.promises.writeFile(file, data),
    });
    blocker.enableBlockingInSession(session.defaultSession);
    adblockerReady = true;
    console.info('Ad and tracker filters are active.');
  } catch (error) {
    console.warn(`Ad filter lists could not be loaded: ${error.message}`);
    session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
      let blocked = false;
      try {
        const url = new URL(details.url);
        const host = url.hostname.toLowerCase();
        const isAdHost = [
          'doubleclick.net',
          'googlesyndication.com',
          'googleadservices.com',
          'adservice.google.com',
        ].some((domain) => host === domain || host.endsWith(`.${domain}`));
        const isYouTubeAdPath = host.endsWith('youtube.com') && (
          url.pathname.startsWith('/pagead/')
          || url.pathname.startsWith('/get_midroll_info')
          || url.pathname.startsWith('/api/stats/ads')
        );
        blocked = isAdHost || isYouTubeAdPath;
      } catch {
        blocked = false;
      }
      callback({ cancel: blocked });
    });
  }
}

function attachWindowSecurityHandlers(window) {
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedSite(url)) {
      window.loadURL(url).catch((error) => {
        console.warn(`Could not open YouTube Music link: ${error.message}`);
      });
    } else {
      shell.openExternal(url).catch((error) => {
        console.warn(`Could not open external link: ${error.message}`);
      });
    }
    return { action: 'deny' };
  });

  window.webContents.on('will-navigate', (event, url) => {
    if (isAllowedSite(url)) return;

    event.preventDefault();
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url).catch((error) => {
        console.warn(`Could not open external link: ${error.message}`);
      });
    }
  });

  window.webContents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: 'YouTube Music',
    icon: getWindowIconPath(),
    backgroundColor: '#0f0f0f',
    autoHideMenuBar: true,
    show: false,
    titleBarStyle: 'hidden',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  attachWindowSecurityHandlers(mainWindow);
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (
      input.type !== 'keyDown'
      || input.key.toLowerCase() !== 'y'
      || !input.control
      || !input.shift
    ) return;
    event.preventDefault();
    showThemeMenu();
  });
  mainWindow.webContents.on('did-start-navigation', (_event, _url, _isInPlace, isMainFrame) => {
    if (isMainFrame) themeManager?.resetDocument();
  });
  mainWindow.webContents.on('did-finish-load', () => {
    themeManager?.applyToCurrentPage().catch((error) => {
      console.warn(`Could not apply theme: ${error.message}`);
    }).finally(revealMainWindow);
  });
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, _validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    console.warn(`Could not load YouTube Music: ${errorDescription}`);
    revealMainWindow();
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
  mainWindow.loadURL(MUSIC_URL).catch((error) => {
    console.error(`Could not load YouTube Music: ${error.message}`);
    revealMainWindow();
  });
}

function buildThemeMenu() {
  const themeItems = themeManager.getAvailableThemes().map((theme) => ({
    label: theme.name,
    type: 'radio',
    checked: theme.id === themeManager.activeTheme,
    click: () => selectTheme(theme.id),
  }));

  return Menu.buildFromTemplate([
    ...themeItems,
    { type: 'separator' },
    {
      label: 'Import CSS Theme…',
      click: () => importTheme(),
    },
    {
      label: 'Open Themes Folder',
      click: () => openThemesFolder(),
    },
  ]);
}

function showThemeMenu() {
  if (!themeManager || !mainWindow || mainWindow.isDestroyed() || themeMenuOpen) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();

  const menu = buildThemeMenu();
  themeMenuOpen = true;
  menu.popup({
    window: mainWindow,
    callback: () => {
      themeMenuOpen = false;
    },
  });
}

async function selectTheme(themeId) {
  try {
    await themeManager.select(themeId);
  } catch (error) {
    await dialog.showMessageBox(mainWindow, {
      type: 'error',
      title: 'Theme could not be applied',
      message: error.message,
    });
  }
}

async function importTheme() {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Import a YouTube Music CSS theme',
    properties: ['openFile'],
    filters: [{ name: 'CSS theme', extensions: ['css'] }],
  });
  if (result.canceled || result.filePaths.length === 0) return;

  try {
    const theme = await themeManager.importCss(result.filePaths[0]);
    await themeManager.select(theme.id);
  } catch (error) {
    await dialog.showMessageBox(mainWindow, {
      type: 'error',
      title: 'Theme import failed',
      message: error.message,
    });
  }
}

async function openThemesFolder() {
  fs.mkdirSync(themeManager.directory, { recursive: true });
  const errorMessage = await shell.openPath(themeManager.directory);
  if (errorMessage) {
    await dialog.showMessageBox(mainWindow, {
      type: 'error',
      title: 'Could not open themes folder',
      message: errorMessage,
    });
  }
}

async function checkForUpdates() {
  if (updateCheckInProgress) return;
  updateCheckInProgress = true;

  try {
    await autoUpdater.checkForUpdates();
  } catch (error) {
    console.warn(`Could not check for updates: ${error.message}`);
  } finally {
    updateCheckInProgress = false;
  }
}

function startAutoUpdates() {
  if (!app.isPackaged) return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.autoRunAppAfterInstall = true;
  autoUpdater.crossOriginHeaders = () => [];
  autoUpdater.on('error', (error) => {
    console.warn(`Automatic update failed: ${error.message}`);
  });
  autoUpdater.on('update-downloaded', (update) => {
    console.info(`Update ${update.version} is ready and will install when the app closes.`);
  });

  setTimeout(checkForUpdates, 15_000).unref();
  setInterval(checkForUpdates, AUTO_UPDATE_CHECK_INTERVAL_MS).unref();
}

function cleanMetadata(value) {
  if (!value || typeof value !== 'object') return null;

  const text = (candidate, maxLength) => (
    typeof candidate === 'string' ? candidate.trim().slice(0, maxLength) : ''
  );
  const numeric = (candidate) => (
    Number.isFinite(Number(candidate)) && Number(candidate) >= 0 ? Number(candidate) : 0
  );

  return {
    title: text(value.title, 256),
    artist: text(value.artist, 256),
    cover: text(value.cover, 2048),
    currentTime: numeric(value.currentTime),
    duration: numeric(value.duration),
    paused: Boolean(value.paused),
  };
}

ipcMain.on('player:metadata', (event, value) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) return;

  const metadata = cleanMetadata(value);
  if (!metadata) return;

  if (metadata.title) {
    mainWindow.setTitle(`${metadata.title} — YouTube Music`);
  } else {
    mainWindow.setTitle('YouTube Music');
  }

  presence?.update(metadata);
});

async function boot() {
  app.setAppUserModelId('com.youtubemusicmod.desktop');
  Menu.setApplicationMenu(null);
  createSplashWindow();
  await integrateAppImage();
  await enableAdBlocking();

  const config = loadConfig();
  themeManager = new ThemeManager(() => mainWindow, config.activeTheme);

  presence = new DiscordPresence(config.discordClientId);
  presence.start();

  createMainWindow();
  startAutoUpdates();
}

app.whenReady().then(boot).catch(async (error) => {
  console.error(error);
  splashWindow?.close();
  await dialog.showMessageBox({
    type: 'error',
    title: 'YouTube Music Mod could not start',
    message: 'The desktop app could not initialize.',
    detail: error.message,
  });
  app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
});

app.on('before-quit', () => {
  splashWindow?.close();
  presence?.stop();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('web-contents-created', (_event, contents) => {
  contents.on('will-attach-webview', (event) => event.preventDefault());
});

ipcMain.handle('app:status', () => ({
  adblockerReady,
  configPath: getConfigPath(),
}));
