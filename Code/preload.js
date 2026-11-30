const { contextBridge, ipcRenderer } = require('electron');
const Store = require('electron-store');

const store = new Store();

contextBridge.exposeInMainWorld('notaAPI', {
  carregarNotas: () => store.get('listaNotas', []),
  guardarNotas: (notas) => store.set('listaNotas', notas),
  carregarIdioma: () => store.get('idioma', 'pt-PT'),
  definirIdioma: (idioma) => ipcRenderer.send('definir-idioma', idioma),
  aoAlterarIdioma: (callback) => {
    ipcRenderer.on('idioma-alterado', (_event, idioma) => callback(idioma));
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