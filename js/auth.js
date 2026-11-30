/* Sessão: visitante (só leitura), leitor (usuário + senha) e administrador. Tudo autenticado no Supabase. */
const Auth = (() => {
  const KEY = 'acervo_session', C = () => window.CONFIG;
  const raw = () => localStorage.getItem(KEY) || sessionStorage.getItem(KEY);
  const session = () => { try { const s = JSON.parse(raw()); return s && s.role === 'admin' ? s : null; } catch { return null; } };
  const save = o => (sessionStorage.getItem(KEY) ? sessionStorage : localStorage).setItem(KEY, JSON.stringify(o));
  const create = o => { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); localStorage.setItem(KEY, JSON.stringify(o)); };
  const logout = () => { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); location.replace('login.html'); };
  const post = (path, body) => fetch(`${C().SUPABASE_URL}/auth/v1/${path}`, {
    method: 'POST', headers: { apikey: C().SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const keep = (role, d) => create({ role, uid: d.user.id, token: d.access_token, refresh: d.refresh_token, exp: Date.now() + d.expires_in * 1000 });

  async function signIn(role, email, pw) {
    const r = await post('token?grant_type=password', { email, password: pw });
    if (r.status === 400 || r.status === 401) return false;
    if (!r.ok) throw new Error('auth');
    keep(role, await r.json());
    return true;
  }
  const loginAdmin = pw => signIn('admin', C().ADMIN_EMAIL, pw);

  // token válido (renova sozinho quando expira)
  async function token() {
    const s = session();
    if (!s || !s.token) return null;
    if (Date.now() < s.exp - 60000) return s.token;
    const r = await post('token?grant_type=refresh_token', { refresh_token: s.refresh });
    if (!r.ok) { logout(); throw new Error('expired'); }
    const d = await r.json();
    save({ ...s, token: d.access_token, refresh: d.refresh_token, exp: Date.now() + d.expires_in * 1000 });
    return d.access_token;
  }
  return { session, loginAdmin, logout, token };
})();
