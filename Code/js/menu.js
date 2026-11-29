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

// Renderizar lista de notas na barra lateral
function renderizarListaNotas() {
  if (!listaNotasContainer) return;

  const notas = window.notaAPI.carregarNotas();
  const termo = termoPesquisa.trim().toLowerCase();

  const notasFiltradas = notas.filter((nota) => {
    if (!termo) return true;
    const titulo = (nota.titulo || 'Nota sem título').toLowerCase();
    const conteudoLimpo = (nota.conteudo || '').replace(/<[^>]*>?/gm, '').toLowerCase();
    return titulo.includes(termo) || conteudoLimpo.includes(termo);
  });

  listaNotasContainer.innerHTML = '';

  if (notasFiltradas.length === 0) {
    listaNotasContainer.innerHTML = `
      <div class="text-center py-8 px-2 text-xs text-slate-400">
        ${termo ? 'Nenhuma nota encontrada.' : 'Ainda não tens notas criadas.'}
      </div>
    `;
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

    const tituloSpan = document.createElement('span');
    tituloSpan.className = 'text-xs font-medium truncate';
    tituloSpan.textContent = nota.titulo && nota.titulo.trim() ? nota.titulo : 'Nota sem título';

    esquerda.appendChild(indicador);
    esquerda.appendChild(tituloSpan);

    const btnApagar = document.createElement('button');
    btnApagar.type = 'button';
    btnApagar.title = 'Apagar nota';
    btnApagar.className =
      'btn btn-ghost btn-xs btn-square opacity-60 group-hover:opacity-100 text-error hover:bg-error/10 rounded-lg shrink-0';
    btnApagar.innerHTML = '<i class="mdi mdi-trash-can-outline text-sm"></i>';

    btnApagar.addEventListener('click', (e) => {
      e.stopPropagation();

      const nomeNota = nota.titulo && nota.titulo.trim() ? nota.titulo.trim() : 'esta nota';
      const confirmado = window.confirm(`Tens a certeza de que queres apagar "${nomeNota}"?`);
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
    titulo: nome || 'Nova Nota',
    conteudo: '',
    desenho: '',
    afixada: false,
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
