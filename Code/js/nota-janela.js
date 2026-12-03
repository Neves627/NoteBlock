// ============================================
// LÓGICA DA JANELA DE NOTA INDIVIDUAL
// ============================================

const urlParams = new URLSearchParams(window.location.search);
const notaId = parseInt(urlParams.get('id'), 10);
const traduzirNota = (chave, valores) => window.appI18n.traduzir(chave, valores);

let notas = window.notaAPI.carregarNotas();
let notaAtual = notas.find(n => n.id === notaId);

if (!notaAtual) {
  alert(traduzirNota('note.notFound'));
  window.close();
}

const btnFechar = document.getElementById('btnFechar');
const btnPin = document.getElementById('btnPin');
const btnLimparDesenho = document.getElementById('btnLimparDesenho');
const tituloNotaInput = document.getElementById('tituloNotaInput');
const texto = document.getElementById('texto');
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let notaAfixada = Boolean(notaAtual.afixada);
if (!Array.isArray(notaAtual.checklist)) {
  notaAtual.checklist = [];
}

function atualizarEstadoPin() {
  if (!btnPin) return;
  btnPin.classList.toggle('ativo', notaAfixada);
  btnPin.title = traduzirNota(notaAfixada ? 'note.unpinTop' : 'note.pinTop');
  btnPin.setAttribute('aria-label', btnPin.title);
  btnPin.setAttribute('aria-pressed', String(notaAfixada));
}

if (window.notaAPI && typeof window.notaAPI.definirSempreNoTopoNota === 'function') {
  window.notaAPI.definirSempreNoTopoNota(notaId, notaAfixada);
}
atualizarEstadoPin();

if (btnPin) {
  btnPin.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    notaAfixada = !notaAfixada;
    notaAtual.afixada = notaAfixada;
    atualizarEstadoPin();

    if (window.notaAPI && typeof window.notaAPI.definirSempreNoTopoNota === 'function') {
      window.notaAPI.definirSempreNoTopoNota(notaId, notaAfixada);
    }

    guardarNota();
  });
}

// Fecho da nota
if (btnFechar) {
  btnFechar.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();

    try {
      if (typeof guardarNota === 'function') {
        guardarNota();
      }
    } catch (err) {
      console.error('Erro ao guardar nota ao fechar:', err);
    }

    if (window.notaAPI && typeof window.notaAPI.fecharJanela === 'function') {
      window.notaAPI.fecharJanela();
    } else {
      window.close();
    }
  });
}

// Carregar dados iniciais da nota
tituloNotaInput.value = notaAtual.titulo || '';
texto.innerHTML = notaAtual.conteudo || '';

// Função para guardar diretamente no electron-store
function guardarNota() {
  notaAtual.titulo = tituloNotaInput.value;
  notaAtual.conteudo = texto.innerHTML;
  notaAtual.desenho = canvas.toDataURL();
  notaAtual.afixada = notaAfixada;
  notaAtual.checklist = Array.isArray(notaAtual.checklist) ? notaAtual.checklist : [];
  if (typeof fundoAtualId !== 'undefined') {
    notaAtual.fundo = fundoAtualId;
  }

  let listaAtualizada = window.notaAPI.carregarNotas();
  const index = listaAtualizada.findIndex(n => n.id === notaId);
  if (index !== -1) {
    notaAtual.importante = listaAtualizada[index].importante;
    listaAtualizada[index] = notaAtual;
    window.notaAPI.guardarNotas(listaAtualizada);
  }
}

// Auto-guardar ao escrever
texto.addEventListener('input', () => {
  atualizarPlaceholder();
  guardarNota();
});

tituloNotaInput.addEventListener('input', () => {
  guardarNota();
});

function atualizarPlaceholder() {
  if (texto.innerHTML.trim() === '') {
    texto.classList.add('empty');
  } else {
    texto.classList.remove('empty');
  }
}
atualizarPlaceholder();

// ============================================
// DESENHO (Canvas Adaptativo)
// ============================================
function ajustarTamanhoCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight - 40;

  if (notaAtual.desenho) {
    const imgDesenho = new Image();
    imgDesenho.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(imgDesenho, 0, 0);
    };
    imgDesenho.src = notaAtual.desenho;
  }
}

