const { contextBridge, ipcRenderer } = require('electron');
const Store = require('electron-store');

const store = new Store();

contextBridge.exposeInMainWorld('notaAPI', {
  carregarNotas: () => store.get('listaNotas', []),
  guardarNotas: (notas) => store.set('listaNotas', notas),
  carregarIdioma: () => store.get('idioma', 'pt-PT'),
  carregarVolumeAlarme: () => ipcRenderer.invoke('carregar-volume-alarme'),
  guardarVolumeAlarme: (volume) => ipcRenderer.invoke('guardar-volume-alarme', volume),
  aoAlterarVolumeAlarme: (callback) => {
    ipcRenderer.on('volume-alarme-alterado', (_event, volume) => callback(volume));
  },
  ajustarJanelaAlarme: (aberta) => ipcRenderer.invoke('ajustar-janela-alarme', aberta),
  definirIdioma: (idioma) => ipcRenderer.send('definir-idioma', idioma),
  aoAlterarIdioma: (callback) => {
    ipcRenderer.on('idioma-alterado', (_event, idioma) => callback(idioma));
  },
  exportarBackup: () =>
    ipcRenderer.invoke('exportar-backup', store.get('listaNotas', [])),
  importarBackup: async () => {
    const resultado = await ipcRenderer.invoke('importar-backup', store.get('listaNotas', []));
    if (!resultado.cancelado) {
      store.set('listaNotas', resultado.notas);
    }
    return resultado;
  },
  exportarNota: (pedido) => ipcRenderer.invoke('exportar-nota', pedido),
  eliminarNotaComUndo: (notaId) => ipcRenderer.invoke('eliminar-nota-com-undo', notaId),
  desfazerEliminacaoNota: (token) => ipcRenderer.invoke('desfazer-eliminacao-nota', token),
  aoEliminarNota: (callback) => {
    ipcRenderer.on('nota-eliminada', (_event, eliminacao) => callback(eliminacao));
  },
  aoExpirarEliminacaoNota: (callback) => {
    ipcRenderer.on('nota-eliminacao-expirada', (_event, token) => callback(token));
  },

  abrirNotaJanela: (notaId) => ipcRenderer.send('abrir-nota', notaId),
  fecharNotaPorId: (notaId) => ipcRenderer.send('fechar-nota-id', notaId),
  fecharJanela: () => ipcRenderer.send('fechar-janela'),
  minimizarJanela: () => ipcRenderer.send('minimizar-janela'),
  definirSempreNoTopoNota: (notaId, estado) =>
    ipcRenderer.send('definir-sempre-no-topo-nota', { notaId, estado }),
  definirLarguraChecklistNota: (notaId, aberta) =>
  ipcRenderer.send('definir-largura-checklist-nota', { notaId, aberta }),
});