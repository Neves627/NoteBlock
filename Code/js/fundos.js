// ============================================
// FUNDOS DA NOTA — escolher o fundo com miniaturas
// Carregar DEPOIS do nota-janela.js: usa "notaAtual" e "guardarNota".
// ============================================

// Cada fundo tem um id (guardado na nota), uma chave traduzível e o valor CSS.
// O MESMO valor serve para a nota e para a miniatura.
const FUNDOS = [
  { id: 'amarelo',    chave: 'background.yellow', css: '#fff2ba' },
  { id: 'rosa',       chave: 'background.pink', css: '#ffd6e0' },
  { id: 'azul',       chave: 'background.blue', css: '#cfe8ff' },
  { id: 'verde',      chave: 'background.green', css: '#d4f5d0' },
  { id: 'lilas',      chave: 'background.lilac', css: '#e4d9ff' },
  { id: 'pastel',     chave: 'background.pastel', css: 'linear-gradient(135deg, #ffd6e0, #cfe8ff)' },
  { id: 'por-do-sol', chave: 'background.sunset', css: 'linear-gradient(160deg, #ffe29f, #ffa99f 55%, #ff719a)' },
  { id: 'pautado',    chave: 'background.lined', css: 'repeating-linear-gradient(#fffdf2 0 23px, #cfe3f5 23px 24px)' }

  // Para usar uma imagem tua, põe o ficheiro em images/fundos/ e acrescenta:
  // { id: 'madeira', nome: 'Madeira', css: "url('images/fundos/madeira.jpg') center / cover no-repeat" }
];

function nomeFundo(fundo) {
  return fundo.chave ? window.appI18n.traduzir(fundo.chave) : fundo.nome;
}

// Fundo da nota atual (se a nota ainda não tem fundo, usa o primeiro da lista).
// O guardarNota() do nota-janela.js grava este valor em notaAtual.fundo.
let fundoAtualId = notaAtual.fundo || FUNDOS[0].id;

function aplicarFundo(id) {
  const fundo = FUNDOS.find((f) => f.id === id) || FUNDOS[0];
  fundoAtualId = fundo.id;
  document.body.style.background = fundo.css;
  document.body.style.backgroundAttachment = 'scroll';
}

// --- Painel com as miniaturas ---
const btnFundo = document.getElementById('btnFundo');
const painelFundos = document.createElement('div');
painelFundos.className = 'painel-fundos';
painelFundos.style.display = 'none';
document.body.appendChild(painelFundos);

function marcarFundoAtivo() {
  painelFundos.querySelectorAll('.fundo-miniatura').forEach((m) => {
    m.classList.toggle('ativo', m.dataset.id === fundoAtualId);
  });
}

FUNDOS.forEach((fundo) => {
  const miniatura = document.createElement('button');
  miniatura.className = 'fundo-miniatura';
  miniatura.title = nomeFundo(fundo);
  miniatura.setAttribute('aria-label', miniatura.title);
  miniatura.dataset.id = fundo.id;
  miniatura.style.background = fundo.css;

  miniatura.addEventListener('click', () => {
    aplicarFundo(fundo.id);
    marcarFundoAtivo();
    guardarNota();
  });

  painelFundos.appendChild(miniatura);
});

window.addEventListener('idioma-alterado', () => {
  painelFundos.querySelectorAll('.fundo-miniatura').forEach((miniatura) => {
    const fundo = FUNDOS.find((item) => item.id === miniatura.dataset.id);
    if (!fundo) return;
    miniatura.title = nomeFundo(fundo);
    miniatura.setAttribute('aria-label', miniatura.title);
  });
});

// Abrir / fechar o painel
btnFundo.addEventListener('click', (e) => {
  e.stopPropagation();
  painelFundos.style.display = painelFundos.style.display === 'none' ? 'grid' : 'none';
});

// Fechar ao clicar fora do painel
document.addEventListener('click', (e) => {
  if (!painelFundos.contains(e.target)) {
    painelFundos.style.display = 'none';
  }
});

// Aplicar o fundo guardado ao abrir a nota
aplicarFundo(fundoAtualId);
marcarFundoAtivo();