ajustarTamanhoCanvas();

let aDesenhar = false;

document.getElementById('btnDesenhar').addEventListener('click', () => {
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2;
  document.body.classList.toggle('desenhando');
});

document.getElementById('btnBorracha').addEventListener('click', () => {
  document.body.classList.add('desenhando');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.lineWidth = 12;
});

if (btnLimparDesenho) {
  btnLimparDesenho.addEventListener('click', () => {
    if (!window.confirm(traduzirNota('note.clearDrawingConfirm'))) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    guardarNota();
  });
}

canvas.addEventListener('mousedown', (e) => {
  aDesenhar = true;
  ctx.beginPath();
  ctx.moveTo(e.offsetX, e.offsetY);
});

canvas.addEventListener('mousemove', (e) => {
  if (!aDesenhar) return;
  ctx.lineTo(e.offsetX, e.offsetY);
  ctx.stroke();
});

canvas.addEventListener('mouseup', () => {
  if (aDesenhar) {
    aDesenhar = false;
    guardarNota();
  }
});

canvas.addEventListener('mouseleave', () => {
  if (aDesenhar) {
    aDesenhar = false;
    guardarNota();
  }
});

window.addEventListener('resize', () => {
  ajustarTamanhoCanvas();
});

// ============================================
// IMAGENS (Colar, Arrastar, Redimensionar, Apagar)
// ============================================
function inserirImagemRedimensionavel(src, styleProps = {}) {
  const wrapper = document.createElement('span');
  wrapper.className = 'imagem-wrapper';
  wrapper.contentEditable = false;
  wrapper.style.width = styleProps.width || '150px';
  wrapper.style.height = styleProps.height || '150px';
  wrapper.style.left = styleProps.left || '10px';
  wrapper.style.top = styleProps.top || '50px';

  const img = document.createElement('img');
  img.src = src;

  const btnApagar = document.createElement('button');
  btnApagar.className = 'btn-apagar-imagem';
  btnApagar.textContent = '✕';
  btnApagar.title = traduzirNota('note.removeImage');
  btnApagar.setAttribute('aria-label', btnApagar.title);

  wrapper.appendChild(img);
  wrapper.appendChild(btnApagar);
  texto.appendChild(wrapper);

  guardarNota();
}

texto.addEventListener('paste', (e) => {
  const items = e.clipboardData.items;
  for (const item of items) {
    if (item.type.indexOf('image') === 0) {
      e.preventDefault();
      const file = item.getAsFile();
      const reader = new FileReader();
      reader.onload = (evento) => {
        inserirImagemRedimensionavel(evento.target.result);
      };
      reader.readAsDataURL(file);
      return;
    }
  }
});

texto.addEventListener('click', (e) => {
  if (e.target.classList.contains('btn-apagar-imagem')) {
    e.target.closest('.imagem-wrapper').remove();
    guardarNota();
  }
});

interact('.imagem-wrapper')
  .draggable({
    ignoreFrom: '.btn-apagar-imagem',
    listeners: {
      move(event) {
        const target = event.target;
        const left = (parseFloat(target.style.left) || 0) + event.dx;
        const top = (parseFloat(target.style.top) || 0) + event.dy;
        target.style.left = left + 'px';
        target.style.top = top + 'px';
      },
      end() {
        guardarNota();
      }
    }
  })
  .resizable({
    edges: { left: false, top: false, right: true, bottom: true },
    margin: 8,
    listeners: {
      move(event) {
        Object.assign(event.target.style, {
          width: `${event.rect.width}px`,
          height: `${event.rect.height}px`
        });
      },
      end() {
        guardarNota();
      }
    }
  });

