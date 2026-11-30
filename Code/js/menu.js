// ============================================
// CONTROLLER DE NOTAS — menu.js
// ============================================
const inputNovoNome = document.getElementById('inputNovoNome');
const btnCriarNota = document.getElementById('btnCriarNota');
const inputProcurarNota = document.getElementById('inputProcurarNota');
const listaNotasContainer = document.getElementById('listaNotasContainer');

const btnMinimizar = document.getElementById('btnMinimizar');
const btnTema = document.getElementById('btnTema');
const btnFechar = document.getElementById('btnFechar');
const btnIdioma = document.getElementById('btnIdioma');
const menuIdiomas = document.getElementById('menuIdiomas');
const traduzirMenu = (chave, valores) => window.appI18n.traduzir(chave, valores);

let termoPesquisa = '';

// Mesmos IDs e CSS de fundos.js para refletir o fundo da nota na bolinha
const FUNDOS_CSS = {
  'amarelo': '#fff2ba',
  'rosa': '#ffd6e0',
  'azul': '#cfe8ff',
  'verde': '#d4f5d0',
  'lilas': '#e4d9ff',
  'pastel': 'linear-gradient(135deg, #ffd6e0, #cfe8ff)',
  'por-do-sol': 'linear-gradient(160deg, #ffe29f, #ffa99f 55%, #ff719a)',
  'pautado': 'repeating-linear-gradient(#fffdf2 0 23px, #cfe3f5 23px 24px)'
};

// Controlos da janela
if (btnMinimizar) {
  btnMinimizar.addEventListener('click', () => window.notaAPI.minimizarJanela());
}

if (btnFechar) {
  btnFechar.addEventListener('click', () => window.notaAPI.fecharJanela());
}

function aplicarTema(tema) {
  const isDark = tema === 'dark';

  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  document.documentElement.classList.toggle('dark', isDark);
  document.body.classList.toggle('dark-theme', isDark);

  localStorage.setItem('noteblock-tema', isDark ? 'dark' : 'light');

  if (btnTema) {
    const icone = btnTema.querySelector('i');
    if (icone) {
      icone.className = isDark
        ? 'mdi mdi-weather-night text-sm text-amber-300'
        : 'mdi mdi-white-balance-sunny text-sm text-amber-500';
    }
    btnTema.title = traduzirMenu(isDark ? 'theme.switchToLight' : 'theme.switchToDark');
    btnTema.setAttribute('aria-label', btnTema.title);
  }
}

const temaGuardado = localStorage.getItem('noteblock-tema') || 'dark';
aplicarTema(temaGuardado);

if (btnTema) {
  btnTema.addEventListener('click', () => {
    const estaEscuro = document.documentElement.classList.contains('dark');
    aplicarTema(estaEscuro ? 'light' : 'dark');
  });
}

function atualizarIdiomaSelecionado() {
  if (!btnIdioma) return;

  const idioma = window.appI18n.idiomas.find(
    (opcao) => opcao.codigo === window.appI18n.idiomaAtual
  );
  if (!idioma) return;

  const bandeira = document.getElementById('bandeiraIdioma');
  if (bandeira) bandeira.textContent = idioma.bandeira;

  btnIdioma.title = traduzirMenu('language.current', { language: idioma.nome });
  btnIdioma.setAttribute('aria-label', btnIdioma.title);

  if (menuIdiomas) {
    menuIdiomas.querySelectorAll('[data-idioma]').forEach((opcao) => {
      opcao.setAttribute('aria-checked', String(opcao.dataset.idioma === idioma.codigo));
    });
  }
}

function fecharMenuIdiomas() {
  if (!btnIdioma || !menuIdiomas) return;
  menuIdiomas.classList.add('hidden');
  btnIdioma.setAttribute('aria-expanded', 'false');
}

if (btnIdioma && menuIdiomas) {
  btnIdioma.addEventListener('click', (e) => {
    e.stopPropagation();
    const vaiAbrir = menuIdiomas.classList.contains('hidden');
    menuIdiomas.classList.toggle('hidden', !vaiAbrir);
    btnIdioma.setAttribute('aria-expanded', String(vaiAbrir));
  });

  menuIdiomas.addEventListener('click', (e) => {
    e.stopPropagation();
  });

  menuIdiomas.querySelectorAll('[data-idioma]').forEach((opcao) => {
    opcao.addEventListener('click', () => {
      window.notaAPI.definirIdioma(opcao.dataset.idioma);
      fecharMenuIdiomas();
    });
  });

  document.addEventListener('click', fecharMenuIdiomas);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') fecharMenuIdiomas();
  });
}

