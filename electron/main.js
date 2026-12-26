const { app, BrowserWindow, Tray, Menu, screen, ipcMain, nativeImage, desktopCapturer } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

// Allow WebAudio cat sounds immediately without needing a click on the transparent overlay
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
// Fix Windows 11 HDR/EDR & Intel/NVIDIA MPO brightness/gamma flickering on transparent overlay windows
app.commandLine.appendSwitch('force-color-profile', 'srgb');
app.commandLine.appendSwitch('disable-direct-composition-video-overlays');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion,DirectCompositionUseNV12DecodeSwapChain');

const IS_PORTABLE = fs.existsSync(path.join(__dirname, 'www'));
const ROOT_DIR = IS_PORTABLE ? path.resolve(__dirname, '..', '..') : path.resolve(__dirname, '..');
const WWW_DIR = IS_PORTABLE ? path.join(__dirname, 'www') : path.join(ROOT_DIR, 'www');
const BRIDGE_EXE = (() => {
  const candidates = [
    path.join(__dirname, 'bridge', 'CatInputBridge.exe'),
    path.join(ROOT_DIR, 'bridge', 'CatInputBridge.exe'),
    path.join(ROOT_DIR, 'bridge', 'bin', 'Release', 'net8.0-windows', 'CatInputBridge.exe'),
  ];
  return candidates.find((p) => fs.existsSync(p)) || candidates[0];
})();
const ALLOW_MULTI = process.argv.includes('--multi');

// Resolve writable data dir (next to app in portable/dev, fallback to LOCALAPPDATA if read-only)
let DATA_DIR = IS_PORTABLE ? path.join(ROOT_DIR, 'data') : ROOT_DIR;
try {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const probe = path.join(DATA_DIR, '.wtest');
  fs.writeFileSync(probe, '1');
  fs.unlinkSync(probe);
} catch (_) {
  DATA_DIR = path.join(process.env.LOCALAPPDATA || app.getPath('appData'), 'CatCursorPet');
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (__) {}
}

const SETTINGS_PATH = path.join(DATA_DIR, 'settings.json');
const LOG_PATH = path.join(DATA_DIR, 'runtime.log');
const SNAP_FLAG_FILE = path.join(ROOT_DIR, '.do_snap');
const SNAP_MODE = process.argv.includes('--snap') || fs.existsSync(SNAP_FLAG_FILE);

// Keep Electron cache & single-instance lock inside writable DATA_DIR
try {
  const userDataDir = path.join(DATA_DIR, '.electron_userdata');
  fs.mkdirSync(userDataDir, { recursive: true });
  app.setPath('userData', userDataDir);
} catch (_) {}

function log(msg) {
  try {
    const ts = new Date().toTimeString().slice(0, 8);
    fs.appendFileSync(LOG_PATH, `[${ts}] ${msg}\n`, 'utf8');
  } catch (_) {}
}

const DEFAULT_SETTINGS = {
  coat: 'kitsune',
  scale: 1.0,
  sound: true,
  soundVolume: 0.75,
  yarnEnabled: true,
  mode: 'follow',
  reactClicks: true,
  reactScroll: true,
  reactShake: true,
  clickRipples: false,
  showOutline: true,
  showShadow: true,
  showBones: false,
  visible: true,
  cursorOffset: 22,
  monitorIndex: 0, // 0 = All monitors (cross-screen); 1+ = specific monitor
  hotkeysEnabled: true,
  hotkeyModifier: 'ctrl', // 'ctrl' | 'ctrl_alt'
};

const COATS = [
  { key: 'kitsune', label: 'Hồ Ly Song Đuôi (3D Mới)' },
  { key: 'mochi', label: 'Mochi Tai Cụp (3D Mới)' },
  { key: 'calico', label: 'Tam Thể Đuôi Cụt (3D Mới)' },
  { key: 'ragdoll', label: 'Ragdoll Bờm Bông (3D Mới)' },
  { key: 'shorthair', label: 'Anh Lông Ngắn Béo (3D Mới)' },
  { key: 'galaxy', label: 'Đêm Sao Tai Dài (3D Mới)' },
  { key: 'black', label: 'Mèo Đen (Gốc)' },
  { key: 'orange', label: 'Mèo Cam Vằn (Gốc)' },
  { key: 'white', label: 'Mèo Trắng Tuyết (Gốc)' },
  { key: 'grey', label: 'Mèo Xám Khói (Gốc)' },
  { key: 'cream', label: 'Mèo Kem Sữa (Gốc)' },
  { key: 'tuxedo', label: 'Quý Tộc Tuxedo (Gốc)' },
];
const MODES = ['follow', 'roam', 'sleep'];