// ============================================
// GESTÃO DE ALARMES DA NOTA
// ============================================
const btnAlarme = document.getElementById('btnAlarme');
const painelAlarme = document.getElementById('painelAlarme');
const btnFecharPainel = document.getElementById('btnFecharPainel');
const listaAlarmes = document.getElementById('listaAlarmes');
const vistaListaAlarmes = document.getElementById('vistaListaAlarmes');
const vistaCriacaoAlarme = document.getElementById('vistaCriacaoAlarme');
const btnVistaListaAlarmes = document.getElementById('btnVistaListaAlarmes');
const btnVistaCriacaoAlarme = document.getElementById('btnVistaCriacaoAlarme');
const btnAdicionarAlarme = document.getElementById('btnAdicionarAlarme');
const contadorAlarmes = document.getElementById('contadorAlarmes');
const alarmeTitulo = document.getElementById('alarmeTitulo');
const alarmeData = document.getElementById('alarmeData');
const alarmeHora = document.getElementById('alarmeHora');
const alarmeSom = document.getElementById('alarmeSom');
const btnPrevisualizarSom = document.getElementById('btnPrevisualizarSom');
const audioPrevisualizacao = new Audio();
let pedidoPrevisualizacao = 0;
const alarmeVolume = document.getElementById('alarmeVolume');
const alarmeVolumeValor = document.getElementById('alarmeVolumeValor');
let volumeAlarmeGlobal = 1;
let volumeAlarmePersistido = 1;
const diasSemana = document.getElementById('diasSemana');
const btnDiasUteis = document.getElementById('btnDiasUteis');
const btnGuardarAlarme = document.getElementById('btnGuardarAlarme');
const erroAlarme = document.getElementById('erroAlarme');

const CHAVES_DIAS_CURTOS = [
  'days.sun',
  'days.mon',
  'days.tue',
  'days.wed',
  'days.thu',
  'days.fri',
  'days.sat'
];
let diasSelecionados = [];
let seletorHora;

const seletorData = flatpickr('#alarmeData', {
  dateFormat: 'Y-m-d',
  onChange: () => {
    if (alarmeData.value) {
      diasSelecionados = [];
      diasSemana.querySelectorAll('button').forEach(b => b.classList.remove('ativo'));
    }
  }
});

seletorHora = flatpickr('#alarmeHora', {
  enableTime: true,
  noCalendar: true,
  dateFormat: 'H:i',
  time_24hr: true
});

function atualizarIdiomaCalendario() {
  const nomesLocale = {
    'pt-PT': 'pt',
    'en-GB': 'default',
    'es-ES': 'es',
    'fr-FR': 'fr',
    'de-DE': 'de'
  };
  const locale =
    flatpickr.l10ns[nomesLocale[window.appI18n.idiomaAtual]] || flatpickr.l10ns.default;
  seletorData.set('locale', locale);
  seletorHora.set('locale', locale);
}
atualizarIdiomaCalendario();

btnAlarme.addEventListener('click', async () => {
  selecionarVistaAlarme(notaAtual.alarmes.length ? 'lista' : 'criacao');
  try {
    await window.notaAPI.ajustarJanelaAlarme(true);
    painelAlarme.style.display = 'flex';
  } catch (erro) {
    console.error('Não foi possível ampliar a janela para criar um alarme:', erro);
    painelAlarme.style.display = 'flex';
    mostrarErroAlarme(traduzirNota('alarms.windowResizeError'));
  }
});

async function fecharPainelAlarme() {
  pararPrevisualizacaoSom();
  painelAlarme.style.display = 'none';
  try {
    await window.notaAPI.ajustarJanelaAlarme(false);
  } catch (erro) {
    console.error('Não foi possível restaurar o tamanho da janela:', erro);
    painelAlarme.style.display = 'flex';
    mostrarErroAlarme(traduzirNota('alarms.windowResizeError'));
    return;
  }
}

btnFecharPainel.addEventListener('click', fecharPainelAlarme);

painelAlarme.addEventListener('click', (e) => {
  if (e.target === painelAlarme) {
    fecharPainelAlarme();
  }
});

btnVistaListaAlarmes.addEventListener('click', () => selecionarVistaAlarme('lista'));
btnVistaCriacaoAlarme.addEventListener('click', () => selecionarVistaAlarme('criacao'));
btnAdicionarAlarme.addEventListener('click', () => selecionarVistaAlarme('criacao'));

function selecionarVistaAlarme(vista) {
  const mostrarLista = vista === 'lista';
  vistaListaAlarmes.hidden = !mostrarLista;
  vistaCriacaoAlarme.hidden = mostrarLista;
  btnVistaListaAlarmes.classList.toggle('ativo', mostrarLista);
  btnVistaListaAlarmes.setAttribute('aria-pressed', String(mostrarLista));
  btnVistaCriacaoAlarme.classList.toggle('ativo', !mostrarLista);
  btnVistaCriacaoAlarme.setAttribute('aria-pressed', String(!mostrarLista));
}

