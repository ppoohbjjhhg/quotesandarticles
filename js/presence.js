Auth.ready.then(s => {
  if (s?.role !== 'reader') return;
  let automatic = sessionStorage.getItem('acervo_manual') !== s.uid;
  sessionStorage.removeItem('acervo_manual');
  let active = false, busy = false;
  for (const type of ['pointerdown','keydown','wheel','touchmove'])
    addEventListener(type,e => { if (e.isTrusted) active = true },{passive:true});
  async function beat() {
    if (busy || document.hidden || !navigator.onLine) return;
    busy = true;
    const interaction = active;
    active = false;
    try {
      await Auth.rpc('beat',{interaction,automatic});
      automatic = false;
    } catch { active ||= interaction }
    finally { busy = false }
  }
  document.addEventListener('visibilitychange',beat);
  setInterval(beat,30000);
  beat();
}).catch(()=>{});