function loadSettings() {
  try {
    if (fs.existsSync(SETTINGS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'));
      return Object.assign({}, DEFAULT_SETTINGS, parsed);
    }
  } catch (_) {}
  return Object.assign({}, DEFAULT_SETTINGS);
}

function saveSettings(s) {
  if (ALLOW_MULTI) return;
  try {
    fs.writeFileSync(SETTINGS_PATH, JSON.stringify(s, null, 2), 'utf8');
  } catch (_) {}
}

if (!ALLOW_MULTI && !SNAP_MODE) {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
    process.exit(0);
  }
}

let settings = loadSettings();
if (ALLOW_MULTI) {
  settings.coat = settings.coat === 'black' ? 'orange' : 'black';
  settings.mode = 'roam';
}

let overlayWin = null;
let panelWin = null;
let tray = null;
let bridgeProc = null;
let petReady = false;
let currentBounds = { x: 0, y: 0, width: 1916, height: 1028 };
let panelOpenedAt = 0;

function getDisplaysSorted() {
  const primary = screen.getPrimaryDisplay();
  const all = screen.getAllDisplays().slice();
  all.sort((a, b) => {
    if (a.id === primary.id) return -1;
    if (b.id === primary.id) return 1;
    return a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y;
  });
  return all;
}

function getMonitorListForUI() {
  const displays = getDisplaysSorted();
  const primary = screen.getPrimaryDisplay();
  const items = [{ index: 0, label: 'Tất cả màn hình (Ghép ngang)' }];
  displays.forEach((d, idx) => {
    const tag = d.id === primary.id ? ' (Chính)' : '';
    items.push({
      index: idx + 1,
      label: `Màn hình ${idx + 1}${tag} — ${d.bounds.width}×${d.bounds.height}`,
    });
  });
  return items;
}

// IMPORTANT for Windows 11 Electron transparent windows:
// Never make a transparent frameless BrowserWindow match exact full display bounds (causes DWM black/invisible/click-through bugs).
// Always stay strictly inside workArea with a 2px margin!
function computeTargetBounds(monitorIndex) {
  const displays = getDisplaysSorted();
  if (monitorIndex > 0 && monitorIndex <= displays.length) {
    const wa = displays[monitorIndex - 1].workArea;
    return {
      x: Math.round(wa.x + 1),
      y: Math.round(wa.y + 1),
      width: Math.max(320, Math.round(wa.width - 2)),
      height: Math.max(240, Math.round(wa.height - 2)),
    };
  }
  let minX = Infinity, minY = Infinity, maxR = -Infinity, maxB = -Infinity;
  for (const d of displays) {
    const wa = d.workArea;
    minX = Math.min(minX, wa.x);
    minY = Math.min(minY, wa.y);
    maxR = Math.max(maxR, wa.x + wa.width);
    maxB = Math.max(maxB, wa.y + wa.height);
  }
  return {
    x: Math.round(minX + 1),
    y: Math.round(minY + 1),
    width: Math.max(320, Math.round(maxR - minX - 2)),
    height: Math.max(240, Math.round(maxB - minY - 2)),
  };
}

function applyOverlayBounds() {
  if (!overlayWin || overlayWin.isDestroyed()) return;
  const target = computeTargetBounds(settings.monitorIndex);
  overlayWin.setBounds(target, false);
  currentBounds = overlayWin.getBounds();
  overlayWin.setAlwaysOnTop(true, 'screen-saver');
  overlayWin.setIgnoreMouseEvents(true);
  sendFast(`b:${currentBounds.x},${currentBounds.y},${currentBounds.width},${currentBounds.height}`);
  log(`Applied overlay DIP bounds: target=${JSON.stringify(target)} actual=${JSON.stringify(currentBounds)}`);
}

function sendFast(str) {
  if (!petReady || !overlayWin || overlayWin.isDestroyed()) return;
  overlayWin.webContents.send('pet-fast', str);
}

function syncConfigToPet(toast, silent = false) {
  if (!petReady || !overlayWin || overlayWin.isDestroyed()) return;
  overlayWin.webContents.send('pet-config', {
    silent,
    config: { ...settings, toast },
  });
}