if (btnDiasUteis) {
  btnDiasUteis.addEventListener('click', () => {
    const diasUteis = [1, 2, 3, 4, 5];
    const jaEstaoTodos =
      diasUteis.every((d) => diasSelecionados.includes(d)) &&
      diasSelecionados.length === 5;

    diasSelecionados = jaEstaoTodos ? [] : diasUteis;

    diasSemana.querySelectorAll('button').forEach((btn) => {
      const dia = parseInt(btn.dataset.dia, 10);
      btn.classList.toggle('ativo', diasSelecionados.includes(dia));
    });

    if (diasSelecionados.length > 0) {
      seletorData.clear();
    }
  });
}

diasSemana.querySelectorAll('button').forEach((btn) => {
  btn.addEventListener('click', () => {
    const dia = parseInt(btn.dataset.dia, 10);
    if (diasSelecionados.includes(dia)) {
      diasSelecionados = diasSelecionados.filter(d => d !== dia);
      btn.classList.remove('ativo');
    } else {
      diasSelecionados.push(dia);
      btn.classList.add('ativo');
      seletorData.clear();
    }
  });
});

function descreverRepeticaoAlarme(alarme) {
  const nomesDiasCurtos = CHAVES_DIAS_CURTOS.map((chave) => traduzirNota(chave));
  if (alarme.dias && alarme.dias.length) {
    const ordenados = [...alarme.dias].sort((a, b) => a - b);
    if (ordenados.length === 7) return traduzirNota('alarms.everyDay');
    if (
      ordenados.length === 5 &&
      [1, 2, 3, 4, 5].every((d) => ordenados.includes(d))
    ) {
      return traduzirNota('alarms.weekdaysRepeat');
    }
    return ordenados.map((d) => nomesDiasCurtos[d]).join(', ');
  }
  if (alarme.data) {
    const [ano, mes, dia] = alarme.data.split('-');
    return `${dia}/${mes}/${ano}`;
  }
  return traduzirNota('alarms.everyDay');
}

function renderizarListaAlarmes() {
  if (!notaAtual.alarmes) notaAtual.alarmes = [];
  listaAlarmes.innerHTML = '';
  contadorAlarmes.textContent = String(notaAtual.alarmes.length);

  if (notaAtual.alarmes.length === 0) {
    const vazio = document.createElement('div');
    vazio.className = 'alarme-vazio';
    const icone = document.createElement('span');
    icone.className = 'alarme-vazio-icone';
    icone.textContent = '⏰';
    const tituloVazio = document.createElement('strong');
    tituloVazio.textContent = traduzirNota('alarms.emptyListTitle');
    const descricaoVazia = document.createElement('small');
    descricaoVazia.textContent = traduzirNota('alarms.emptyListHint');
    vazio.appendChild(icone);
    vazio.appendChild(tituloVazio);
    vazio.appendChild(descricaoVazia);
    listaAlarmes.appendChild(vazio);
    return;
  }

  notaAtual.alarmes.forEach((alarme) => {
    const item = document.createElement('div');
    item.className = 'alarme-cartao';

    const repeticao = descreverRepeticaoAlarme(alarme);
    const titulo = alarme.titulo && alarme.titulo.trim()
      ? alarme.titulo.trim()
      : traduzirNota('alarms.reminderTitle');

    const hora = document.createElement('div');
    hora.className = 'alarme-cartao-hora';
    hora.textContent = alarme.hora;

    const info = document.createElement('div');
    info.className = 'alarme-cartao-info';

    const tituloElemento = document.createElement('div');
    tituloElemento.className = 'alarme-cartao-titulo';
    tituloElemento.textContent = titulo;

    const repeticaoElemento = document.createElement('div');
    repeticaoElemento.className = 'alarme-cartao-meta';
    repeticaoElemento.textContent = repeticao;

    const btnRemover = document.createElement('button');
    btnRemover.type = 'button';
    btnRemover.className = 'alarme-btn-remover';
    btnRemover.dataset.id = alarme.id;
    btnRemover.title = traduzirNota('alarms.remove');
    btnRemover.setAttribute('aria-label', btnRemover.title);
    btnRemover.textContent = '🗑';

    info.appendChild(tituloElemento);
    info.appendChild(repeticaoElemento);
    item.appendChild(hora);
    item.appendChild(info);
    item.appendChild(btnRemover);
    listaAlarmes.appendChild(item);
  });
}
renderizarListaAlarmes();
selecionarVistaAlarme(notaAtual.alarmes.length ? 'lista' : 'criacao');

