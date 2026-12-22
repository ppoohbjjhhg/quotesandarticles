const ReaderPanel = (() => {
  const format = new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Recife',dateStyle:'short',timeStyle:'short'});
  const date = value => value ? format.format(new Date(value)) : '—';
  const statuses = ['Online','Inativo','Offline'];
  function el(parent,tag,value,cls) {
    const item = document.createElement(tag);
    if (value != null) item.textContent = value;
    if (cls) item.className = cls;
    parent.append(item);
    return item;
  }
  function chart(root,title,pairs) {
    const box = el(root,'section');
    el(box,'h3',title);
    const max = Math.max(...pairs.map(p=>p[1]));
    if (!max) return el(box,'small','Sem registros neste período.');
    const plot = el(box,'div',null,'plot');
    const legend = el(box,'small','Selecione uma barra para ver o valor.');
    pairs.forEach(([label,n],i)=>{
      const b = el(plot,'button');
      b.style.height = Math.max(3,n/max*100)+'%';
      b.style.opacity = n ? 1 : .14;
      if (title==='Presença') b.className = statuses[i];
      b.title = label+' · '+n;
      b.setAttribute('aria-label',b.title);
      b.onclick = b.onfocus = () => legend.textContent = b.title;
    });
    el(box,'small',pairs[0][0]+' — '+pairs.at(-1)[0]);
  }
  function open() {
    if (Auth.session()?.role !== 'admin' || document.querySelector('#central')) return;
    const dlg = el(document.body,'dialog');
    dlg.id = 'central';
    dlg.innerHTML = `
      <header><h2>Central de leitores</h2><button>Fechar</button></header>
      <p role="status">Carregando…</p>
      <div class="metrics"></div>
      <label>Gráficos <select id="range"><option>7</option><option>15</option><option>30</option></select> dias</label>
      <div class="charts"></div>
      <h3>Leitores</h3>
      <form>
        <input type="search" placeholder="Nome ou login" aria-label="Pesquisa" maxlength="80">
        <select aria-label="Presença"><option value="">Todos os estados</option><option>Online</option><option>Inativo</option><option>Offline</option></select>
        <select aria-label="Data de cadastro"><option value="0">Todos os cadastros</option><option value="7">Últimos 7 dias</option><option value="15">Últimos 15 dias</option><option value="30">Últimos 30 dias</option></select>
        <select aria-label="Ordenar"><option value="created">Mais recentes</option><option value="login">Login A–Z</option><option value="active">Última atividade</option><option value="count">Mais logins</option></select>
        <button>Buscar</button>
      </form>
      <div class="scroll"><table><thead><tr><th>Login</th><th>Nome</th><th>Cadastro</th><th>Último login</th><th>Atividade</th><th>Logins</th><th>Estado</th></tr></thead><tbody></tbody></table></div>
      <div class="pages"></div><article></article>`;
    const get = selector=>dlg.querySelector(selector);
    const form = get('form'), history = get('article');
    let page_no=0,history_page=0,person=null,seq=0,filters={},data;
    get('header button').onclick=()=>dlg.close();
    function graphs() {
      if (!data) return;
      const days=data.days.slice(-Number(get('#range').value));
      const root=get('.charts');
      root.replaceChildren();
      for (const [key,title] of [['logins','Logins'],['joined','Cadastros'],['total','Leitores atuais por data de cadastro']])
        chart(root,title,days.filter(x=>key!=='logins'||x.d>=data.startedDay).map(x=>[x.d.slice(5).split('-').reverse().join('/'),x[key]]));
      const hours=Array(24).fill(0);
      for (const x of data.hours||[]) if(x.d>=days[0].d) hours[x.h]+=x.n;
      chart(root,'Logins por hora',hours.map((n,i)=>[i+'h',n]));
      chart(root,'Presença',statuses.map(k=>[k,data.counts?.[k]||0]));
    }
    get('#range').onchange=graphs;
    function pages(root,page,more,change) {
      const prev=el(root,'button','Anterior');
      prev.disabled=!page;
      prev.onclick=()=>change(page-1);
      el(root,'span',page+1);
      const next=el(root,'button','Próxima');
      next.disabled=!more;
      next.onclick=()=>change(page+1);
    }
    function render(d) {
      data=d;
      get('p').textContent='Recife · Monitoramento desde '+date(d.started)+'. Presença estimada pela última comunicação. Contagens de login podem cobrir períodos parciais.';
      const today=d.days.at(-1), sum=n=>d.days.slice(-n).reduce((a,x)=>a+x.logins,0);
      for(const id of ['.metrics','tbody','.pages','article']) get(id).replaceChildren();
      for (const [label,n] of [['Leitores',today.total],...statuses.map(k=>[k,d.counts?.[k]||0]),['Logins hoje',today.logins],['Cadastros hoje',today.joined],['Logins · 7 dias',sum(7)],['Logins · 30 dias',sum(30)]]) {
        const block=el(get('.metrics'),'div',label);
        el(block,'strong',n);
      }
      graphs();
      for (const r of d.rows||[]) {
        const row=el(get('tbody'),'tr');
        el(el(row,'td'),'button',r.login);
        for(const value of [r.name||'—',date(r.created),date(r.last_login),date(r.active),r.logins]) el(row,'td',value);
        el(row,'td',r.status,r.status);
        row.onclick=()=>{ person=r.id;history_page=0;load().then(()=>history.scrollIntoView({block:'start'})) };
      }
      el(get('.pages'),'span',d.size+' resultados');
      pages(get('.pages'),page_no,d.size>(page_no+1)*15,n=>{page_no=n;load()});
      const r=d.profile;
      if (r) {
        el(history,'button','Ver histórico geral').onclick=()=>{person=null;history_page=0;load()};
        el(history,'h3',r.login+' · '+r.status);
        el(history,'p',[r.id,'Cadastro '+date(r.created),'Primeiro login registrado '+date(r.first_login),'Último login '+date(r.last_login),'Atividade '+date(r.active),r.logins+' logins'].join(' · '));
      }
      el(history,'h3','Histórico de atividades');
      if(!d.events?.length) el(history,'p','Sem eventos registrados.');
      for(const e of (d.events||[]).slice(0,20)) el(history,'p',date(e.stamp)+' · '+e.login+' · '+e.kind);
      pages(history,history_page,d.events?.length>20,n=>{history_page=n;load()});
    }
    async function load() {
      const id=++seq;
      try {
        const d=await Auth.rpc('panel',{...filters,page_no,person,history_page});
        if(id===seq && dlg.open) render(d);
      } catch {
        if(id!==seq) return;
        data=null;
        for(const id of ['.metrics','.charts','tbody','.pages','article']) get(id).replaceChildren();
        get('p').textContent='Central indisponível. Confira a sessão e a configuração do banco.';
      }
    }
    form.onsubmit=e=>{
      e.preventDefault();
      const [q,state,period,ordering]=Array.from(form.elements,x=>x.value);
      filters={q,state,period:Number(period),ordering};
      page_no=0;load();
    };
    form.onchange=e=>{if(e.target.tagName==='SELECT')form.requestSubmit()};
    dlg.showModal();
    load();
    const timer=setInterval(()=>{if(!document.hidden)load()},30000);
    dlg.onclose=()=>{clearInterval(timer);dlg.remove()};
  }
  return {open};
})();