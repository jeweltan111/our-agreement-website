(() => {
  const account=PromiseJarAccount, data=PromiseJarData;
  const shore=document.querySelector('.shore'), jar=document.querySelector('.beach-jar-button');
  const jarArt=jar.querySelector('.jar-art'), stars=document.querySelector('.night-stars');
  const status=document.querySelector('.shore-status'), near=document.querySelector('.near-view');
  const frame=document.querySelector('.jar-frame'), back=document.querySelector('.return-shore');
  const flight=document.querySelector('.sky-flight'), note=document.querySelector('#sky-note');
  const reduced=matchMedia('(prefers-reduced-motion:reduce)'), sea=globalThis.PromiseJarSea;
  const eras=['10s','20s','30s','40s','50s'];
  let user=null,records=[],pendingId=null,completingId=null,busy=false,ready=false,token=0;
  let refreshVersion=0,readyTimer,chartPaper=null,pullReady=Promise.resolve(),closing=null;
  let paperNavigation=null;
  const delay=n=>new Promise(resolve=>setTimeout(resolve,reduced.matches?10:n));
  const validId=id=>typeof id==='string'&&/^\d{1,20}$/.test(id);
  function post(type,detail={}){frame.contentWindow?.postMessage({type,token:String(token),...detail},location.origin);}
  function time(value){
    if(!value)return '时间未记录';
    const date=new Date(/(Z|[+-]\d\d:\d\d)$/.test(value)?value:value+'+08:00');
    return Number.isFinite(date.getTime())?new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'long',timeStyle:'short'}).format(date):'时间未记录';
  }
  function position(id){
    let hash=2166136261;
    for(const char of String(id))hash=Math.imul(hash^char.charCodeAt(0),16777619)>>>0;
    let x=11+(hash%7800)/100,y=16+(Math.floor(hash/79)%2100)/100;
    if(x<34&&y>21)x+=27;
    return {x,y};
  }
  function renderSky(){
    const completed=records.filter(record=>record.status==='COMPLETED');
    stars.replaceChildren(...completed.filter(record=>record.id!==pendingId).map(record=>{
      const node=document.createElement('button'),p=position(record.id);
      node.type='button';node.className='night-star';node.dataset.wishId=record.id;node.textContent='✦';
      node.style.cssText=`left:${p.x}%;top:${p.y}%;--delay:-${Number(record.id)%6}s`;
      node.setAttribute('aria-label',`已实现的愿望：${data.titleFor(record)}，点击回顾`);
      node.addEventListener('click',()=>openSkyNote(record.id));return node;
    }));
    document.querySelector('.shore-count').textContent=completed.length?`${completed.length} 个愿望，已经成为夜空中的星星。`:'每一个实现的愿望，都会在这里发光。';
  }
  async function refresh(){
    const version=++refreshVersion,next=await account.list();
    if(version===refreshVersion){records=next;renderSky();}
  }
  function fail(error){status.textContent=error.message;document.querySelector('.shore-retry').hidden=false;}
  function continuationKey(id){return `promisejar.account.${user.id}.completed-flight.${id}`;}
  function readContinuation(id){
    try{
      const key=continuationKey(id),value=JSON.parse(sessionStorage.getItem(key)||'null');sessionStorage.removeItem(key);
      return value&&Number.isFinite(value.at)&&Date.now()-value.at<30000?value:null;
    }catch{return null;}
  }
  function sourcePoint(value){
    const x=Number(value?.x),y=Number(value?.y),size=Number(value?.size);
    return Number.isFinite(x)&&Number.isFinite(y)&&Number.isFinite(size)&&size>=4&&size<=180
      ? {x:Math.max(0,Math.min(innerWidth,x)),y:Math.max(0,Math.min(innerHeight,y)),size}
      : {x:innerWidth*.58,y:innerHeight*.58,size:38};
  }
  async function boot(){
    document.querySelector('.shore-retry').hidden=true;
    try{
      user=await account.init();document.querySelector('.shore-owner').textContent=user.nickname+' 的愿望海滩';
      const query=new URLSearchParams(location.search),id=query.get('completed');
      const continuation=validId(id)?readContinuation(id):null;
      pendingId=continuation?id:null;
      await refresh();jar.disabled=false;status.textContent='';
      if(query.get('focus')==='stars')status.textContent='轻触夜空中已经实现的愿望，读一读那时的心意。';
      if(validId(id)){
        const record=records.find(item=>item.id===id&&item.status==='COMPLETED');
        history.replaceState(null,'',location.pathname);
        if(record&&continuation)await release(record,sourcePoint({x:continuation.x*innerWidth,y:continuation.y*innerHeight,size:continuation.size}),false);
        else if(record && query.get('release')==='1'){
          const box=jarArt.getBoundingClientRect();
          jarArt.classList.add('cork-open');await delay(1580);
          try { await release(record,{x:box.left+box.width/2,y:box.top+box.height*.2,size:38},false); }
          finally { jarArt.classList.remove('cork-open'); }
        } else {pendingId=null;renderSky();}
      }else if(query.get('view')==='chart'){
        history.replaceState(null,'',location.pathname);openChart();
      }
    }catch(error){fail(error);}
  }
  function openChart(){
    if(busy||!user||!near.hidden)return;
    const openToken=++token;
    ready=false;jar.disabled=true;shore.inert=true;frame.inert=true;
    near.dataset.view='map';near.classList.remove('ready');near.hidden=false;
    document.querySelector('.near-status').textContent='正在展开瓶中的岁月航图……';
    jarArt.classList.add('cork-open');pullReady=delay(1580);
    frame.src=`/jar/?embed=beach&viewToken=${openToken}`;
    clearTimeout(readyTimer);
    readyTimer=setTimeout(()=>{if(token===openToken&&!ready)document.querySelector('.near-status').textContent='航图暂时没有展开，可以返回海滩后重试。';},12000);
  }
  async function activateMap(message){
    const openToken=token;
    await pullReady;
    if(token!==openToken||near.hidden)return;
    clearTimeout(readyTimer);ready=true;near.dataset.view=message.view==='jar'?'jar':'map';
    chartPaper=openParchment(near, jar.querySelector('.chart-scroll'));
    shore.classList.add('near');
    await chartPaper.opened;
    if(token!==openToken || near.hidden)return;
    near.classList.add('ready');
    await chartPaper.reveal();
    if(token!==openToken || near.hidden)return;
    chartPaper=null;frame.inert=false;jarArt.classList.remove('cork-open');sea?.setCovered(true);
  }
  function closeNear(force=false){
    if(busy&&!force)return Promise.resolve();
    if(closing)return closing;
    if(near.hidden)return Promise.resolve();
    ++token;clearTimeout(readyTimer);chartPaper?.remove();chartPaper=null;ready=false;
    frame.inert=true;shore.inert=busy;shore.classList.remove('near');jarArt.classList.remove('cork-open');sea?.setCovered(false);
    const animation=near.animate([{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(.94)'}],{duration:reduced.matches?10:650,easing:'ease-in-out'});
    closing=animation.finished.catch(()=>{}).then(()=>{
      near.hidden=true;near.classList.remove('ready');animation.cancel();frame.src='about:blank';
      jar.disabled=busy;back.disabled=false;closing=null;if(!busy)jar.focus({preventScroll:true});
    });
    return closing;
  }
  async function release(record,origin,embedded=true){
    if(completingId&&completingId!==record.id)return;
    busy=true;completingId=record.id;pendingId=record.id;jar.disabled=true;back.disabled=true;
    shore.inert=true;
    let animation,arrived=false;
    try{
      renderSky();
      const point=sourcePoint(origin),size=point.size,target=position(record.id);
      const destination={x:innerWidth*target.x/100,y:innerHeight*target.y/100};
      const place=(x,y,scale=1,angle=0)=>`translate(${x-size/2}px,${y-size/2}px) scale(${scale}) rotate(${angle}deg)`;
      flight.style.width=size+'px';flight.style.height=size+'px';flight.style.left='0px';flight.style.top='0px';
      flight.dataset.wishId=record.id;
      flight.style.transform=place(point.x,point.y);flight.hidden=false;
      if(embedded)post('promisejar:star-received',{id:record.id});
      status.textContent='让这个实现的愿望，成为夜空中的一颗星。';
      const bend={x:point.x+(destination.x-point.x)*.25,y:Math.min(point.y-60,destination.y+55)};
      animation=flight.animate([
        {transform:place(point.x,point.y),opacity:1},
        {transform:place(bend.x,bend.y,.85,40),opacity:1,offset:.38},
        {transform:place(destination.x,destination.y,.28,110),opacity:1}
      ],{duration:reduced.matches?20:2200,easing:'cubic-bezier(.2,.15,.3,1)',fill:'forwards'});
      await Promise.all([animation.finished,closeNear(true)]);
      flight.hidden=true;animation.cancel();pendingId=null;renderSky();
      const lit=stars.querySelector(`[data-wish-id="${record.id}"]`);
      lit?.animate([{opacity:0,transform:'translate(-50%,-50%) scale(.4)'},{opacity:1,transform:'translate(-50%,-50%) scale(1)'}],{duration:reduced.matches?10:500,easing:'ease-out'});
      arrived=true;
      status.textContent='一颗新的星星，替你记住这一刻。';
    }catch(error){flight.hidden=true;animation?.cancel();pendingId=null;renderSky();if(embedded&&!near.hidden)post('promisejar:transfer-failed',{id:record.id});fail(error);}
    finally{
      busy=false;completingId=null;shore.inert=false;jar.disabled=false;back.disabled=false;
      if(arrived)stars.querySelector(`[data-wish-id="${record.id}"]`)?.focus({preventScroll:true});
    }
  }
  async function openSkyNote(id){
    if(busy)return;
    try{
      const record=await account.get(id);if(record.status!=='COMPLETED'){await refresh();return;}
      document.querySelector('#sky-note-title').textContent=data.titleFor(record);
      document.querySelector('.sky-note-era').textContent=(eras.includes(record.eraKey)?'My '+record.eraKey:'早期珍藏')+' · 许愿于 '+time(record.createdAt);
      document.querySelector('.sky-note-time').textContent='实现于 '+time(record.completedAt);
      const partner=document.querySelector('.sky-note-partner');partner.hidden=!record.partner;
      partner.textContent=record.partner?'与 '+record.partner.name+' 的约定':'';
      document.querySelector('.sky-note-text').textContent=record.text||'这颗星星，替你珍藏着当时的心意。';
      document.querySelector('.open-sky-thanks').onclick=()=>WishGratitude.open(id,{readOnly:true});
      note.showModal();note.querySelector('article').focus({preventScroll:true});note.scrollTop=0;
    }catch(error){fail(error);}
  }
  window.addEventListener('message',async event=>{
    if(event.origin!==location.origin||event.source!==frame.contentWindow||event.data?.token!==String(token)||near.hidden)return;
    const message=event.data;
    if(message.type==='promisejar:ready')await activateMap(message);
    else if(message.type==='promisejar:view')near.dataset.view=message.view==='jar'?'jar':'map';
    else if(message.type==='promisejar:return'){
      if(busy)return;await closeNear();try{await refresh();}catch(error){fail(error);}
    }else if(message.type==='promisejar:saved'){
      try{await refresh();}catch(error){fail(error);}
    }else if(message.type==='promisejar:completion-start'&&validId(message.id)){
      busy=true;completingId=message.id;back.disabled=true;
    }else if(message.type==='promisejar:star-transfer'&&validId(message.id)){
      try{
        const receivedToken=token,version=++refreshVersion,next=await account.list();
        if(receivedToken!==token||near.hidden||completingId!==message.id)return;
        if(version===refreshVersion)records=next;
        const record=next.find(item=>item.id===message.id&&item.status==='COMPLETED');
        if(!record)throw new Error('愿望状态尚未更新，请稍后重试。');
        await release(record,message.star,true);
      }catch(error){
        busy=false;completingId=null;back.disabled=false;post('promisejar:transfer-failed',{id:message.id});fail(error);
      }
    }else if(message.type==='promisejar:completion-recovered'&&validId(message.id)&&(!completingId||completingId===message.id)){
      busy=false;completingId=null;pendingId=null;back.disabled=false;
      try{await refresh();}catch(error){fail(error);}
    }else if(message.type==='promisejar:session-expired')location.replace('/index.html?next=beach');
  });
  async function openPaperPage(event){
    if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||reduced.matches) return;
    event.preventDefault();
    if(paperNavigation || !near.hidden || busy) return;
    const link=event.currentTarget;
    const paper=openParchment(document.body,link);
    paperNavigation={link,paper};
    shore.inert=true;
    await paper.opened;
    if(paperNavigation?.paper===paper) location.assign(link.href);
  }
  shore.querySelectorAll('[data-unfold-paper]').forEach(link=>link.addEventListener('click',openPaperPage));
  window.addEventListener('pageshow',event=>{
    if(event.persisted && paperNavigation){
      const {link,paper}=paperNavigation;
      paper.remove();paperNavigation=null;shore.inert=false;link.focus({preventScroll:true});
    }
  });
  jar.addEventListener('click',openChart);
  document.querySelector('.open-chart-link').addEventListener('click',event=>{
    if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();openChart();
  });
  back.addEventListener('click',()=>{if(busy)return;if(ready)post('promisejar:request-return');else closeNear();});
  document.querySelector('.close-sky-note').addEventListener('click',()=>note.close());
  document.querySelector('.shore-retry').addEventListener('click',()=>{if(!near.hidden)closeNear(true).then(boot);else boot();});
  document.querySelector('.shore-logout').addEventListener('click',async()=>{try{await account.logout();}catch(error){fail(error);}});
  window.addEventListener('storage',event=>{if(event.key==='promisejar.session-event')location.reload();});
  boot();
})();