function mostrarErroAlarme(mensagem) {
  erroAlarme.textContent = mensagem;
  erroAlarme.style.display = 'block';
  setTimeout(() => {
    erroAlarme.style.display = 'none';
  }, 3000);
}

function definirVolumeAlarme(volume) {
  volumeAlarmeGlobal = volume;
  const percentagem = Math.round(volume * 100);
  alarmeVolume.value = percentagem;
  alarmeVolumeValor.textContent = `${percentagem}%`;
  audioPrevisualizacao.volume = volume;

  const audioAlarme = document.getElementById('somAlarme');
  if (audioAlarme) audioAlarme.volume = volume;
}

alarmeVolume.addEventListener('input', () => {
  definirVolumeAlarme(Number(alarmeVolume.value) / 100);
});

alarmeVolume.addEventListener('change', async () => {
  try {
    volumeAlarmePersistido = await window.notaAPI.guardarVolumeAlarme(volumeAlarmeGlobal);
    definirVolumeAlarme(volumeAlarmePersistido);
  } catch (erro) {
    console.error('Não foi possível guardar o volume do alarme:', erro);
    definirVolumeAlarme(volumeAlarmePersistido);
    mostrarErroAlarme(traduzirNota('alarms.volumeSaveError'));
  }
});

window.notaAPI.aoAlterarVolumeAlarme((volume) => {
  volumeAlarmePersistido = volume;
  definirVolumeAlarme(volume);
});

window.notaAPI.carregarVolumeAlarme()
  .then((volume) => {
    volumeAlarmePersistido = volume;
    definirVolumeAlarme(volume);
  })
  .catch((erro) => {
    console.error('Não foi possível carregar o volume do alarme:', erro);
  });

function pararPrevisualizacaoSom() {
  pedidoPrevisualizacao += 1;
  audioPrevisualizacao.pause();
  audioPrevisualizacao.currentTime = 0;
  btnPrevisualizarSom.textContent = traduzirNota('alarms.previewSound');
}

btnPrevisualizarSom.addEventListener('click', () => {
  if (!audioPrevisualizacao.paused) {
    pararPrevisualizacaoSom();
    return;
  }

  audioPrevisualizacao.src = alarmeSom.value;
  audioPrevisualizacao.volume = volumeAlarmeGlobal;
  audioPrevisualizacao.currentTime = 0;
  const pedidoAtual = ++pedidoPrevisualizacao;
  audioPrevisualizacao.play()
    .then(() => {
      if (pedidoAtual === pedidoPrevisualizacao && !audioPrevisualizacao.paused) {
        btnPrevisualizarSom.textContent = traduzirNota('alarms.stopPreview');
      }
    }).catch((erro) => {
      if (pedidoAtual !== pedidoPrevisualizacao) return;
      pararPrevisualizacaoSom();
      if (erro.name !== 'AbortError') {
        mostrarErroAlarme(traduzirNota('alarms.previewError'));
      }
    });
});

audioPrevisualizacao.addEventListener('ended', pararPrevisualizacaoSom);
alarmeSom.addEventListener('change', pararPrevisualizacaoSom);

btnGuardarAlarme.addEventListener('click', () => {
  if (!alarmeHora.value) {
    mostrarErroAlarme(traduzirNota('alarms.chooseTime'));
    return;
  }

  if (diasSelecionados.length === 0 && !alarmeData.value) {
    mostrarErroAlarme(traduzirNota('alarms.chooseDateOrDay'));
    return;
  }

  if (!notaAtual.alarmes) notaAtual.alarmes = [];

  notaAtual.alarmes.push({
    id: Date.now(),
    titulo: alarmeTitulo.value.trim(),
    hora: alarmeHora.value,
    dias: diasSelecionados.length ? [...diasSelecionados].sort((a, b) => a - b) : null,
    data: diasSelecionados.length ? null : alarmeData.value,
    som: alarmeSom.value
  });

  guardarNota();
  renderizarListaAlarmes();

  pararPrevisualizacaoSom();
  alarmeTitulo.value = '';
  diasSelecionados = [];
  diasSemana.querySelectorAll('button').forEach(b => b.classList.remove('ativo'));
  seletorData.clear();
  erroAlarme.style.display = 'none';
  selecionarVistaAlarme('lista');
});

