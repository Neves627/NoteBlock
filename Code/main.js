const { app, BrowserWindow, ipcMain } = require('electron');
const { configurarAtualizacoes } = require('./updater');
const Store = require('electron-store');
const path = require('path');

if (process.platform === 'win32') {
  app.setAppUserModelId('com.noteblock.app');
}

const store = new Store();
const iconPath = path.join(__dirname, 'images', 'icon.ico');
const IDIOMAS_SUPORTADOS = new Set(['pt-PT', 'en-GB', 'es-ES', 'fr-FR', 'de-DE']);

let isQuitting = false;
const janelasNotas = new Map();
const timersLimites = new Map();

function limparTimerNota(notaId) {
  const timer = timersLimites.get(notaId);
  if (timer) {
    clearTimeout(timer);
    timersLimites.delete(notaId);
  }
}

const LARGURA_CHECKLIST = 260;
const checklistsAbertas = new Set();

function obterLarguraBaseNota(notaId, win) {
  const [width] = win.getSize();
  return checklistsAbertas.has(notaId) ? Math.max(300, width - LARGURA_CHECKLIST) : width;
}

function guardarLimitesNota(notaId, win) {
  limparTimerNota(notaId);
  if (!win || win.isDestroyed()) return;
  const bounds = win.getBounds();

  if (typeof bounds.width === 'number' && typeof bounds.height === 'number') {
    const tamanhosNotas = store.get('tamanhosNotas', {});
    tamanhosNotas[notaId] = { width: bounds.width, height: bounds.height };
    store.set('tamanhosNotas', tamanhosNotas);
  }

  if (typeof bounds.x === 'number' && typeof bounds.y === 'number') {
    const posicoesNotas = store.get('posicoesNotas', {});
    posicoesNotas[notaId] = { x: bounds.x, y: bounds.y };
    store.set('posicoesNotas', posicoesNotas);
  }
}

function agendarGuardarLimitesNota(notaId, win, atrasoMs = 180) {
  limparTimerNota(notaId);
  const timer = setTimeout(() => {
    timersLimites.delete(notaId);
    guardarLimitesNota(notaId, win);
  }, atrasoMs);
  timersLimites.set(notaId, timer);
}

function guardarTodasAsNotasAbertas() {
  janelasNotas.forEach((win, notaId) => {
    guardarLimitesNota(notaId, win);
  });
}

function adicionarNotaAberta(notaId) {
  const abertas = store.get('notasAbertas', []);
  if (!abertas.includes(notaId)) {
    abertas.push(notaId);
    store.set('notasAbertas', abertas);
  }
}

function removerNotaAberta(notaId) {
  const abertas = store.get('notasAbertas', []);
  const filtradas = abertas.filter((id) => id !== notaId);
  store.set('notasAbertas', filtradas);
}