atualizarIdiomaSelecionado();

window.addEventListener('idioma-alterado', () => {
  atualizarIdiomaSelecionado();
  aplicarTema(document.documentElement.dataset.theme);
  renderizarListaNotas();
});

function obterFundoNota(nota) {
  const id = nota.fundo || 'amarelo';
  if (FUNDOS_CSS[id]) {
    return FUNDOS_CSS[id];
  }
  if (
    typeof id === 'string' &&
    (id.startsWith('#') || id.startsWith('rgb') || id.includes('gradient') || id.includes('url('))
  ) {
    return id;
  }
  return FUNDOS_CSS.amarelo;
}

function renderizarNotasAfixadas(notas) {
  const container = document.getElementById('notasAfixadasContainer');
  if (!container) return;

  const notasAfixadas = notas.filter((nota) => Boolean(nota.importante));
  container.innerHTML = '';

  if (notasAfixadas.length === 0) {
    const vazio = document.createElement('p');
    vazio.className = 'col-span-full rounded-xl border border-dashed border-pink-200 px-3 py-4 text-center text-xs text-slate-500 dark:border-purple-400/20 dark:text-slate-400';
    vazio.textContent = termoPesquisa
      ? traduzirMenu('menu.noPinnedSearchResults')
      : traduzirMenu('menu.noPinned');
    container.appendChild(vazio);
    return;
  }

  notasAfixadas.forEach((nota) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className =
      'pinned-note-item flex min-w-0 items-center gap-2 rounded-xl border border-pink-200 bg-white/80 px-3 py-2 text-left text-sm text-slate-700 transition hover:border-pink-300 hover:bg-pink-50 dark:border-purple-400/20 dark:bg-[#221d35] dark:text-slate-200 dark:hover:bg-[#2b2442]';

    const icone = document.createElement('i');
    icone.className = 'pinned-note-icon mdi mdi-pin text-pink-600 dark:text-purple-300';
    icone.setAttribute('aria-hidden', 'true');

    const titulo = document.createElement('span');
    titulo.className = 'truncate';
    titulo.textContent = nota.titulo && nota.titulo.trim() ? nota.titulo : traduzirMenu('menu.untitled');

    item.appendChild(icone);
    item.appendChild(titulo);
    item.addEventListener('click', () => {
      window.notaAPI.abrirNotaJanela(nota.id);
    });

    container.appendChild(item);
  });
}

function alternarImportanciaNota(notaId) {
  const notas = window.notaAPI.carregarNotas();
  const nota = notas.find((item) => item.id === notaId);

  if (!nota) {
    console.warn(`Nota ${notaId} não encontrada ao alterar importância.`);
    return;
  }

  nota.importante = !Boolean(nota.importante);
  window.notaAPI.guardarNotas(notas);
  renderizarListaNotas();
}