listaAlarmes.addEventListener('click', (e) => {
  const btnRemover = e.target.closest('.alarme-btn-remover');
  if (btnRemover) {
    const id = parseInt(btnRemover.dataset.id, 10);
    notaAtual.alarmes = notaAtual.alarmes.filter(a => a.id !== id);
    guardarNota();
    renderizarListaAlarmes();
  }
});

// ============================================
// DISPARAR ALARME NA JANELA
// ============================================
const painelTocar = document.getElementById('painelTocar');
const btnPararAlarme = document.getElementById('btnPararAlarme');
const tituloAlarmeAtivo = document.getElementById('tituloAlarmeAtivo');
const textoAlarmeAtivo = document.getElementById('textoAlarmeAtivo');
let alarmeAtivo = null;

function atualizarTextoAlarmeAtivo() {
  if (!alarmeAtivo) return;
  tituloAlarmeAtivo.textContent = alarmeAtivo.titulo
    ? alarmeAtivo.titulo
    : (notaAtual.titulo || traduzirNota('alarms.defaultTitle'));
  textoAlarmeAtivo.textContent =
    notaAtual.conteudo.replace(/<[^>]*>?/gm, '').trim() || traduzirNota('alarms.reminderBody');
}

function tocarAlarme(alarme) {
  pararPrevisualizacaoSom();
  alarmeAtivo = alarme;
  document.body.classList.add('a-tocar');
  atualizarTextoAlarmeAtivo();
  painelTocar.style.display = 'flex';

  try {
    const audioAlarme = document.getElementById('somAlarme');
    if (audioAlarme) {
      audioAlarme.src = alarme.som || 'sons/alarme1.mp3';
      audioAlarme.volume = volumeAlarmeGlobal;
      audioAlarme.currentTime = 0;
      audioAlarme.loop = true;
      audioAlarme.play().catch(e => {});
    }
  } catch (e) {}
}

btnPararAlarme.addEventListener('click', () => {
  document.body.classList.remove('a-tocar');
  painelTocar.style.display = 'none';
  alarmeAtivo = null;
  try {
    const audioAlarme = document.getElementById('somAlarme');
    if (audioAlarme) { audioAlarme.pause(); audioAlarme.currentTime = 0; }
  } catch (e) {}
});

const jaTocaramHoje = new Set();
function verificarAlarmesNota() {
  if (notaAtual.oculta || !notaAtual.alarmes) return;

  const agora = new Date();
  const horaAtual = agora.toTimeString().slice(0, 5);
  const diaSemanaAtual = agora.getDay();
  const dataAtual = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;

  notaAtual.alarmes.forEach((alarme) => {
    if (alarme.hora !== horaAtual) return;
    let aplicaHoje = false;
    if (alarme.dias && alarme.dias.length) aplicaHoje = alarme.dias.includes(diaSemanaAtual);
    else if (alarme.data) aplicaHoje = (alarme.data === dataAtual);
    else aplicaHoje = true;

    if (!aplicaHoje) return;

    const chave = alarme.id + '_' + dataAtual + '_' + horaAtual;
    if (jaTocaramHoje.has(chave)) return;

    jaTocaramHoje.add(chave);
    tocarAlarme(alarme);
  });
}
setInterval(verificarAlarmesNota, 15000);

// ============================================
// PAINEL LATERAL DE CHECKLIST
// ============================================
const btnGavetaChecklist = document.getElementById('btnGavetaChecklist');
const painelChecklist = document.getElementById('painelChecklist');
const btnFecharChecklist = document.getElementById('btnFecharChecklist');
const inputNovaTarefa = document.getElementById('inputNovaTarefa');
const btnAdicionarTarefa = document.getElementById('btnAdicionarTarefa');
const listaChecklist = document.getElementById('listaChecklist');
const resumoChecklist = document.getElementById('resumoChecklist');
const contadorChecklist = document.getElementById('contadorChecklist');