function sendActionToPet(action, payload) {
  if (!petReady || !overlayWin || overlayWin.isDestroyed()) return;
  overlayWin.webContents.send('pet-action', { action, payload });
}

function syncBridgeHotkeyConfig() {
  if (!bridgeProc || bridgeProc.killed || !bridgeProc.stdin.writable) return;
  const en = settings.hotkeysEnabled ? '1' : '0';
  const alt = settings.hotkeyModifier === 'ctrl_alt' ? '1' : '0';
  bridgeProc.stdin.write(`hk:${en},${alt}\n`);
}

function getTrayIcon(coat) {
  const iconFile = path.join(__dirname, `cat-icon-${coat}.png`);
  const fallback = path.join(__dirname, 'cat-icon-black.png');
  const chosen = fs.existsSync(iconFile) ? iconFile : fallback;
  return nativeImage.createFromPath(chosen);
}

function getAutoStartEnabled() {
  try {
    return !!app.getLoginItemSettings({
      path: process.execPath,
      args: IS_PORTABLE ? [] : [__dirname],
    }).openAtLogin;
  } catch (_) {
    return false;
  }
}

function setAutoStartEnabled(enable) {
  try {
    app.setLoginItemSettings({
      openAtLogin: !!enable,
      path: process.execPath,
      args: IS_PORTABLE ? [] : [__dirname],
    });
    sendActionToPet('toast', { text: enable ? 'Đã bật khởi động cùng Windows' : 'Đã tắt khởi động cùng Windows' });
  } catch (_) {}
  pushStateToPanel();
}

function pushStateToPanel() {
  if (!panelWin || panelWin.isDestroyed()) return;
  panelWin.webContents.send('panel-state', {
    settings,
    monitors: getMonitorListForUI(),
    autoStart: getAutoStartEnabled(),
  });
}

function rebuildTrayMenu() {
  if (!tray) return;
  const statusText = !settings.visible
    ? '○  Bé mèo đang ẩn'
    : settings.mode === 'roam'
      ? '●  Bé mèo đang tự đi dạo'
      : settings.mode === 'sleep'
        ? '●  Bé mèo đang ngủ Zzz'
        : '●  Bé mèo đang thức';

  const mod = settings.hotkeyModifier === 'ctrl_alt' ? 'Ctrl+Alt+9' : 'Ctrl+9';

  const menu = Menu.buildFromTemplate([
    { label: statusText, enabled: false },
    { type: 'separator' },
    { label: 'Mở bảng điều khiển nhanh (1–9)', click: () => showQuickPanel() },
    { label: 'Ném cuộn len mới', click: () => triggerSkillDigit(5) },
    { label: 'Đổi màu lông mèo', click: () => triggerSkillDigit(6) },
    { label: 'Đổi chế độ (Theo chuột / Tự đi / Ngủ)', click: () => triggerSkillDigit(7) },
    { type: 'separator' },
    { label: settings.visible ? `Ẩn bé mèo (${mod})` : `Hiện bé mèo (${mod})`, click: () => triggerSkillDigit(9) },
    { label: 'Thả thêm 1 bé mèo (+1 Pet)', click: () => spawnExtraPet() },
    { type: 'separator' },
    { label: 'Tắt hẳn Cat Cursor Pet', click: () => quitAll() },
  ]);
  tray.setContextMenu(menu);
}

function triggerSkillDigit(digit) {
  switch (digit) {
    case 1:
      sendActionToPet('meow', { loud: 1 });
      break;
    case 2:
      sendActionToPet('purr');
      break;
    case 3:
      sendActionToPet('spinFall');
      break;
    case 4:
      sendActionToPet('stretch');
      break;
    case 5:
      settings.yarnEnabled = true;
      saveSettings(settings);
      syncConfigToPet();
      sendActionToPet('tossYarn');
      pushStateToPanel();
      rebuildTrayMenu();
      break;
    case 6: {
      const idx = COATS.findIndex((c) => c.key === settings.coat);
      const next = COATS[(idx + 1) % COATS.length];
      applySettingsPatch({ coat: next.key }, `Đã đổi sang ${next.label}`);
      break;
    }
    case 7: {
      const idx = MODES.indexOf(settings.mode);
      const nextMode = MODES[(idx + 1) % MODES.length];
      const msg = nextMode === 'roam' ? 'Chế độ: Tự do đi dạo' : nextMode === 'sleep' ? 'Chế độ: Ngủ ngoan Zzz' : 'Chế độ: Chạy theo chuột';
      applySettingsPatch({ mode: nextMode }, msg);
      break;
    }
    case 8:
      sendActionToPet('loading');
      break;
    case 9:
      applySettingsPatch({ visible: !settings.visible }, !settings.visible ? 'Bé mèo quay lại rồi!' : null);
      break;
  }
}

