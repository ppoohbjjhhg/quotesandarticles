
// Redirecionar usuários autenticados
if (Auth.session()) {
  location.replace(`feed.html${location.search}`);
}

// Elementos da página
const $ = id => document.getElementById(id);

const form = $('adminForm');
const readerForm = $('readerForm');
const error = $('err');
const readerError = $('readerErr');
const card = $('card');
const switchLogin = $('switchLogin');

let readerMode = false;

// Exibir mensagens de erro
const showError = (msg, target = error) => {
  target.textContent = msg;

  card.classList.remove('shake');

  void card.offsetWidth;

  card.classList.add('shake');
};

// Redirecionar para o acervo
const go = () => {
  card.classList.add('leave');

  setTimeout(() => {
    location.replace(`feed.html${location.search}`);
  }, 350);
};

// Alternar entre administrador e leitor
switchLogin.addEventListener('click', () => {

  readerMode = !readerMode;

  form.hidden = readerMode;
  readerForm.hidden = !readerMode;

  error.textContent = '';
  readerError.textContent = '';

  $('pw').value = '';
  $('readerPassword').value = '';

  switchLogin.textContent = readerMode
    ? 'Entrar como administrador'
    : 'Entrar como leitor';

  if (readerMode) {
    $('readerLogin').focus();
  } else {
    $('pw').focus();
  }

});

// Login do administrador
form.addEventListener('submit', async e => {

  e.preventDefault();

  error.textContent = '';

  const button = form.querySelector('button[type="submit"]');

  button.disabled = true;
  button.textContent = 'Entrando...';

  try {

    const password = $('pw').value;

    if (await Auth.loginAdmin(password)) {
      return go();
    }

    showError('Senha incorreta.');

  } catch {

    showError(
      'Não foi possível conectar. Verifique sua internet.'
    );

  } finally {

    button.disabled = false;
    button.textContent = 'Entrar';

  }

});

// Login do leitor
readerForm.addEventListener('submit', async e => {

  e.preventDefault();

  readerError.textContent = '';

  const login = $('readerLogin').value.trim();
  const password = $('readerPassword').value;

  const button = readerForm.querySelector(
    'button[type="submit"]'
  );

  if (!login || !password) {

    return showError(
      'Preencha todos os campos.',
      readerError
    );

  }

  button.disabled = true;
  button.textContent = 'Entrando...';

  try {

    if (typeof Auth.loginReader !== 'function') {

      return showError(
        'Acesso de leitores ainda não configurado.',
        readerError
      );

    }

    if (await Auth.loginReader(login, password)) {
      return go();
    }

    showError(
      'Login ou senha incorretos.',
      readerError
    );

  } catch {

    showError(
      'Não foi possível conectar.',
      readerError
    );

  } finally {

    button.disabled = false;
    button.textContent = 'Entrar';

  }

});

// Brilho do vidro acompanha o mouse
card.addEventListener('pointermove', e => {

  const r = card.getBoundingClientRect();

  card.style.setProperty(
    '--mx',
    ((e.clientX - r.left) / r.width * 100) + '%'
  );

  card.style.setProperty(
    '--my',
    ((e.clientY - r.top) / r.height * 100) + '%'
  );

});

// Mostrar ou ocultar senhas
document.querySelectorAll('input[type=password]').forEach(inp => {

  const w = document.createElement('div');

  w.className = 'pwrap';

  inp.parentNode.insertBefore(w, inp);

  w.append(inp);

  const b = document.createElement('button');

  b.type = 'button';
  b.className = 'eye';

  b.setAttribute('aria-label', 'Mostrar senha');

  b.innerHTML = UI.icon('eye', 18);

  w.append(b);

  b.onclick = () => {

    const show = inp.type === 'password';

    inp.type = show ? 'text' : 'password';

    b.innerHTML = UI.icon(
      show ? 'eyeoff' : 'eye',
      18
    );

    b.setAttribute(
      'aria-label',
      show ? 'Ocultar senha' : 'Mostrar senha'
    );

  };

});