function atualizarResumoChecklist() {
  const total = notaAtual.checklist.length;
  const concluidas = notaAtual.checklist.filter((item) => item.feita).length;
  if (resumoChecklist) {
    resumoChecklist.textContent = traduzirNota('checklist.summary', { done: concluidas, total });
  }
  if (contadorChecklist) contadorChecklist.textContent = String(total - concluidas);
}

function renderizarChecklist() {
  if (!listaChecklist) return;
  listaChecklist.innerHTML = '';

  if (notaAtual.checklist.length === 0) {
    const vazio = document.createElement('small');
    vazio.style.cssText = 'text-align:center;opacity:0.7;padding:12px 0;';
    vazio.textContent = traduzirNota('checklist.noTasks');
    listaChecklist.appendChild(vazio);
    atualizarResumoChecklist();
    return;
  }

  notaAtual.checklist.forEach((item) => {
    const linha = document.createElement('div');
    linha.className = `item-checklist${item.feita ? ' concluida' : ''}`;

    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = Boolean(item.feita);
    checkbox.addEventListener('change', () => {
      item.feita = checkbox.checked;
      linha.classList.toggle('concluida', item.feita);
      atualizarResumoChecklist();
      guardarNota();
    });

    const span = document.createElement('span');
    span.textContent = item.texto;

    label.appendChild(checkbox);
    label.appendChild(span);

    const btnRemover = document.createElement('button');
    btnRemover.type = 'button';
    btnRemover.className = 'outline secondary';
    btnRemover.style.cssText = 'padding:0.1rem 0.35rem;margin:0;width:auto;font-size:0.7rem;border:none;';
    btnRemover.textContent = '✕';
    btnRemover.title = traduzirNota('checklist.removeTask');
    btnRemover.setAttribute('aria-label', btnRemover.title);
    btnRemover.addEventListener('click', () => {
      notaAtual.checklist = notaAtual.checklist.filter((t) => t.id !== item.id);
      renderizarChecklist();
      guardarNota();
    });

    linha.appendChild(label);
    linha.appendChild(btnRemover);
    listaChecklist.appendChild(linha);
  });

  atualizarResumoChecklist();
}

function adicionarTarefaChecklist() {
  if (!inputNovaTarefa) return;
  const textoTarefa = inputNovaTarefa.value.trim();
  if (!textoTarefa) return;

  notaAtual.checklist.push({ id: Date.now(), texto: textoTarefa, feita: false });
  inputNovaTarefa.value = '';
  renderizarChecklist();
  guardarNota();
  inputNovaTarefa.focus();
}

if (btnGavetaChecklist && painelChecklist) {
  btnGavetaChecklist.addEventListener('click', (e) => {
    e.stopPropagation();
    const vaiAbrir = !painelChecklist.classList.contains('aberta');
    painelChecklist.classList.toggle('aberta', vaiAbrir);
    painelChecklist.setAttribute('aria-hidden', String(!vaiAbrir));
    if (vaiAbrir && inputNovaTarefa) setTimeout(() => inputNovaTarefa.focus(), 50);
  });
}

if (btnFecharChecklist && painelChecklist) {
  btnFecharChecklist.addEventListener('click', () => {
    painelChecklist.classList.remove('aberta');
    painelChecklist.setAttribute('aria-hidden', 'true');
  });
}

window.addEventListener('idioma-alterado', () => {
  atualizarEstadoPin();
  atualizarIdiomaCalendario();
  document.querySelectorAll('.btn-apagar-imagem').forEach((botao) => {
    botao.title = traduzirNota('note.removeImage');
    botao.setAttribute('aria-label', botao.title);
  });
  renderizarListaAlarmes();
  renderizarChecklist();
  atualizarTextoAlarmeAtivo();
});

if (btnAdicionarTarefa) btnAdicionarTarefa.addEventListener('click', adicionarTarefaChecklist);
if (inputNovaTarefa) {
  inputNovaTarefa.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      adicionarTarefaChecklist();
    }
  });
}

renderizarChecklist();
