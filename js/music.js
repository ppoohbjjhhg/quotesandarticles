const Music = (() => {
  const marker = '\n\n[acervo:music:1]';
  const idPattern = /^[\w-]{11}$/;
  const spotifyID = /^[a-zA-Z0-9]{22}$/;
  function spotify(value) {
    try {
      const u=new URL(value);
      if(u.origin==='https://open.spotify.com')
        return u.pathname.match(/^\/(?:intl-[a-z-]+\/)?(?:embed\/)?track\/([a-zA-Z0-9]{22})\/?$/)?.[1];
    } catch {}
  }
  const spotifyLink=id=>'https://open.spotify.com/track/'+id;
  const field = id => document.getElementById(id);
  function seconds(value) {
    const t = value.trim() || '0';
    if (/^\d{1,6}$/.test(t)) return Number(t);
    if (/^\d{1,4}:[0-5]\d(:[0-5]\d)?$/.test(t))
      return t.split(':').reduce((n,s)=>n*60+Number(s),0);
    return NaN;
  }
  function youtube(value) {
    try {
      const url = new URL(value);
      if (!['https:','http:'].includes(url.protocol)) return;
      const host = url.hostname.replace(/^(www|m|music)\./,'');
      const [,route,id] = url.pathname.split('/');
      const code = host==='youtu.be' ? route : host==='youtube.com'
        ? route==='watch' ? url.searchParams.get('v') : ['shorts','embed','live'].includes(route) ? id : '' : '';
      if (code && idPattern.test(code)) return code;
    } catch {}
  }
  function validAudio(url) {
    if (url==='') return true;
    try {
      const u = new URL(url);
      return u.protocol==='https:' && !u.username && !u.password && u.hostname &&
        !/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com|spotify\.com|spotify\.link)$/i.test(u.hostname);
    } catch { return false }
  }
  const clock = n => Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
  const cover = id => 'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg';
  let existing, previewURL, revision=0;
  function resetPreview() {
    revision++;
    const el=field('musicListen');
    el.pause();
    el.ontimeupdate=el.onloadedmetadata=el.onerror=null;
    el.hidden=true;
    el.removeAttribute('src');
    if (previewURL) URL.revokeObjectURL(previewURL);
    previewURL=null;
  }
  // PCM mono, 32 kHz. Never upload the source file.
  function wav(samples) {
    const buffer=new ArrayBuffer(44+samples.length*2), view=new DataView(buffer);
    const str=(p,s)=>[...s].forEach((c,i)=>view.setUint8(p+i,c.charCodeAt(0)));
    const u32=(p,n)=>view.setUint32(p,n,true);
    const u16=(p,n)=>view.setUint16(p,n,true);
    str(0,'RIFF'); u32(4,buffer.byteLength-8); str(8,'WAVEfmt ');
    u32(16,16); u16(20,1); u16(22,1); u32(24,32000); u32(28,64000);
    u16(32,2); u16(34,16); str(36,'data'); u32(40,buffer.byteLength-44);
    for(let i=0;i<samples.length;i++)
      view.setInt16(44+2*i,Math.max(-1,Math.min(1,samples[i]))*32767,true);
    return new Blob([buffer],{type:'audio/wav'});
  }
  async function clip(file,start) {
    let decoded;
    try {
      decoded=await new OfflineAudioContext(1,1,32000).decodeAudioData(await file.arrayBuffer());
    } catch { throw Error('Não consegui ler o áudio. Tente um arquivo MP3 ou WAV.') }
    const offset=start*32000;
    if(offset>=decoded.length) throw Error('O início escolhido ultrapassa a duração do arquivo.');
    const mono=new Float32Array(Math.min(960000,decoded.length-offset));
    for(let c=0;c<decoded.numberOfChannels;c++){
      const channel=decoded.getChannelData(c);
      for(let i=0;i<mono.length;i++) mono[i]+=channel[offset+i]/decoded.numberOfChannels;
    }
    return wav(mono);
  }
  async function prepare(track) {
    const {file,...result}=track;
    if (!file) return result;
    const blob=await clip(file,track.start);
    try { result.audio=await DB.uploadClip(blob) }
    catch { throw Error('Falha no envio. Verifique se o bucket images aceita audio/wav e arquivos de 2 MB.') }
    result.clip=true;
    return result;
  }
  function read() {
    const source=field('musicLink').value.trim();
    const song=spotify(source);
    const id = song || youtube(source);
    field('spotifyModeLabel').hidden=!song;
    const native=Boolean(song && field('spotifyMode').value==='native');
    const file=native?null:field('musicFile').files[0];
    const audio = file || native ? '' : field('musicAudio').value.trim();
    field('musicStart').placeholder=native?'Automático · digite 1:25 para personalizar':'1:25';
    const start=native?0:seconds(field('musicStart').value);
    const saved=Boolean(existing?.clip && existing.audio===audio && audio);
    const error = !id ? 'Cole o vídeo do YouTube ou a faixa open.spotify.com/track/…' :
      file?.size>50*1024*1024 ? 'Escolha um arquivo de até 50 MB.' :
      saved && start!==existing.start ? 'Selecione o arquivo original para mudar o início.' :
      !Number.isSafeInteger(start) ? 'Use minutos e segundos, como 1:25.' :
      song && !native && !file && !audio ? 'Para tocar a partir de '+clock(start)+', selecione um arquivo autorizado ou cole um link direto de áudio.' :
      !validAudio(audio) ? 'Use um endereço HTTPS direto para o áudio.' : '';
    field('musicTest').hidden=!file && !audio;
    field('musicTest').disabled=Boolean(error);
    field('musicHint').textContent = error || (file || audio ? 'Áudio direto' : 'YouTube · pode conter anúncios')+' · '+clock(start)+' – '+clock(start+30);
    const img = field('musicPreview');
    if(native)field('musicHint').textContent='O Spotify escolhe a prévia. Digite o início para personalizar o trecho.';
    img.hidden = !id || Boolean(song);
    if (id && !song && img.src!==cover(id)) img.src = cover(id);
    return error ? null : {id,start,audio,file,clip:saved,provider:song?'spotify':'youtube'};
  }
  if(field('musicTest')){
    field('musicFields').addEventListener('input',e=>{
      resetPreview();
      if(e.target.id==='musicStart')field('spotifyMode').value='custom';
      if(e.target.id==='spotifyMode' && e.target.value==='native')field('musicStart').value='';
      if(['musicFile','musicAudio','musicLink'].includes(e.target.id) &&
         (field('musicFile').files.length || field('musicAudio').value.trim()))
        field('spotifyMode').value='custom';
    });
    field('musicTest').onclick=async()=>{
      resetPreview();
      stop();
      const track=read(), version=revision;
      if(!track || (!track.file && !track.audio))return;
      const el=field('musicListen');
      try {
        if(track.file){
          const blob=await clip(track.file,track.start);
          if(version!==revision)return;
          el.src=previewURL=URL.createObjectURL(blob);
        } else {
          const from=track.clip?0:track.start;
          el.onloadedmetadata=()=>{
            if(from>=el.duration){
              resetPreview();
              field('musicHint').textContent='O início escolhido ultrapassa a duração do áudio.';
            } else el.currentTime=from;
          };
          el.ontimeupdate=()=>{
            if(el.currentTime>=from+30){el.pause();el.currentTime=from}
          };
          el.onerror=()=>{field('musicHint').textContent='Não foi possível abrir o áudio. Confira o link direto.'};
          el.src=track.audio.split('#')[0]+'#t='+from+','+(from+30);
        }
        el.hidden=false;
        await el.play().catch(()=>{});
      } catch(e){if(version===revision)field('musicHint').textContent=e.message}
    };
  }
  function fill(track) {
    resetPreview();
    existing=track;
    field('spotifyMode').value=track?.audio?'custom':'native';
    field('musicFile').value='';
    field('musicLink').value = track ? (track.provider==='spotify'?spotifyLink(track.id):'https://youtu.be/'+track.id) : '';
    field('musicStart').value = clock(track?.start || 0);
    field('musicAudio').value = track?.audio || '';
  }
  // A restrição original de posts.cat aceita somente quatro categorias.
  function pack(post,track) {
    return {...post,cat:'nota',title:post.title || 'Music',text:post.text+marker+JSON.stringify(track)};
  }
  function unpack(post) {
    if (post.cat!=='nota') return post;
    const index = post.text?.lastIndexOf(marker) ?? -1;
    if (index<0) return post;
    try {
      const m = JSON.parse(post.text.slice(index+marker.length));
      if (youtube(m.audio)) m.audio='';
      if (typeof m.id==='string' && (m.provider==='spotify'?spotifyID:idPattern).test(m.id) && Number.isSafeInteger(m.start) && m.start>=0 &&
          typeof m.audio==='string' && validAudio(m.audio))
        return {...post,cat:'music',music:m,text:post.text.slice(0,index)};
    } catch {}
    return post;
  }

  let current, api;
  let spotifyLoader;
  function loadSpotify(){
    if(!spotifyLoader) spotifyLoader=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      const fail=()=>{clearTimeout(timer);spotifyLoader=null;script.remove();reject(Error('Spotify'))};
      const timer=setTimeout(fail,10000);
      window.onSpotifyIframeApiReady=controller=>{clearTimeout(timer);resolve(controller)};
      script.onerror=fail;
      script.src='https://open.spotify.com/embed/iframe-api/v1';
      document.head.append(script);
    });
    return spotifyLoader;
  }
  function stop() { current?.close() }
  function youtubeAPI() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (!api) api = new Promise((resolve,reject)=>{
      const script = document.createElement('script');
      const fail = ()=>{ api=null; script.remove(); reject(Error('YouTube')) };
      const timer = setTimeout(fail,15000);
      window.onYouTubeIframeAPIReady = ()=>{ clearTimeout(timer); resolve(window.YT) };
      script.onerror = ()=>{clearTimeout(timer);fail()};
      script.src = 'https://www.youtube.com/iframe_api';
      document.head.append(script);
    });
    return api;
  }
  function mount(box,m) {
    box.innerHTML = `<div class="music-stage" hidden></div>
      <div class="music-bar">
        <img class="music-cover" loading="lazy" alt="Capa da música">
        <div class="music-details">
          <div class="music-meta"><b>Prévia</b><img hidden alt="Tocando" src="../img/equalizer.gif"><time>0:00 / 0:30</time></div>
          <progress max="30" value="0" aria-label="Tempo reproduzido"></progress>
          <a target="_blank" rel="noopener noreferrer">Abrir no YouTube ↗</a>
        </div>
        <button type="button" aria-label="Ouvir 30 segundos" title="Ouvir 30 segundos">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 3.5v17L21 12Z"/><rect x="5" y="5" width="14" height="14" rx="3"/></svg>
        </button>
        <small aria-live="polite"></small>
      </div>`;
    const photo=box.querySelector('.music-cover'), stage=box.querySelector('.music-stage');
    const btn=box.querySelector('button'), gif=box.querySelector('.music-meta img'), label=box.querySelector('small');
    const progress=box.querySelector('progress'),time=box.querySelector('time');
    function control(active) {
      box.classList.toggle('is-playing',active);
      btn.title=active?'Parar':'Ouvir 30 segundos';
      btn.setAttribute('aria-label',btn.title);
    }
    function updateTime(n) {
      progress.value=Math.min(30,Math.max(0,n));
      const value=clock(Math.floor(progress.value))+' / 0:30';
      if(time.textContent!==value) time.textContent=value;
    }
    const isSpotify=m.provider==='spotify';
    if(isSpotify){
      photo.src='../favicon.svg';
      photo.alt='Acervo Music';
      box.classList.add('spotify-track');
    } else photo.src=cover(m.id);
    const link=box.querySelector('a');
    link.href='https://www.youtube.com/watch?v='+m.id+'&t='+m.start+'s';
    if(isSpotify){
      link.href=spotifyLink(m.id);
      link.textContent='Abrir no Spotify ↗';
    }
    const info=isSpotify&&!m.audio?'Spotify · até 30 s':(m.audio?'Áudio':'YouTube')+' · '+clock(m.start)+' – '+clock(m.start+30);
    label.textContent=info;
    if(isSpotify && !m.audio) {
      photo.hidden=true;
      stage.hidden=false;
      let player, deadline, generation=0, loaded=false;
      const session={box,close(){
        if(current===session) current=null;
        clearTimeout(deadline);
        generation++;
        player?.destroy();
        player=null;
        stage.replaceChildren();
        gif.hidden=true;
        control(false);
        updateTime(0);
        if(box.isConnected) init();
      }};
      function activate(){
        if(current!==session) { stop(); current=session }
        control(true);
      }
      async function init(){
        const version=++generation;
        loaded=false;
        btn.disabled=true;
        label.textContent='Carregando Spotify…';
        function failed(){
          if(version!==generation)return;
          generation++;
          player?.destroy();
          player=null;
          stage.replaceChildren();
          stage.hidden=true;
          photo.hidden=false;
          btn.disabled=false;
          btn.title='Tentar novamente';
          btn.setAttribute('aria-label',btn.title);
          label.textContent='Spotify indisponível. Toque para tentar novamente.';
        }
        const timeout=setTimeout(failed,18000);
        try {
          const sdk=await loadSpotify();
          if(version!==generation || !box.isConnected){clearTimeout(timeout);return}
          const target=document.createElement('div');
          stage.append(target);
          sdk.createController(target,{uri:'spotify:track:'+m.id,width:'100%',height:152},controller=>{
            if(version!==generation || !box.isConnected){clearTimeout(timeout);controller.destroy();return}
            player=controller;
            controller.addListener('ready',()=>{
              if(version!==generation)return;
              clearTimeout(timeout);
              loaded=true;
              btn.disabled=false;
              label.textContent=info;
            });
            controller.addListener('playback_update',({data})=>{
              if(version!==generation || !box.isConnected)return;
              const position=data.position || 0;
              if(position>=30000)return session.close();
              const active=!data.isPaused&&!data.isBuffering;
              gif.hidden=!active;
              updateTime(position/1000);
              clearTimeout(deadline);
              if(active){
                activate();
                deadline=setTimeout(()=>session.close(),30000-position);
              } else if(current===session && data.isPaused) {
                current=null;
                control(false);
              }
              label.textContent=data.isBuffering?'Carregando faixa…':info;
            });
          });
        } catch {clearTimeout(timeout);failed()}
      }
      btn.onclick=()=>{
        if(!loaded){photo.hidden=true;stage.hidden=false;control(false);init();return}
        if(current===session)return stop();
        activate();
        player.play();
      };
      if('IntersectionObserver' in window){
        const observer=new IntersectionObserver(entries=>{
          if(entries.some(entry=>entry.isIntersecting)){
            observer.disconnect();
            init();
          }
        },{rootMargin:'400px'});
        btn.disabled=true;
        observer.observe(box);
      } else queueMicrotask(init);
      return;
    }
    btn.onclick=async ()=>{
      if (current?.box===box) return stop();
      stop();
      box.classList.remove('music-error');
      const start=m.audio && m.clip ? 0 : m.start;
      const end=start+30;
      let audio,player,timer,timeout,elapsed=0,since=null;
      const session=current={box,close(message=info){
        if (current!==session) return;
        current=null;
        clearInterval(timer);
        clearTimeout(timeout);
        if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load() }
        player?.destroy?.();
        stage.replaceChildren();
        stage.hidden=gif.hidden=true;
        photo.hidden=false;
        control(false);
        updateTime(0);
        label.textContent=message;
      }};
      function fail(message) {
        if (current!==session) return;
        session.close(message);
        box.classList.add('music-error');
      }
      function youtubeError(code) {
        const reasons={
          2:'Link inválido. Edite o post e confira o vídeo.',
          5:'Falha no player HTML5. Tente outro navegador.',
          100:'Vídeo privado ou removido.',
          101:'O canal não permite reprodução em outros sites.',
          150:'O canal não permite reprodução em outros sites.',
          153:'O YouTube não identificou a origem do site. Verifique o envio do Referer.'
        };
        fail('YouTube ('+code+') · '+(reasons[code] || 'Vídeo indisponível neste player.'));
      }
      function playing(on) {
        if (current!==session) return;
        if (on) clearTimeout(timeout);
        if (since!==null) elapsed+=performance.now()-since;
        since=on?performance.now():null;
        gif.hidden=!on;
        label.textContent=on?info:'Aguardando reprodução…';
      }
      control(true);
      function watch() {
        clearTimeout(timeout);
        timeout=setTimeout(()=>fail(m.audio?'O áudio não respondeu.':isSpotify?'Faixa indisponível aqui. Tente abrir no Spotify.':'O vídeo não iniciou aqui. Tente abrir no YouTube.'),12000);
      }
      watch();
      label.textContent='Carregando…';
      timer=setInterval(()=>{
        if (!box.isConnected || document.hidden) return session.close();
        const t=audio?.currentTime ?? player?.getCurrentTime?.();
        if (Number.isFinite(t)) updateTime(t-start);
        if (t>=end || (since!==null && (t<start-2 || elapsed+performance.now()-since>=30000))) session.close();
      },100);
      try {
        if (m.audio) {
          audio=new Audio();
          audio.preload='metadata';
          audio.onloadedmetadata=()=>{
            if (current!==session) return;
            if (audio.duration<=start) return fail('O início escolhido ultrapassa a duração do áudio.');
            if(start) audio.currentTime=start;
          };
          audio.onplaying=()=>playing(true);
          audio.onwaiting=()=>{if(current===session){playing(false);watch()}};
          audio.onpause=()=>session.close();
          audio.onended=()=>session.close();
          audio.onerror=()=>fail('Falha no áudio direto. Use um arquivo público de áudio ou deixe esse campo vazio.');
          audio.src=m.audio.split('#')[0]+(m.clip?'':'#t='+start+','+end);
          await audio.play();
        } else {
          const YT=await youtubeAPI();
          if (current!==session) return;
          photo.hidden=true;
          stage.hidden=false;
          const target=document.createElement('iframe');
          target.title='Music · YouTube';
          target.referrerPolicy='strict-origin-when-cross-origin';
          target.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';
          const params=new URLSearchParams({enablejsapi:1,playsinline:1,origin:location.origin,start:m.start,end,autoplay:1});
          target.src='https://www.youtube.com/embed/'+m.id+'?'+params;
          stage.append(target);
          watch();
          player=new YT.Player(target,{
            events:{
              onReady:()=>{if(current===session && since===null)label.textContent='Toque em reproduzir no vídeo.'},
              onStateChange:e=>{
                if(current!==session)return;
                if(e.data===3)watch();
                if(e.data===2 && elapsed>0)clearTimeout(timeout);
                if(e.data===0) session.close();
                else {
                  playing(e.data===1);
                  if(e.data===2)label.textContent='Pausado · continue pelo vídeo';
                }
              },
              onAutoplayBlocked:()=>{if(current===session)label.textContent='Toque em reproduzir no vídeo.'},
              onError:e=>youtubeError(e.data)
            }});
        }
      } catch (error) {
        fail(m.audio ? (error.name==='NotAllowedError'?'Permita a reprodução de áudio no navegador.':'Confira o link de áudio direto ou deixe esse campo vazio.') :
          isSpotify?'Não foi possível iniciar o Spotify. Confira a conexão ou abra a faixa no Spotify.':
          'Não foi possível iniciar o player do YouTube. Verifique a conexão e os bloqueios do navegador.');
      }
    };
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  window.addEventListener('pagehide',stop);
  return {read,fill,pack,unpack,mount,stop,prepare,resetPreview};
})();
