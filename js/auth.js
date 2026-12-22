const Auth = (() => {
  const key = 'acervo_session', config = window.CONFIG;
  const read = () => {
    try { return JSON.parse(localStorage.getItem(key) || sessionStorage.getItem(key)) }
    catch { return null }
  };
  let current = null, queue = Promise.resolve();
  function lock(fn) {
    if (navigator.locks) return navigator.locks.request(key, fn);
    const task = queue.then(fn);
    queue = task.catch(() => {});
    return task;
  }
  function request(path, body, token) {
    const headers = {apikey: config.SUPABASE_KEY, 'Content-Type':'application/json'};
    if (token) headers.Authorization = 'Bearer ' + token;
    return fetch(config.SUPABASE_URL + path, {
      method: body ? 'POST':'GET', headers, cache:'no-store', body:JSON.stringify(body),
      signal: AbortSignal.timeout(15000)
    });
  }
  async function call(name, body, bearer) {
    if (!bearer) throw Error('Sessão necessária');
    const r = await request('/rest/v1/rpc/acervo_' + name, body, bearer);
    if (!r.ok) throw Error(String(r.status));
    return r.status === 204 ? null : r.json();
  }
  const rpc = async (name, body = {}) => call(name, body, await token());
  function clear() {
    current = null;
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  }
  function pack(d) {
    return {uid:d.user.id, token:d.access_token, refresh:d.refresh_token, exp:Date.now()+1000*d.expires_in};
  }
  async function validate(s, fresh = false) {
    if (!s?.token) return null;
    const original = s.token;
    const storage = fresh || localStorage.getItem(key) ? localStorage : sessionStorage;
    let user;
    if (fresh || !s.refresh || !s.exp || s.exp > Date.now()+60000) {
      user = await request('/auth/v1/user', undefined, s.token);
      if (!user.ok && ![401,403].includes(user.status)) throw Error('auth');
    }
    if (!user?.ok) {
      if (!s.refresh) { if (!fresh) clear(); return null }
      const r = await request('/auth/v1/token?grant_type=refresh_token',{refresh_token:s.refresh});
      if (!r.ok) {
        if (![400,401,403].includes(r.status)) throw Error('auth');
        if (read()?.token === original) clear();
        return null;
      }
      s = pack(await r.json());
      if (!fresh && read()?.token !== original) return null;
      storage.setItem(key,JSON.stringify(s));
      user = await request('/auth/v1/user', undefined, s.token);
      if (!user.ok) throw Error('auth');
    }
    const identity = await user.json();
    if (!await call('session',{},s.token)) {
      if (!fresh) clear();
      return null;
    }
    const admin = identity.email === config.ADMIN_EMAIL && await call('admin',{},s.token) === true;
    current = Object.freeze({...s,uid:identity.id,role:admin?'admin':'reader'});
    if (fresh) sessionStorage.removeItem(key);
    storage.setItem(key,JSON.stringify(current));
    return current;
  }
  const ready = lock(() => validate(read()));
  async function token() {
    await ready.catch(() => {});
    if (!current) return null;
    return lock(async () => {
      const s = read();
      if (s?.token === current?.token && current?.exp > Date.now()+60000) return current.token;
      const uid = current?.uid;
      const valid = await validate(s);
      if (!valid || uid !== valid.uid) { location.replace('login.html'); return null }
      return valid.token;
    });
  }
  const mail = u => u.trim().toLowerCase()+'.acervo@gmail.com';
  async function enter(email,password,data) {
    const r = await request('/auth/v1/'+(data?'signup':'token?grant_type=password'),{email,password,data});
    if (!r.ok) {
      if ([400,401,422].includes(r.status)) return false;
      throw Error('auth');
    }
    const d = await r.json();
    if (!d.access_token) return false;
    const s = await lock(() => validate(pack(d),true));
    if (email === config.ADMIN_EMAIL && s?.role !== 'admin') { clear(); return false }
    if (s) sessionStorage.setItem('acervo_manual',s.uid);
    return !!s;
  }
  async function logout() {
    await lock(async () => {
      const t = current?.token;
      sessionStorage.removeItem('acervo_manual');
      clear();
      if (t) await Promise.allSettled([
        request('/auth/v1/logout?scope=local',{},t)
      ]);
    });
    location.replace('login.html');
  }
  addEventListener('storage', e => {
    if (e.key === key && (!read() || read()?.uid !== current?.uid)) location.reload();
  });
  addEventListener('pageshow', e => { if (e.persisted) location.reload() });
  setInterval(() => { if (!document.hidden && current) token().catch(()=>{}) },45000);
  return {ready, session:()=>current, token, rpc, logout,
    loginAdmin:p=>enter(config.ADMIN_EMAIL,p),
    loginReader:async (u,p)=>await enter(mail(u),p+'#acv') || enter(mail(u),p),
    signup:(name,u,p)=>enter(mail(u),p+'#acv',{username:u.toLowerCase(),social_name:name})
  };
})();