function applySettingsPatch(patch, toast) {
  const prevCoat = settings.coat;
  Object.assign(settings, patch);
  saveSettings(settings);
  if (settings.coat !== prevCoat && tray) {
    tray.setImage(getTrayIcon(settings.coat));
  }
  if ((!settings.visible || !settings.yarnEnabled) && bridgeProc && !bridgeProc.killed && bridgeProc.stdin.writable) {
    bridgeProc.stdin.write('yr:0,0,0\n');
  }
  syncBridgeHotkeyConfig();
  syncConfigToPet(toast);
  pushStateToPanel();
  rebuildTrayMenu();
}

function spawnExtraPet() {
  const args = IS_PORTABLE ? ['--multi'] : [__dirname, '--multi'];
  const child = spawn(process.execPath, args, {
    detached: true,
    stdio: 'ignore',
  });
  child.unref();
}

function createOverlayWindow() {
  currentBounds = computeTargetBounds(settings.monitorIndex);
  log(`Creating overlay BrowserWindow bounds=${JSON.stringify(currentBounds)}`);
  overlayWin = new BrowserWindow({
    x: currentBounds.x,
    y: currentBounds.y,
    width: currentBounds.width,
    height: currentBounds.height,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    focusable: false,
    resizable: false,
    movable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    enableLargerThanScreen: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload-pet.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  overlayWin.setIgnoreMouseEvents(true);
  overlayWin.setAlwaysOnTop(true, 'screen-saver');
  overlayWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  overlayWin.webContents.on('console-message', (_e, level, message, line, sourceId) => {
    log(`[OVERLAY CONSOLE lvl=${level}] ${message} (${sourceId}:${line})`);
  });
  overlayWin.webContents.on('did-fail-load', (_e, code, desc) => {
    log(`[OVERLAY FAIL-LOAD] code=${code} desc=${desc}`);
  });
  overlayWin.webContents.on('did-finish-load', () => {
    try {
      overlayWin.webContents.setZoomFactor(1);
      overlayWin.webContents.setZoomLevel(0);
    } catch (_) {}
  });

  overlayWin.loadFile(path.join(WWW_DIR, 'index.html'));
  overlayWin.once('ready-to-show', () => {
    overlayWin.setBounds(currentBounds, false);
    currentBounds = overlayWin.getBounds();
    overlayWin.showInactive();
    overlayWin.setIgnoreMouseEvents(true);
    overlayWin.setAlwaysOnTop(true, 'screen-saver');
    sendFast(`b:${currentBounds.x},${currentBounds.y},${currentBounds.width},${currentBounds.height}`);
    log(`Overlay window shown inactive & click-through. actualBounds=${JSON.stringify(currentBounds)}`);
  });
}

function createQuickPanel() {
  panelWin = new BrowserWindow({
    width: 356,
    height: 646,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload-panel.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  panelWin.loadFile(path.join(__dirname, 'panel.html'));
  panelWin.on('blur', () => {
    if (Date.now() - panelOpenedAt > 400 && panelWin && !panelWin.isDestroyed()) {
      panelWin.hide();
    }
  });
}

function showQuickPanel() {
  if (!panelWin || panelWin.isDestroyed()) createQuickPanel();
  const area = screen.getPrimaryDisplay().workArea;
  const [w, h] = panelWin.getSize();
  const x = Math.max(area.x + 8, area.x + area.width - w - 12);
  const y = Math.max(area.y + 8, area.y + area.height - h - 12);
  panelOpenedAt = Date.now();
  panelWin.setPosition(Math.round(x), Math.round(y), false);
  pushStateToPanel();
  panelWin.show();
  panelWin.focus();
}

function startInputBridge() {
  if (!fs.existsSync(BRIDGE_EXE)) {
    log(`ERROR: Bridge binary missing at ${BRIDGE_EXE}`);
    return;
  }
  bridgeProc = spawn(BRIDGE_EXE, [], {
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  log(`Started CatInputBridge PID=${bridgeProc.pid}`);
  syncBridgeHotkeyConfig();

  let buf = '';
  bridgeProc.stdout.setEncoding('utf8');
  bridgeProc.stdout.on('data', (chunk) => {
    buf += chunk;
    let idx;
    while ((idx = buf.indexOf('\n')) !== -1) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line || line === 'ready') continue;
      handleBridgeLine(line);
    }
  });

  bridgeProc.on('exit', (code) => {
    log(`CatInputBridge exited with code ${code}`);
    bridgeProc = null;
  });
}

function handleBridgeLine(line) {
  const type = line.charAt(0);
  const parts = line.slice(2).split(',');

  if (type === 'm') {
    const dip = screen.screenToDipPoint({ x: +parts[0], y: +parts[1] });
    sendFast(`m:${Math.round(dip.x)},${Math.round(dip.y)}`);
    return;
  }
  if (type === 'd') {
    const dip = screen.screenToDipPoint({ x: +parts[1], y: +parts[2] });
    sendFast(`d:${parts[0]},${Math.round(dip.x)},${Math.round(dip.y)},${parts[3] || '0'}`);
    return;
  }
  if (type === 'u') {
    const dip = screen.screenToDipPoint({ x: +parts[1], y: +parts[2] });
    sendFast(`u:${parts[0]},${Math.round(dip.x)},${Math.round(dip.y)}`);
    return;
  }
  if (type === 'w' || type === 'v') {
    sendFast(line);
    return;
  }
  if (type === 'k') {
    const digit = parseInt(parts[0], 10);
    if (digit >= 1 && digit <= 9) triggerSkillDigit(digit);
  }
}

async function runVisualSelfCheck() {
  try {
    try { if (fs.existsSync(SNAP_FLAG_FILE)) fs.unlinkSync(SNAP_FLAG_FILE); } catch (_) {}
    log('Running visual self-check (--snap)...');
    // Move cat clearly to center of primary screen
    const wa = screen.getPrimaryDisplay().workArea;
    const cx = Math.round(wa.x + wa.width * 0.5);
    const cy = Math.round(wa.y + wa.height * 0.5);
    sendFast(`m:${cx},${cy}`);
    await new Promise((r) => setTimeout(r, 1500));

    // 1. Capture overlay webContents directly
    if (overlayWin && !overlayWin.isDestroyed()) {
      const ovImg = await overlayWin.webContents.capturePage();
      fs.writeFileSync(path.join(ROOT_DIR, 'snap_overlay.png'), ovImg.toPNG());
      log(`Saved snap_overlay.png (${ovImg.getSize().width}x${ovImg.getSize().height})`);
    }

    // 2. Capture REAL desktop screen via desktopCapturer
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 1920, height: 1080 },
    });
    log(`desktopCapturer found ${sources.length} screen(s)`);
    sources.forEach((src, i) => {
      const outFile = path.join(ROOT_DIR, `snap_screen_${i}.png`);
      fs.writeFileSync(outFile, src.thumbnail.toPNG());
      log(`Saved ${outFile} (${src.name}, ${src.thumbnail.getSize().width}x${src.thumbnail.getSize().height})`);
    });

    // 3. Also show QuickPanel and snap it
    showQuickPanel();
    await new Promise((r) => setTimeout(r, 600));
    const sources2 = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 1920, height: 1080 },
    });
    if (sources2.length > 0) {
      fs.writeFileSync(path.join(ROOT_DIR, 'snap_with_panel.png'), sources2[0].thumbnail.toPNG());
      log('Saved snap_with_panel.png');
    }
    if (panelWin && !panelWin.isDestroyed()) panelWin.hide();
    log('Visual self-check COMPLETE.');
  } catch (err) {
    log(`Visual self-check ERROR: ${err && err.stack ? err.stack : err}`);
  }
}