function createMenuWindow() {
  const win = new BrowserWindow({
    width: 640,
    height: 440,
    minWidth: 560,
    minHeight: 380,
    frame: false,
    alwaysOnTop: false,
    resizable: true,
    show: false,
    backgroundColor: '#12101c',
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      sandbox: false
    }
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  win.loadFile('menu.html');
}

function createNoteWindow(notaId) {
  if (!notaId) return;

  const existente = janelasNotas.get(notaId);
  if (existente && !existente.isDestroyed()) {
    existente.focus();
    adicionarNotaAberta(notaId);
    return;
  }

  const tamanhosNotas = store.get('tamanhosNotas', {});
  const posicoesNotas = store.get('posicoesNotas', {});
  const listaNotas = store.get('listaNotas', []);
  const notaInfo = listaNotas.find((n) => n.id === notaId);
  const estaAfixada = Boolean(notaInfo && notaInfo.afixada);

  const tamanhoGuardado = tamanhosNotas[notaId] || { width: 300, height: 350 };
  const posicaoGuardada = posicoesNotas[notaId];
  const temPosicao =
    posicaoGuardada &&
    typeof posicaoGuardada.x === 'number' &&
    typeof posicaoGuardada.y === 'number';

  const opcoesJanela = {
    width: tamanhoGuardado.width,
    height: tamanhoGuardado.height,
    frame: false,
    alwaysOnTop: estaAfixada,
    resizable: true,
    show: false,
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      sandbox: false
    }
  };

  if (temPosicao) {
    opcoesJanela.x = posicaoGuardada.x;
    opcoesJanela.y = posicaoGuardada.y;
  }

  const win = new BrowserWindow(opcoesJanela);
  win.notaId = notaId;
  win.setAlwaysOnTop(estaAfixada);
  janelasNotas.set(notaId, win);
  adicionarNotaAberta(notaId);

  if (temPosicao) {
    win.setPosition(posicaoGuardada.x, posicaoGuardada.y);
  }

  win.once('ready-to-show', () => {
    if (temPosicao) {
      win.setPosition(posicaoGuardada.x, posicaoGuardada.y);
    }
    win.show();
  });

  win.on('resize', () => agendarGuardarLimitesNota(notaId, win));
  win.on('resized', () => agendarGuardarLimitesNota(notaId, win));
  win.on('move', () => agendarGuardarLimitesNota(notaId, win));
  win.on('moved', () => agendarGuardarLimitesNota(notaId, win));

  win.on('close', () => {
    guardarLimitesNota(notaId, win);
    janelasNotas.delete(notaId);

    if (!isQuitting) {
      removerNotaAberta(notaId);
    }
  });

  win.loadFile('index.html', { query: { id: notaId } });
}

function reabrirNotasGuardadas() {
  const notasAbertas = store.get('notasAbertas', []);
  const listaNotas = store.get('listaNotas', []);
  const idsExistentes = new Set(listaNotas.map((n) => n.id));

  const idsValidos = notasAbertas.filter((id) => idsExistentes.has(id));
  store.set('notasAbertas', idsValidos);

  idsValidos.forEach((notaId) => {
    createNoteWindow(notaId);
  });
}

function prepararEncerramento() {
  isQuitting = true;
  guardarTodasAsNotasAbertas();
}

app.on('before-quit', () => {
  prepararEncerramento();
});

process.on('SIGINT', () => {
  prepararEncerramento();
  app.exit(0);
});

process.on('SIGTERM', () => {
  prepararEncerramento();
  app.exit(0);
});

app.whenReady().then(() => {
  app.setAppUserModelId('com.noteblock.app');

  createMenuWindow();
  reabrirNotasGuardadas();

  if (app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: true });
    configurarAtualizacoes();
  }
});

ipcMain.on('fechar-janela', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) win.close();
});

ipcMain.on('abrir-nota', (event, notaId) => {
  createNoteWindow(notaId);
});

ipcMain.on('minimizar-janela', (event) => {
  const janela = BrowserWindow.fromWebContents(event.sender);
  if (janela) {
    janela.minimize();
  }
});

ipcMain.on('fechar-nota-id', (event, notaId) => {
  removerNotaAberta(notaId);
  const janelas = BrowserWindow.getAllWindows();
  janelas.forEach((win) => {
    if (win.notaId === notaId) {
      win.close();
    }
  });
});

ipcMain.on('definir-sempre-no-topo-nota', (event, { notaId, estado }) => {
  const win = janelasNotas.get(notaId) || BrowserWindow.fromWebContents(event.sender);
  if (win && !win.isDestroyed()) {
    win.setAlwaysOnTop(Boolean(estado));
  }
});

ipcMain.on('definir-idioma', (_event, idioma) => {
  if (typeof idioma !== 'string' || !IDIOMAS_SUPORTADOS.has(idioma)) {
    console.warn(`Pedido para idioma não suportado ignorado: ${String(idioma)}`);
    return;
  }

  store.set('idioma', idioma);
  BrowserWindow.getAllWindows().forEach((janela) => {
    if (!janela.isDestroyed()) {
      janela.webContents.send('idioma-alterado', idioma);
    }
  });
});


