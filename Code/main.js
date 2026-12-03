const { app, BrowserWindow, dialog, globalShortcut, ipcMain, Menu, screen, Tray } = require('electron');
const { configurarAtualizacoes } = require('./updater');
const Store = require('electron-store');
const { randomUUID } = require('crypto');
const fs = require('fs').promises;
const path = require('path');

if (process.platform === 'win32') {
  app.setAppUserModelId('com.noteblock.app');
}

const store = new Store();
const iconPath = path.join(__dirname, 'images', 'icon.ico');
const IDIOMAS_SUPORTADOS = new Set(['pt-PT', 'en-GB', 'es-ES', 'fr-FR', 'de-DE']);

let isQuitting = false;
let menuWindow = null;
let tray = null;
const janelasNotas = new Map();
const limitesNotasAntesAlarme = new Map();
const timersLimites = new Map();
const eliminacoesPendentes = new Map();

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
  const bounds = limitesNotasAntesAlarme.get(win.id) || win.getBounds();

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
  menuWindow = win;

  win.once('ready-to-show', () => {
    win.show();
  });

  win.on('minimize', (event) => {
    event.preventDefault();
    win.hide();
  });

  win.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      win.hide();
    }
  });

  win.on('closed', () => {
    if (menuWindow === win) {
      menuWindow = null;
    }
  });

  win.loadFile('menu.html');
}

function mostrarMenu() {
  if (!menuWindow || menuWindow.isDestroyed()) return;
  if (menuWindow.isMinimized()) menuWindow.restore();
  menuWindow.show();
  menuWindow.focus();
}

function enviarEventoMenu(canal, dados) {
  if (!menuWindow || menuWindow.isDestroyed()) return;

  const enviar = () => {
    if (menuWindow && !menuWindow.isDestroyed()) {
      menuWindow.webContents.send(canal, dados);
    }
  };

  if (menuWindow.webContents.isLoading()) {
    menuWindow.webContents.once('did-finish-load', enviar);
  } else {
    enviar();
  }
}

function alternarNotas() {
  const notas = Array.from(janelasNotas.values()).filter((win) => !win.isDestroyed());
  if (notas.length === 0) {
    mostrarMenu();
    return;
  }

  const algumaVisivel = notas.some((win) => win.isVisible());
  notas.forEach((win) => {
    if (algumaVisivel) {
      win.hide();
    } else {
      win.show();
    }
  });

  if (!algumaVisivel) {
    notas[notas.length - 1].focus();
  }
}

function criarBandeja() {
  tray = new Tray(iconPath);
  tray.setToolTip('NoteBlock');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir NoteBlock', click: mostrarMenu },
    { label: 'Alternar notas (Ctrl+Shift+N)', click: alternarNotas },
    { type: 'separator' },
    { label: 'Sair', click: () => app.quit() }
  ]));
  tray.on('click', mostrarMenu);
}

function validarBackup(backup) {
  if (
    !backup ||
    backup.formato !== 'noteblock-backup' ||
    backup.versao !== 1 ||
    !Array.isArray(backup.notas)
  ) {
    throw new Error('BACKUP_INVALIDO');
  }

  const ids = new Set();
  backup.notas.forEach((nota) => {
    if (
      !nota ||
      typeof nota !== 'object' ||
      Array.isArray(nota) ||
      !(
        (typeof nota.id === 'number' && Number.isFinite(nota.id)) ||
        (typeof nota.id === 'string' && nota.id.trim())
      ) ||
      (nota.titulo !== undefined && typeof nota.titulo !== 'string') ||
      (nota.conteudo !== undefined && typeof nota.conteudo !== 'string')
    ) {
      throw new Error('BACKUP_INVALIDO');
    }

    const id = String(nota.id);
    if (ids.has(id)) {
      throw new Error('BACKUP_INVALIDO');
    }
    ids.add(id);
  });

  return backup.notas;
}

function escaparHtml(valor) {
  return String(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatarMarkdownInline(texto) {
  const formatarTexto = (valor) => escaparHtml(valor)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/__(.+?)__/g, '<strong>$1</strong>')
    .replace(/~~(.+?)~~/g, '<s>$1</s>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/_(.+?)_/g, '<em>$1</em>');
  const links = /(!?)\[([^\]]+)\]\(([^)\s]+)\)/g;
  let html = '';
  let posicao = 0;
  let resultado;

  while ((resultado = links.exec(texto)) !== null) {
    html += formatarTexto(texto.slice(posicao, resultado.index));
    const imagem = resultado[1] === '!';
    const url = resultado[3];
    const urlPermitida = imagem
      ? /^(https?:\/\/|data:image\/(?:png|jpeg|gif|webp);base64,)/i.test(url)
      : /^(https?:\/\/|mailto:)/i.test(url);

    if (!urlPermitida) {
      html += formatarTexto(resultado[2]);
    } else if (imagem) {
      html += `<img alt="${escaparHtml(resultado[2])}" src="${escaparHtml(url)}">`;
    } else {
      html += `<a href="${escaparHtml(url)}">${formatarTexto(resultado[2])}</a>`;
    }

    posicao = links.lastIndex;
  }

  return html + formatarTexto(texto.slice(posicao));
}