function quitAll() {
  try {
    if (bridgeProc && !bridgeProc.killed) {
      bridgeProc.stdin.write('quit\n');
      bridgeProc.kill();
    }
  } catch (_) {}
  if (tray) { tray.destroy(); tray = null; }
  app.exit(0);
}

ipcMain.on('pet-ready', () => {
  petReady = true;
  log('Electron WebContents reported PET READY!');
  sendFast(`b:${currentBounds.x},${currentBounds.y},${currentBounds.width},${currentBounds.height}`);
  const mod = settings.hotkeyModifier === 'ctrl_alt' ? 'Ctrl+Alt' : 'Ctrl';
  syncConfigToPet(`Meow! Dùng ${mod}+1..9 hoặc bấm icon mèo ở khay ^`);
  const cur = screen.getCursorScreenPoint();
  sendFast(`m:${Math.round(cur.x)},${Math.round(cur.y)}`);
  if (SNAP_MODE) {
    runVisualSelfCheck();
  }
});

ipcMain.on('pet-yarn-hitbox', (_e, lx, ly, lr) => {
  if (!bridgeProc || bridgeProc.killed || !bridgeProc.stdin.writable) return;
  if (!settings.visible || !settings.yarnEnabled || !(lr > 0)) {
    bridgeProc.stdin.write('yr:0,0,0\n');
    return;
  }
  const gx = Math.round(currentBounds.x + lx);
  const gy = Math.round(currentBounds.y + ly);
  const phys = screen.dipToScreenPoint({ x: gx, y: gy });
  const disp = screen.getDisplayNearestPoint({ x: gx, y: gy });
  const pr = Math.max(12, Math.round(lr * (disp ? disp.scaleFactor : 1)));
  bridgeProc.stdin.write(`yr:${Math.round(phys.x)},${Math.round(phys.y)},${pr}\n`);
});

