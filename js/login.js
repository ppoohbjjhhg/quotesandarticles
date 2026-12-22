
// Redirecionar usuários autenticados
Auth.ready.then(s => { if (s) {
  location.replace(`feed.html${location.search}`);
}

}).catch(() => showError("Não foi possível validar a sessão. Tente novamente."));
// Elementos da página
const $ = id => document.getElementById(id);

const form = $('adminForm');
const readerForm = $('readerForm');
const error = $('err');
const readerError = $('readerErr');
const card = $('card');
const switchLogin = $('switchLogin');

let readerMode = false, creating = false;
function mode(value) {
  creating = value;
  $('register').hidden = !readerMode;
  $('register').textContent = creating ? 'Já tenho conta' : 'Criar conta';
  $('socialName').hidden = !creating;
  $('socialName').required = creating;
  $('readerPassword').autocomplete = creating ? 'new-password' : 'current-password';
  readerForm.querySelector('h1').textContent = creating ? 'Criar conta' : 'Leitor';
  readerForm.querySelector('.lg-sub').textContent = creating ? 'Login de 3 a 20 letras e senha de pelo menos 8 caracteres.' : 'Entre para acessar seu acervo.';
  readerForm.querySelector('[type=submit]').textContent = creating ? 'Cadastrar' : 'Entrar';
  readerError.textContent = '';
}
$('register').onclick = () => mode(!creating);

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

  readerMode = !readerMode; mode(false);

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

  switchLogin.disabled = $('register').disabled = button.disabled = true;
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

    switchLogin.disabled = $('register').disabled = button.disabled = false;
    button.textContent = creating ? 'Cadastrar' : 'Entrar';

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

  switchLogin.disabled = $('register').disabled = button.disabled = true;
  button.textContent = 'Entrando...';

  try {

    const name = $('socialName').value.trim();
    if (creating && (!name || !/^[a-z]{3,20}$/i.test(login) || password.length < 8))
      return showError('Confira o nome, o login e o tamanho da senha.',readerError);
    if (creating ? await Auth.signup(name,login,password) : await Auth.loginReader(login,password)) return go();
    showError(creating ? 'Cadastro indisponível. Confira o login e a senha ou tente entrar.' : 'Login ou senha incorretos.',readerError);  } catch {

    showError(
      'Não foi possível conectar.',
      readerError
    );

  } finally {

    switchLogin.disabled = $('register').disabled = button.disabled = false;
    button.textContent = creating ? 'Cadastrar' : 'Entrar';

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