// Renderizar lista de notas na barra lateral
function renderizarListaNotas() {
  if (!listaNotasContainer) return;

  const notas = window.notaAPI.carregarNotas();
  const termo = termoPesquisa.trim().toLowerCase();

  const notasFiltradas = notas.filter((nota) => {
    if (!termo) return true;
    const titulo = (nota.titulo || traduzirMenu('menu.untitled')).toLowerCase();
    const conteudoLimpo = (nota.conteudo || '').replace(/<[^>]*>?/gm, '').toLowerCase();
    return titulo.includes(termo) || conteudoLimpo.includes(termo);
  });

  renderizarNotasAfixadas(notasFiltradas);
  listaNotasContainer.innerHTML = '';

  if (notasFiltradas.length === 0) {
    const vazio = document.createElement('div');
    vazio.className = 'text-center py-8 px-2 text-xs text-slate-400';
    vazio.textContent = termo
      ? traduzirMenu('menu.noSearchResults')
      : traduzirMenu('menu.noNotes');
    listaNotasContainer.appendChild(vazio);
    return;
  }

  notasFiltradas.forEach((nota) => {
    const item = document.createElement('div');
    item.className =
      'group flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-100/80 hover:bg-purple-50 dark:bg-[#221d35] dark:hover:bg-[#2b2442] border border-transparent hover:border-purple-300/60 dark:hover:border-purple-400/30 cursor-pointer transition-all';

    const esquerda = document.createElement('div');
    esquerda.className = 'flex items-center gap-2 min-w-0 flex-1';

    const indicador = document.createElement('span');
    indicador.className = 'w-2.5 h-2.5 rounded-full shrink-0 border border-black/15 dark:border-white/25';

    const fundoCss = obterFundoNota(nota);
    indicador.style.background = fundoCss;
    indicador.style.backgroundSize = 'cover';
    indicador.style.backgroundPosition = 'center';

    const btnImportante = document.createElement('button');
    btnImportante.type = 'button';
    btnImportante.title = traduzirMenu(
      nota.importante ? 'menu.unpinImportant' : 'menu.pinImportant'
    );
    btnImportante.setAttribute('aria-label', btnImportante.title);
    btnImportante.setAttribute('aria-pressed', String(Boolean(nota.importante)));
    btnImportante.className = nota.importante
      ? 'nota-pin-toggle shrink-0 rounded-md bg-pink-50 p-1 text-pink-600 transition-colors hover:bg-pink-100 dark:bg-purple-900/30 dark:text-purple-300 dark:hover:bg-purple-900/50'
      : 'nota-pin-toggle shrink-0 rounded-md p-1 text-slate-400 transition-colors hover:bg-pink-50 hover:text-pink-600 dark:text-slate-400 dark:hover:bg-purple-900/40 dark:hover:text-purple-300';
    btnImportante.innerHTML = `<i class="mdi ${nota.importante ? 'mdi-pin' : 'mdi-pin-outline'} text-sm" aria-hidden="true"></i>`;
    btnImportante.addEventListener('click', (e) => {
      e.stopPropagation();
      alternarImportanciaNota(nota.id);
    });

    const tituloSpan = document.createElement('span');
    tituloSpan.className = 'text-xs font-medium truncate';
    tituloSpan.textContent = nota.titulo && nota.titulo.trim() ? nota.titulo : traduzirMenu('menu.untitled');

    esquerda.appendChild(btnImportante);
    esquerda.appendChild(indicador);
    esquerda.appendChild(tituloSpan);

    const btnApagar = document.createElement('button');
    btnApagar.type = 'button';
    btnApagar.title = traduzirMenu('menu.deleteNote');
    btnApagar.setAttribute('aria-label', btnApagar.title);
    btnApagar.className =
      'btn btn-ghost btn-xs btn-square opacity-60 group-hover:opacity-100 text-error hover:bg-error/10 rounded-lg shrink-0';
    btnApagar.innerHTML = '<i class="mdi mdi-trash-can-outline text-sm"></i>';

    btnApagar.addEventListener('click', (e) => {
      e.stopPropagation();

        const nomeNota = nota.titulo && nota.titulo.trim()
          ? nota.titulo.trim()
          : traduzirMenu('menu.deleteFallback');
      const confirmado = window.confirm(traduzirMenu('menu.deleteConfirm', { title: nomeNota }));
      if (!confirmado) return;

      const restantes = window.notaAPI.carregarNotas().filter((n) => n.id !== nota.id);
      window.notaAPI.guardarNotas(restantes);

      if (window.notaAPI && typeof window.notaAPI.fecharNotaPorId === 'function') {
        window.notaAPI.fecharNotaPorId(nota.id);
      }

      renderizarListaNotas();
    });

    item.addEventListener('click', () => {
      window.notaAPI.abrirNotaJanela(nota.id);
    });

    item.appendChild(esquerda);
    item.appendChild(btnApagar);
    listaNotasContainer.appendChild(item);
  });
}

// Criar nova nota
function criarNovaNota() {
  const nome = inputNovoNome ? inputNovoNome.value.trim() : '';
  const notas = window.notaAPI.carregarNotas();

  const novaNota = {
    id: Date.now(),
    titulo: nome || traduzirMenu('menu.newNote'),
    conteudo: '',
    desenho: '',
    afixada: false,
    importante: false,
    checklist: [],
    alarmes: []
  };

  notas.unshift(novaNota);
  window.notaAPI.guardarNotas(notas);

  if (inputNovoNome) inputNovoNome.value = '';
  renderizarListaNotas();
  window.notaAPI.abrirNotaJanela(novaNota.id);
}

if (btnCriarNota) {
  btnCriarNota.addEventListener('click', criarNovaNota);
}

if (inputNovoNome) {
  inputNovoNome.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      criarNovaNota();
    }
  });
}

if (inputProcurarNota) {
  inputProcurarNota.addEventListener('input', (e) => {
    termoPesquisa = e.target.value;
    renderizarListaNotas();
  });
}

// Atualizar lista quando a janela do menu ganha foco (ex.: após editar o título ou fundo numa nota)
window.addEventListener('focus', renderizarListaNotas);

renderizarListaNotas();
