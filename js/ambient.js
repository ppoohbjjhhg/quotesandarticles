(() => {
  const key = 'acervo_fundo_v1';
  const dialog = document.getElementById('ambient');
  const a = document.getElementById('ambientA');
  const b = document.getElementById('ambientB');
  const loop = document.getElementById('ambientLoop');
  const original = {a:a.value, b:b.value, loop:false};
  let saved = null, draft = null;
  function read() {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      if (value && [value.a,value.b].every(x=>/^#[a-f0-9]{6}$/i.test(x)) &&
          typeof value.loop === 'boolean') return value;
    } catch {}
    return null;
  }
  function paint(value) {
    const colors = value || original;
    const body = document.body;
    body.style.setProperty('--light-a',colors.a);
    body.style.setProperty('--light-b',colors.b);
    body.classList.toggle('ambient-custom',!!value);
    body.classList.toggle('ambient-looping',colors.loop);
  }
  function edit(value) {
    draft = value;
    a.value = (value || original).a;
    b.value = (value || original).b;
    loop.checked = (value || original).loop;
    paint(value);
  }
  saved = read();
  paint(saved);
  document.getElementById('ambientOpen').onclick = () => {
    edit(saved || {...original,loop:true});
    dialog.showModal();
  };
  dialog.oninput = () => {
    draft = {a:a.value,b:b.value,loop:loop.checked};
    paint(draft);
  };
  dialog.querySelector('.ambient-reset').onclick = () => edit(null);
  dialog.querySelector('.btn-ghost').onclick = () => dialog.close();
  dialog.querySelector('form').onsubmit = () => {
    saved = draft;
    try {
      if (saved) localStorage.setItem(key,JSON.stringify(saved));
      else localStorage.removeItem(key);
    } catch { UI.toast('Fundo aplicado apenas nesta página.'); }
  };
  dialog.onclose = () => paint(saved);
  window.addEventListener('storage',event=>{
    if (event.key!==key) return;
    saved = read();
    if (!dialog.open) paint(saved);
  });
})();