function converterMarkdownParaHtml(markdown) {
  const linhas = markdown.replace(/\r\n?/g, '\n').split('\n');
  const blocos = [];
  let indice = 0;

  while (indice < linhas.length) {
    const linha = linhas[indice].trim();
    if (!linha) {
      indice += 1;
      continue;
    }

    const cabecalho = linha.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (cabecalho) {
      const nivel = cabecalho[1].length;
      blocos.push(`<h${nivel}>${formatarMarkdownInline(cabecalho[2])}</h${nivel}>`);
      indice += 1;
      continue;
    }

    if (/^>\s?/.test(linha)) {
      const citacao = [];
      while (indice < linhas.length && /^>\s?/.test(linhas[indice].trim())) {
        citacao.push(linhas[indice].trim().replace(/^>\s?/, ''));
        indice += 1;
      }
      blocos.push(`<blockquote>${converterMarkdownParaHtml(citacao.join('\n'))}</blockquote>`);
      continue;
    }

    const itemLista = linha.match(/^([-*+]|\d+\.)\s+(.+)$/);
    if (itemLista) {
      const tag = /^\d/.test(itemLista[1]) ? 'ol' : 'ul';
      const itens = [];
      while (indice < linhas.length) {
        const item = linhas[indice].trim().match(/^([-*+]|\d+\.)\s+(.+)$/);
        if (!item || (/^\d/.test(item[1]) ? 'ol' : 'ul') !== tag) break;
        itens.push(`<li>${formatarMarkdownInline(item[2])}</li>`);
        indice += 1;
      }
      blocos.push(`<${tag}>${itens.join('')}</${tag}>`);
      continue;
    }

    const paragrafo = [linha];
    indice += 1;
    while (indice < linhas.length && linhas[indice].trim()) {
      const proximaLinha = linhas[indice].trim();
      if (/^(#{1,6}\s+|>\s?|[-*+]\s+|\d+\.\s+)/.test(proximaLinha)) break;
      paragrafo.push(proximaLinha);
      indice += 1;
    }
    blocos.push(`<p>${paragrafo.map(formatarMarkdownInline).join('<br>')}</p>`);
  }

  return blocos.join('');
}

function criarNotaMarkdown(markdown, nomeFicheiro, notasAtuais) {
  const metadadosFundo = markdown.match(
    /^<!-- noteblock-background:[ \t]*([a-z0-9-]+)[ \t]*-->[ \t]*\r?\n(?:[ \t]*\r?\n)?/
  );
  const fundosValidos = new Set([
    'amarelo',
    'rosa',
    'azul',
    'verde',
    'lilas',
    'pastel',
    'por-do-sol',
    'pautado'
  ]);
  const fundo = metadadosFundo && fundosValidos.has(metadadosFundo[1])
    ? metadadosFundo[1]
    : undefined;
  if (metadadosFundo) markdown = markdown.slice(metadadosFundo[0].length);

  const linhas = markdown.replace(/\r\n?/g, '\n').split('\n');
  const indiceTitulo = linhas.findIndex((linha) => linha.trim());
  let titulo = nomeFicheiro;

  if (indiceTitulo !== -1) {
    const cabecalho = linhas[indiceTitulo].trim().match(/^#\s+(.+)$/);
    if (cabecalho) {
      titulo = cabecalho[1].trim();
      linhas.splice(indiceTitulo, 1);
    }
  }

  const idsExistentes = new Set(notasAtuais.map((nota) => String(nota.id)));
  let id = Date.now();
  while (idsExistentes.has(String(id))) id += 1;

  return {
    id,
    titulo: titulo || 'Nota importada',
    conteudo: converterMarkdownParaHtml(linhas.join('\n')),
    ...(fundo ? { fundo } : {}),
    desenho: '',
    afixada: false,
    importante: false,
    checklist: [],
    alarmes: []
  };
}

function nomeFicheiroSeguro(nome) {
  const nomeSeguro = String(nome || 'nota')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/[. ]+$/g, '')
    .trim();
  return nomeSeguro || 'nota';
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

  win.on('closed', () => {
    limitesNotasAntesAlarme.delete(win.id);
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

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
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
  criarBandeja();
  if (!globalShortcut.register('CommandOrControl+Shift+N', alternarNotas)) {
    console.warn('Não foi possível registar o atalho global Ctrl+Shift+N.');
  }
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

ipcMain.handle('ajustar-janela-alarme', (event, aberta) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed() || !win.notaId) {
    throw new Error('JANELA_NOTA_INDISPONIVEL');
  }
  if (typeof aberta !== 'boolean') {
    throw new Error('ESTADO_PAINEL_ALARME_INVALIDO');
  }

  if (aberta) {
    if (limitesNotasAntesAlarme.has(win.id)) return true;

    const bounds = win.getBounds();
    const workArea = screen.getDisplayMatching(bounds).workArea;
    const width = Math.min(Math.max(bounds.width, 520), workArea.width);
    const height = Math.min(Math.max(bounds.height, 680), workArea.height);
    const x = Math.min(Math.max(bounds.x, workArea.x), workArea.x + workArea.width - width);
    const y = Math.min(Math.max(bounds.y, workArea.y), workArea.y + workArea.height - height);

    limitesNotasAntesAlarme.set(win.id, bounds);
    win.setBounds({ x, y, width, height }, true);
    return true;
  }

  const boundsOriginais = limitesNotasAntesAlarme.get(win.id);
  if (boundsOriginais) {
    win.setBounds(boundsOriginais, true);
    limitesNotasAntesAlarme.delete(win.id);
  }
  return true;
});

ipcMain.handle('carregar-volume-alarme', () => {
  const volume = store.get('volumeAlarme', 1);
  return typeof volume === 'number' && Number.isFinite(volume) && volume >= 0 && volume <= 1
    ? volume
    : 1;
});

ipcMain.handle('guardar-volume-alarme', (_event, volume) => {
  if (typeof volume !== 'number' || !Number.isFinite(volume) || volume < 0 || volume > 1) {
    throw new Error('VOLUME_ALARME_INVALIDO');
  }

  store.set('volumeAlarme', volume);
  BrowserWindow.getAllWindows().forEach((janela) => {
    if (!janela.isDestroyed()) {
      janela.webContents.send('volume-alarme-alterado', volume);
    }
  });
  return volume;
});

ipcMain.on('minimizar-janela', (event) => {
  const janela = BrowserWindow.fromWebContents(event.sender);
  if (janela) {
    if (janela === menuWindow) {
      janela.hide();
    } else {
      janela.minimize();
    }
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

ipcMain.handle('eliminar-nota-com-undo', async (_event, notaId) => {
  const notas = store.get('listaNotas', []);
  const indice = notas.findIndex((nota) => String(nota.id) === String(notaId));
  if (indice === -1) {
    throw new Error('NOTA_NAO_ENCONTRADA');
  }

  const nota = notas[indice];
  const entradaJanela = Array.from(janelasNotas.entries()).find(
    ([id]) => String(id) === String(notaId)
  );
  const janelaNota = entradaJanela ? entradaJanela[1] : null;
  const token = randomUUID();
  const eliminacao = {
    nota,
    indice,
    idAnterior: indice > 0 ? notas[indice - 1].id : null,
    idSeguinte: indice + 1 < notas.length ? notas[indice + 1].id : null,
    estavaAberta: Boolean(janelaNota && !janelaNota.isDestroyed()),
    timer: null
  };

  eliminacoesPendentes.set(token, eliminacao);
  store.set('listaNotas', notas.filter((_item, index) => index !== indice));
  if (janelaNota && !janelaNota.isDestroyed()) {
    janelaNota.close();
  }

  mostrarMenu();
  enviarEventoMenu('nota-eliminada', {
    token,
    titulo: typeof nota.titulo === 'string' ? nota.titulo : ''
  });

  eliminacao.timer = setTimeout(() => {
    eliminacoesPendentes.delete(token);
    enviarEventoMenu('nota-eliminacao-expirada', token);
  }, 5000);

  return { token };
});

ipcMain.handle('desfazer-eliminacao-nota', async (_event, token) => {
  const eliminacao = eliminacoesPendentes.get(token);
  if (!eliminacao) {
    return { restaurada: false };
  }

  const notas = store.get('listaNotas', []);
  if (notas.some((nota) => String(nota.id) === String(eliminacao.nota.id))) {
    throw new Error('NOTA_ID_CONFLITO');
  }

  const indiceSeguinte = eliminacao.idSeguinte === null
    ? -1
    : notas.findIndex((nota) => String(nota.id) === String(eliminacao.idSeguinte));
  const indiceAnterior = eliminacao.idAnterior === null
    ? -1
    : notas.findIndex((nota) => String(nota.id) === String(eliminacao.idAnterior));
  const indiceRestauracao = indiceSeguinte !== -1
    ? indiceSeguinte
    : indiceAnterior !== -1
      ? indiceAnterior + 1
      : Math.min(eliminacao.indice, notas.length);
  notas.splice(indiceRestauracao, 0, eliminacao.nota);
  store.set('listaNotas', notas);
  clearTimeout(eliminacao.timer);
  eliminacoesPendentes.delete(token);

  if (eliminacao.estavaAberta) {
    createNoteWindow(eliminacao.nota.id);
  }

  return { restaurada: true };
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

ipcMain.handle('exportar-backup', async (event, notas) => {
  if (!Array.isArray(notas)) {
    throw new Error('Não foi possível exportar notas inválidas.');
  }

  const janela = BrowserWindow.fromWebContents(event.sender);
  const resultado = await dialog.showSaveDialog(janela, {
    title: 'Exportar backup NoteBlock',
    defaultPath: 'NoteBlock-backup.json',
    filters: [{ name: 'Backup NoteBlock (*.json)', extensions: ['json'] }]
  });
  if (resultado.canceled || !resultado.filePath) {
    return { cancelado: true };
  }

  const backup = {
    formato: 'noteblock-backup',
    versao: 1,
    exportadoEm: new Date().toISOString(),
    notas
  };
  await fs.writeFile(resultado.filePath, JSON.stringify(backup, null, 2), 'utf8');
  return { cancelado: false };
});

ipcMain.handle('importar-backup', async (event, notasAtuais) => {
  if (!Array.isArray(notasAtuais)) {
    throw new Error('Não foi possível importar notas inválidas.');
  }

  const janela = BrowserWindow.fromWebContents(event.sender);
  const resultado = await dialog.showOpenDialog(janela, {
    title: 'Importar backup ou nota NoteBlock',
    properties: ['openFile'],
    filters: [{
      name: 'Backup NoteBlock ou nota Markdown (*.json; *.md)',
      extensions: ['json', 'md']
    }]
  });
  if (resultado.canceled || resultado.filePaths.length === 0) {
    return { cancelado: true };
  }

  const caminhoFicheiro = resultado.filePaths[0];
  const conteudo = await fs.readFile(caminhoFicheiro, 'utf8');
  let notasImportadas;
  if (path.extname(caminhoFicheiro).toLowerCase() === '.md') {
    notasImportadas = [
      criarNotaMarkdown(
        conteudo,
        path.basename(caminhoFicheiro, path.extname(caminhoFicheiro)),
        notasAtuais
      )
    ];
  } else {
    let backup;
    try {
      backup = JSON.parse(conteudo);
    } catch (_error) {
      throw new Error('BACKUP_INVALIDO');
    }
    notasImportadas = validarBackup(backup);
  }

  const notasMescladas = notasAtuais.slice();
  const indicesPorId = new Map(
    notasMescladas.map((nota, index) => [String(nota.id), index])
  );
  const idsAtualizados = [];
  let adicionadas = 0;
  let atualizadas = 0;

  notasImportadas.forEach((nota) => {
    const id = String(nota.id);
    const indiceExistente = indicesPorId.get(id);
    if (indiceExistente === undefined) {
      indicesPorId.set(id, notasMescladas.length);
      notasMescladas.push(nota);
      adicionadas += 1;
    } else {
      idsAtualizados.push(notasMescladas[indiceExistente].id);
      notasMescladas[indiceExistente] = nota;
      atualizadas += 1;
    }
  });

  store.set('listaNotas', notasMescladas);
  idsAtualizados.forEach((notaId) => {
    const win = janelasNotas.get(notaId);
    if (win && !win.isDestroyed()) {
      win.webContents.reload();
    }
  });

  return {
    cancelado: false,
    notas: notasMescladas,
    adicionadas,
    atualizadas
  };
});

ipcMain.handle('exportar-nota', async (event, pedido) => {
  if (
    !pedido ||
    (typeof pedido.notaId !== 'number' && typeof pedido.notaId !== 'string') ||
    typeof pedido.titulo !== 'string' ||
    typeof pedido.texto !== 'string' ||
    typeof pedido.markdown !== 'string'
  ) {
    throw new Error('Não foi possível exportar a nota.');
  }

  const nomeBase = nomeFicheiroSeguro(pedido.titulo);
  const janela = BrowserWindow.fromWebContents(event.sender);
  const resultado = await dialog.showSaveDialog(janela, {
    title: 'Exportar nota',
    defaultPath: `${nomeBase}.md`,
    filters: [
      { name: 'Markdown (*.md)', extensions: ['md'] },
      { name: 'Texto (*.txt)', extensions: ['txt'] }
    ]
  });
  if (resultado.canceled || !resultado.filePath) {
    return { cancelado: true };
  }

  const extensao = path.extname(resultado.filePath).toLowerCase();
  const usarTexto = extensao === '.txt' || (extensao !== '.md' && resultado.filterIndex === 1);
  await fs.writeFile(
    resultado.filePath,
    usarTexto ? pedido.texto : pedido.markdown,
    'utf8'
  );
  return { cancelado: false };
});