ipcMain.handle('panel-get-state', () => ({
  settings,
  monitors: getMonitorListForUI(),
  autoStart: getAutoStartEnabled(),
}));

ipcMain.on('panel-digit', (_e, digit) => triggerSkillDigit(digit));
ipcMain.on('panel-update', (_e, patch) => {
  let toast = null;
  if (patch.coat) {
    const found = COATS.find((c) => c.key === patch.coat);
    toast = found ? `Đã đổi sang ${found.label}` : null;
  } else if (patch.mode) {
    toast = patch.mode === 'roam' ? 'Chế độ: Tự do đi dạo' : patch.mode === 'sleep' ? 'Chế độ: Ngủ ngoan Zzz' : 'Chế độ: Chạy theo chuột';
  } else if (patch.scale) {
    toast = `Kích thước: ${Math.round(patch.scale * 100)}%`;
  }
  applySettingsPatch(patch, toast);
});
ipcMain.on('panel-monitor', (_e, idx) => {
  settings.monitorIndex = idx;
  saveSettings(settings);
  applyOverlayBounds();
  syncConfigToPet(idx === 0 ? 'Hiển thị trên tất cả màn hình' : `Chuyển sang Màn hình ${idx}`);
  pushStateToPanel();
});
ipcMain.on('panel-autostart', (_e, enabled) => setAutoStartEnabled(enabled));
ipcMain.on('panel-spawn-extra', () => spawnExtraPet());
ipcMain.on('panel-hide', () => { if (panelWin && !panelWin.isDestroyed()) panelWin.hide(); });
ipcMain.on('panel-quit', () => quitAll());

app.on('second-instance', () => {
  log('Second instance launched -> waking QuickPanel & showing cat.');
  if (!settings.visible) applySettingsPatch({ visible: true }, 'Bé mèo đây rồi!');
  showQuickPanel();
});

app.whenReady().then(() => {
  try { fs.writeFileSync(LOG_PATH, '', 'utf8'); } catch (_) {}
  log(`CatCursorPet Electron starting... (snap=${SNAP_MODE}, monitorIndex=${settings.monitorIndex})`);

  createOverlayWindow();
  createQuickPanel();

  tray = new Tray(getTrayIcon(settings.coat));
  tray.setToolTip('Cat Cursor Pet — Nhấp trái mở bảng điều khiển, chuột phải mở menu');
  rebuildTrayMenu();
  tray.on('click', () => {
    if (panelWin && !panelWin.isDestroyed() && panelWin.isVisible()) {
      panelWin.hide();
    } else {
      showQuickPanel();
    }
  });

  startInputBridge();

  screen.on('display-metrics-changed', () => {
    applyOverlayBounds();
    pushStateToPanel();
  });
  screen.on('display-added', () => {
    applyOverlayBounds();
    pushStateToPanel();
  });
  screen.on('display-removed', () => {
    applyOverlayBounds();
    pushStateToPanel();
  });
});

app.on('before-quit', () => {
  try { if (bridgeProc && !bridgeProc.killed) bridgeProc.kill(); } catch (_) {}
});
