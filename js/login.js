if (Auth.session()) location.replace(`feed.html${location.search}`);

const $ = id => document.getElementById(id);
const form = $('adminForm'), error = $('err'), card = $('card');
const showError = msg => {
  error.textContent = msg;
  card.classList.remove('shake');
  void card.offsetWidth;
  card.classList.add('shake');
};
const go = () => { card.classList.add('leave'); setTimeout(() => location.replace(`feed.html${location.search}`), 350); };

form.addEventListener('submit', async e => {
  e.preventDefault(); error.textContent = '';
  try {
    if (await Auth.loginAdmin($('pw').value)) return go();
    showError('Senha incorreta.');
  } catch { error.textContent = 'Não foi possível conectar. Confira o js/config.js e a internet.'; }
});

// brilho do vidro que acompanha o mouse
card.addEventListener('pointermove', e => {
  const r = card.getBoundingClientRect();
  card.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%');
  card.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%');
});

// mostrar/ocultar senha
document.querySelectorAll('input[type=password]').forEach(inp => {
  const w = document.createElement('div'); w.className = 'pwrap'; inp.parentNode.insertBefore(w, inp); w.append(inp);
  const b = document.createElement('button'); b.type = 'button'; b.className = 'eye'; b.setAttribute('aria-label', 'Mostrar senha'); b.innerHTML = UI.icon('eye', 18); w.append(b);
  b.onclick = () => { const show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; b.innerHTML = UI.icon(show ? 'eyeoff' : 'eye', 18); };
});
