const page = document.querySelector('dialog');
const room = document.querySelector('.room');
const canvas = document.querySelector('.surf');
const ctx = canvas.getContext('2d');
const closeButton = page.querySelector('.close');
const star = document.querySelector('.star-hit');
const letterWrap = document.querySelector('.letter-wrap');
const letter = document.querySelector('.letter');
const wish = document.querySelector('#wish');
const wishTitle = document.querySelector('#wish-title');
const peek = document.querySelector('.wish-peek');
const memoryWrap = document.querySelector('.memory-wrap');
const memoryLetter = document.querySelector('.memory-letter');
const status = document.querySelector('.save-status');
const jarArt = document.querySelector('.jar-art');
const storedStars = document.querySelector('.stored-stars');
const originalStar = document.querySelector('.star-wrap');
const paperStarFlight = document.querySelector('.paper-star-flight');
const cloud = document.querySelector('.starlight-cloud');
const hint = document.querySelector('.hint');
const counter = document.querySelector('.wish-count');
const islands = [...document.querySelectorAll('.island')];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const data = globalThis.PromiseJarData;
const account = globalThis.PromiseJarAccount;
const accountStatus = document.querySelector('.account-status');
const appLoading = document.querySelector('.app-loading');
let currentUser = null, archiveLoaded = false, loadVersion = 0, pendingWishId = null;
const water = new Image();
water.src = 'assets/wave-1.webp';
let lastIsland, animationId, letterFocusTimer, draftTimer;
let routeVersion = 0, islandKey = '', phase = 'idle';
let selectedWishId = null, recalledWishId = null;
let archive = {version:2,wishes:[],draft:''};
let controller = new AbortController();
const drafts = new Map();
const animations = new Set();
const ms = n => reduceMotion.matches ? 20 : n;

function setPhase(next) {
  phase = next;
  room.dataset.phase = next;
  star.disabled = next !== 'idle';
  storedStars.querySelectorAll('button').forEach(button => button.disabled = next !== 'idle');
  letter.querySelectorAll('button').forEach(button => button.disabled = next !== 'writing');
  wish.readOnly = next !== 'writing';
  wishTitle.readOnly = next !== 'writing';
  page.setAttribute('aria-busy', String(!['idle','writing','reading'].includes(next)));
}
function pause(duration, signal) {
  return new Promise((resolve,reject) => {
    if (signal.aborted) { reject(new DOMException('Cancelled','AbortError')); return; }
    const abort = () => { clearTimeout(timer); reject(new DOMException('Cancelled','AbortError')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort',abort); resolve(); },ms(duration));
    signal.addEventListener('abort',abort,{once:true});
  });
}
async function motion(node, frames, options, signal) {
  if(signal.aborted) throw new DOMException('Cancelled','AbortError');
  const animation = node.animate(frames,{...options,duration:ms(options.duration),fill:'forwards'});
  const abort = () => animation.cancel();
  animations.add(animation);
  signal.addEventListener('abort',abort,{once:true});
  try { await animation.finished; }
  finally { signal.removeEventListener('abort',abort); }
  return animation;
}
function clearAnimations() {
  for(const animation of animations) animation.cancel();
  animations.clear();
  cloud.replaceChildren();
  paperStarFlight.hidden = true;
  jarArt.querySelector('.returning-star')?.remove();
}
function resetFlow() {
  controller.abort(); controller = new AbortController();
  clearTimeout(draftTimer); clearTimeout(letterFocusTimer);
  clearAnimations();
  jarArt.classList.remove('cork-open','star-released','star-gone');
  dismissPeek(); recalledWishId = null;
  memoryWrap.hidden = true; memoryWrap.classList.remove('closing');
  room.classList.remove('writing','delivering','recalling');
  letterWrap.hidden = true;
  setPhase('idle');
}
function starImages(node) {
  for(const name of ['star','star-lens','star-glint']) {
    const image = new Image();
    image.src = 'assets/paper-star.png'; image.alt = ''; image.className = name;
    node.append(image);
  }
}
function renderStoredStars() {
  const positions = data.layout(archive.wishes.length);
  const nodes = archive.wishes.map((record,i) => {
    const p = positions[i], node = document.createElement('button');
    node.className = 'stored-star'; node.dataset.wishId = record.id;
    node.type = 'button'; node.disabled = phase !== 'idle';
    node.setAttribute('aria-label',`${data.titleFor(record)}，${wishTime(record.createdAt)}，点击查看愿望卡片`);
    node.setAttribute('aria-controls','wish-peek');
    node.setAttribute('aria-expanded',String(selectedWishId === record.id));
    node.classList.toggle('selected',selectedWishId === record.id);
    node.addEventListener('click',()=>selectWish(record.id));
    node.style.cssText = `left:${p.x*100}%;top:${p.y*100}%;width:${p.size*100}%;height:${p.size*100}%;--r:${p.angle}deg`;
    starImages(node);
    return node;
  });
  storedStars.replaceChildren(...nodes);
  storedStars.setAttribute('aria-label',`已经珍藏的愿望星星：${nodes.length} 颗`);
  counter.textContent = `已珍藏 ${nodes.length} 个愿望` + (nodes.length ? ' · 轻触罐底星星回顾' : '');
  return positions;
}
function wishTime(value) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(date)
    : '许愿时间未记录';
}
function displayTime(node,value) {
  const formatted = wishTime(value);
  node.textContent = formatted === '许愿时间未记录' ? formatted : '许愿时间 · ' + formatted;
  if(value && Number.isFinite(new Date(value).getTime())) node.dateTime = value;
  else node.removeAttribute('datetime');
}
function savedStar(id) {
  return [...storedStars.querySelectorAll('.stored-star')].find(node=>node.dataset.wishId===id);
}
function positionPeek() {
  if(peek.hidden) return;
  const target = savedStar(selectedWishId);
  if(!target) { dismissPeek(); return; }
  const anchor = target.getBoundingClientRect(), box = peek.getBoundingClientRect();
  peek.style.left = Math.max(12,Math.min(innerWidth-box.width-12,anchor.left+anchor.width/2-box.width/2))+'px';
  peek.style.top = Math.max(16,Math.min(innerHeight-box.height-16,anchor.top-box.height-16))+'px';
}
function dismissPeek(restoreFocus=false) {
  const selected = savedStar(selectedWishId);
  selected?.classList.remove('selected'); selected?.setAttribute('aria-expanded','false');
  peek.hidden = true; selectedWishId = null;
  if(restoreFocus) selected?.focus({preventScroll:true});
}
function selectWish(id) {
  if(phase !== 'idle') return;
  if(selectedWishId===id && !peek.hidden) { openMemory(); return; }
  const record = archive.wishes.find(record=>record.id===id);
  if(!record) return;
  dismissPeek(); selectedWishId = id;
  const selected = savedStar(id);
  selected.classList.add('selected'); selected.setAttribute('aria-expanded','true');
  document.querySelector('#peek-title').textContent = data.titleFor(record);
  displayTime(document.querySelector('.peek-time'),record.createdAt);
  peek.hidden = false; positionPeek();
}
async function openMemory() {
  if(phase !== 'idle') return;
  const id = selectedWishId, signal = controller.signal;
  if(!id) return;
  setPhase('loading-memory');
  let record;
  try { record = await account.get(id,signal); }
  catch(error) {
    if(error.name==='AbortError'||error.status===401) return;
    dismissPeek(); setPhase('idle'); hint.textContent=error.message; return;
  }
  if(signal.aborted) return;
  recalledWishId = record.id;
  document.querySelector('#memory-title').textContent = data.titleFor(record);
  document.querySelector('.memory-era').textContent = 'MY '+islandKey+' · A WISH REMEMBERED';
  displayTime(document.querySelector('.memory-time'),record.createdAt);
  document.querySelector('.memory-content').textContent = typeof record.text==='string' && record.text
    ? record.text : '这颗星星来自早期版本。当时没有保留下愿望正文，星星仍替你留在这里。';
  dismissPeek(); setPhase('reading'); room.classList.add('recalling');
  memoryWrap.hidden = false;
  memoryLetter.focus({preventScroll:true});
}
async function closeMemory() {
  if(phase !== 'reading') return;
  const id = recalledWishId, signal = controller.signal;
  try {
    setPhase('closing'); memoryWrap.classList.add('closing');
    await pause(350,signal);
    memoryWrap.hidden = true; memoryWrap.classList.remove('closing');
    room.classList.remove('recalling'); recalledWishId = null;
    setPhase('idle'); savedStar(id)?.focus({preventScroll:true});
  } catch(error) { if(error.name!=='AbortError') recover(error); }
}
function rememberDraft() {
  clearTimeout(draftTimer);
  if(!islandKey || !currentUser || !archiveLoaded) return;
  if(room.classList.contains('delivering')) return;
  drafts.set(islandKey,{text:wish.value,title:wishTitle.value,requestId:pendingWishId});
  try {
    account.writeDraft(islandKey,{text:wish.value,title:wishTitle.value,requestId:pendingWishId});
  } catch {
    status.textContent = '浏览器暂时无法保存草稿，请先保留你的文字。';
  }
}
function revealRoom() {
  room.hidden = false;
  document.querySelector('.era').textContent = 'My ' + islandKey;
  document.querySelector('.letter-era').textContent = 'MY ' + islandKey + ' · A LITTLE WORLD OF PROMISES';
}
async function dissolve(signal) {
  const rect = originalStar.getBoundingClientRect();
  const particles = [];
  for(let i=0;i<22;i++) {
    const dot = document.createElement('i');
    dot.style.left = rect.left+rect.width/2+'px';
    dot.style.top = rect.top+rect.height/2+'px';
    cloud.append(dot);
    const angle = i/22*Math.PI*2, radius = 35+(i%5)*13;
    particles.push(motion(dot,[
      {opacity:0,transform:'translate(-50%,-50%) scale(.3)'},
      {opacity:1,offset:.18},
      {opacity:0,transform:`translate(${Math.cos(angle)*radius}px,${Math.sin(angle)*radius-28}px) scale(.1)`}
    ],{duration:740,easing:'ease-out'},signal));
  }
  const fade = motion(originalStar,[{opacity:1,filter:'drop-shadow(0 0 12px #fff4a0)'},{opacity:0,filter:'blur(7px) drop-shadow(0 0 25px #fff4a0)'}],{duration:480},signal);
  await Promise.all([...particles,fade]);
  jarArt.classList.add('star-gone');
  cloud.replaceChildren();
}
async function openLetter() {
  if(phase !== 'idle') return;
  dismissPeek();
  const signal = controller.signal;
  try {
    setPhase('opening'); hint.textContent = '木塞正轻轻拔起……';
    jarArt.classList.add('cork-open');
    await pause(1580,signal);
    setPhase('departing'); hint.textContent = '一颗星星，带来一封信……';
    jarArt.classList.add('star-released');
    await pause(1480,signal);
    setPhase('dissolving');
    await dissolve(signal);
    setPhase('writing');
    room.classList.add('writing'); letterWrap.hidden = false;
    hint.textContent = '把此刻的心愿，留给未来。';
    await pause(700,signal);
    wish.focus({preventScroll:true});
  } catch(error) { if(error.name !== 'AbortError') recover(error); }
}
async function closeLetter() {
  if(phase !== 'writing') return;
  rememberDraft();
  const signal = controller.signal;
  try {
    setPhase('closing'); letterWrap.hidden = true; room.classList.remove('writing');
    jarArt.classList.remove('cork-open');
    await pause(1580,signal);
    clearAnimations(); jarArt.classList.remove('star-released','star-gone');
    setPhase('idle'); hint.textContent = '草稿已折起，轻触星光继续写信';
    star.focus({preventScroll:true});
  } catch(error) { if(error.name !== 'AbortError') recover(error); }
}
function recover(error) {
  console.error('Promise Jar animation:',error);
  resetFlow();
  renderStoredStars();
  hint.textContent = '动画已复位，已保存的愿望仍在罐子里。';
}
async function saveWish(event) {
  event.preventDefault();
  if(phase !== 'writing') return;
  if(!wish.value.trim()) { status.textContent='先写下一点愿望，再把它珍藏起来。'; wish.focus(); return; }
  clearTimeout(draftTimer);
  const text = wish.value;
  const signal = controller.signal;
  pendingWishId ||= crypto.randomUUID();
  rememberDraft();
  setPhase('saving'); status.textContent='正在保存到你的账号……';
  try {
    const record = await account.save(islandKey,data.titleFor({title:wishTitle.value,text}),text,pendingWishId,signal);
    if(signal.aborted) return;
    archive = {...archive,wishes:[...archive.wishes.filter(w=>w.id!==record.id),record],draft:'',draftTitle:''};
    account.clearDraft(islandKey); pendingWishId=null;
  } catch(error) {
    if(error.name==='AbortError'||error.status===401) return;
    setPhase('writing'); status.textContent=error.message+' 文字仍保留在信纸上。';
    return;
  }
  // Commit before animating so closing/reloading during delivery cannot lose a wish.
  drafts.delete(islandKey);
  const paperRect = letter.getBoundingClientRect();
  const origin = {x:paperRect.left+paperRect.width/2,y:paperRect.top+paperRect.height/2};
  try {
    setPhase('folding'); room.classList.add('delivering');
    hint.textContent='信纸正在折成一颗星星……';
    status.textContent='愿望已经保存，正在轻轻放入罐中。';
    await pause(830,signal);
    letterWrap.hidden=true; wish.value=''; wishTitle.value=''; room.classList.remove('writing');
    setPhase('returning');
    const box = jarArt.getBoundingClientRect();
    const width = box.width*.145;
    const mouth = {x:box.left+box.width*.5,y:box.top+box.height*.175};
    paperStarFlight.style.width=width+'px'; paperStarFlight.style.height=width+'px';
    paperStarFlight.style.left='0px'; paperStarFlight.style.top='0px';
    paperStarFlight.hidden=false;
    const t = (p,r=0,s=1) => `translate(${p.x-width/2}px,${p.y-width/2}px) rotate(${r}deg) scale(${s})`;
    await motion(paperStarFlight,[
      {transform:t(origin,32,.7),opacity:0},
      {transform:t({x:origin.x,y:origin.y-20},55,1.05),opacity:1,offset:.18},
      {transform:t({x:mouth.x,y:mouth.y-box.height*.11},150,1),opacity:1,offset:.8},
      {transform:t(mouth,180,1),opacity:1}
    ],{duration:1100,easing:'cubic-bezier(.3,.05,.35,1)'},signal);
    paperStarFlight.hidden=true;
    const positions = data.layout(archive.wishes.length), target=positions.at(-1);
    const incoming=document.createElement('div'); incoming.className='returning-star';
    incoming.style.cssText=`left:50%;top:17.5%;width:${target.size*100}%;height:${target.size*100}%;`;
    starImages(incoming); jarArt.append(incoming);
    await motion(incoming,[
      {left:'50%',top:'17.5%',transform:'translate(-50%,-50%) rotate(180deg)'},
      {left:target.x*100+'%',top:(target.y-.025)*100+'%',transform:`translate(-50%,-50%) rotate(${target.angle-12}deg)`,offset:.78},
      {left:target.x*100+'%',top:target.y*100+'%',transform:`translate(-50%,-50%) rotate(${target.angle}deg)`}
    ],{duration:850,easing:'cubic-bezier(.45,0,.8,.8)'},signal);
    renderStoredStars(); incoming.remove();
    setPhase('closing'); jarArt.classList.remove('cork-open');
    hint.textContent='星星落定，轻轻盖好愿望罐……';
    await pause(1580,signal);
    clearAnimations(); jarArt.classList.remove('star-released','star-gone');
    room.classList.remove('delivering');
    setPhase('idle'); hint.textContent='愿望已珍藏。轻触星光，再写下一封。';
    star.focus({preventScroll:true});
  } catch(error) { if(error.name !== 'AbortError') recover(error); }
}
async function renderRoute() {
  if(!currentUser) return;
  const island=islands.find(link=>link.hash===location.hash);
  if(island) {
    const next=island.hash.replace('#island-','');
    if(page.open && islandKey===next) return;
    rememberDraft(); resetFlow();
    const version=++loadVersion, signal=controller.signal;
    archiveLoaded=false; pendingWishId=null;
    lastIsland=island; islandKey=next; page.dataset.island=next;
    setPhase('loading'); appLoading.hidden=false; appLoading.textContent='正在读取你的愿望……';
    try { archive=await account.load(next,signal); status.textContent=''; }
    catch(error) {
      if(error.name==='AbortError'||error.status===401||version!==loadVersion) return;
      appLoading.hidden=true; archiveLoaded=false; archive={version:2,wishes:[]};
      storedStars.replaceChildren(); room.hidden=false; room.inert=false; canvas.hidden=true;
      if(!page.open) page.showModal();
      revealRoom(); setPhase('load-error'); counter.textContent='愿望尚未读取'; hint.textContent=error.message+' 请返回地图后重试。'; closeButton.hidden=false;
      return;
    }
    if(signal.aborted||version!==loadVersion) return;
    archiveLoaded=true; appLoading.hidden=true;
    wish.value=drafts.get(next)?.text ?? archive.draft;
    wishTitle.value=drafts.get(next)?.title ?? archive.draftTitle ?? '';
    pendingWishId=drafts.get(next)?.requestId ?? archive.requestId ?? null;
    setPhase('idle');
    renderStoredStars(); hint.textContent='轻触星光，把愿望写成一封信';
    beginTide(); return;
  }
  rememberDraft(); resetFlow(); islandKey=''; archiveLoaded=false; ++loadVersion; appLoading.hidden=true;
  ++routeVersion; cancelAnimationFrame(animationId);
  if(page.open) { page.close(); lastIsland?.focus({preventScroll:true}); }
}
function returnToMap() {
  if(history.state?.fromIslandMap) { history.back(); return; }
  history.replaceState(null,'',location.pathname+location.search); renderRoute();
}
for(const island of islands) {
  island.addEventListener('click',event=>{
    if(event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); history.pushState({fromIslandMap:true},'',island.hash); renderRoute();
  });
}
star.addEventListener('click',openLetter);
wish.addEventListener('input',()=>{
  pendingWishId=null; status.textContent=''; clearTimeout(draftTimer); draftTimer=setTimeout(rememberDraft,300);
});
wishTitle.addEventListener('input',()=>{
  pendingWishId=null; status.textContent=''; clearTimeout(draftTimer); draftTimer=setTimeout(rememberDraft,300);
});
peek.querySelector('.peek-close').addEventListener('click',()=>dismissPeek(true));
peek.querySelector('.open-memory').addEventListener('click',openMemory);
document.querySelector('.close-memory').addEventListener('click',closeMemory);
page.addEventListener('pointerdown',event=>{
  if(phase==='idle' && !event.target.closest('.stored-star,.wish-peek')) dismissPeek();
});
window.addEventListener('resize',positionPeek);
room.addEventListener('scroll',positionPeek,{passive:true});
document.querySelector('.fold-paper').addEventListener('click',closeLetter);
letter.addEventListener('submit',saveWish);
document.querySelector('#saveWishBtn').addEventListener('click',saveWish);
closeButton.addEventListener('click',returnToMap);
page.addEventListener('cancel',event=>{
  event.preventDefault();
  if(phase==='reading') closeMemory();
  else if(!peek.hidden) dismissPeek(true);
  else if(phase==='writing') closeLetter(); else returnToMap();
});
window.addEventListener('beforeunload',rememberDraft);
window.addEventListener('hashchange',renderRoute);
window.addEventListener('popstate',renderRoute);
window.addEventListener('storage',event=>{
  if(event.key==='promisejar.session-event') location.reload();
});
document.querySelector('.account-logout').addEventListener('click',async()=>{
  rememberDraft();
  try { await account.logout(); } catch(error) { accountStatus.textContent=error.message; }
});
document.querySelector('.import-wishes').addEventListener('click',()=>document.querySelector('.import-file').click());
document.querySelector('.import-file').addEventListener('change',async event=>{
  const file=event.target.files?.[0]; if(!file) return;
  const button=document.querySelector('.import-wishes'); button.disabled=true;
  try {
    const count=await account.importFile(file,(done,total)=>accountStatus.textContent=`正在导入到 ${currentUser.nickname} 的账号：${done}/${total}`);
    accountStatus.textContent=`已将 ${count} 条愿望存入当前账号，重复导入不会增加星星。`;
  } catch(error) { accountStatus.textContent=error.message+' 可以重试，已成功的记录不会重复。'; }
  finally { button.disabled=false; event.target.value=''; }
});
async function bootAccountJar() {
  try {
    currentUser=await account.init();
    document.querySelector('.account-name').textContent=currentUser.nickname+' 的岁月航图';
    document.querySelector('.account-logout').disabled=false;
    document.querySelector('.import-wishes').disabled=false;
    appLoading.hidden=true;
    await renderRoute();
  } catch(error) {
    if(error.status===401) return;
    appLoading.hidden=true; document.querySelector('.map').inert=true;
    accountStatus.textContent=error.message+' 请刷新页面重试。';
  }
}

const extraWaveSources = ['assets/wave-2.webp','assets/wave-3.webp'].map(src=>{
  const image=new Image();
  image.src=src;
  return image;
});
const seaPaint = new Image();
seaPaint.src = 'assets/sea.webp';
const foamSources = [water, ...extraWaveSources];
let seaUnderpaint;
const foamPaints=[];

function prepareSurfPaints() {
  if(!seaUnderpaint && seaPaint.complete && seaPaint.naturalWidth) {
    seaUnderpaint=document.createElement('canvas');
    seaUnderpaint.width=1200;
    seaUnderpaint.height=780;
    const painter=seaUnderpaint.getContext('2d',{willReadFrequently:true});
    painter.drawImage(seaPaint,20,seaPaint.naturalHeight*.18,
      seaPaint.naturalWidth-40,seaPaint.naturalHeight*.79,0,0,1200,780);
    const pixels=painter.getImageData(0,0,1200,780);
    for(let i=0;i<pixels.data.length;i+=4) {
      const light=(pixels.data[i]+pixels.data[i+1]+pixels.data[i+2])/765;
      // Reserve the bright foam for the breakers that actually form and dissolve.
      pixels.data[i]=28+light*75;
      pixels.data[i+1]=66+light*90;
      pixels.data[i+2]=60+light*77;
    }
    painter.putImageData(pixels,0,0);
  }
  if(!foamPaints.length && foamSources.every(image=>image.complete&&image.naturalWidth)) {
    for(const image of foamSources) {
      const paint=document.createElement('canvas');
      paint.width=900;
      paint.height=Math.round(900*image.naturalHeight/image.naturalWidth);
      const painter=paint.getContext('2d',{willReadFrequently:true});
      painter.drawImage(image,0,0,paint.width,paint.height);
      const pixels=painter.getImageData(0,0,paint.width,paint.height);
      for(let i=0;i<pixels.data.length;i+=4) {
        const r=pixels.data[i],g=pixels.data[i+1],b=pixels.data[i+2];
        const brightness=(r+g+b)/3;
        const foam=Math.max(0,Math.min(1,(brightness-134)/76));
        const warmth=Math.max(0,Math.min(1,(r-b+10)/33));
        pixels.data[i+3]*=foam*warmth;
      }
      painter.putImageData(pixels,0,0);
      foamPaints.push(paint);
    }
  }
}
function randomWave(seed) {
  const value=Math.sin(seed*127.1+311.7)*43758.5453;
  return value-Math.floor(value);
}
function drawRenewingBreaker(index,width,height,time) {
  const period=2.7+randomWave(index+6)*1.6;
  const elapsed=time+randomWave(index+12)*period;
  const generation=Math.floor(elapsed/period);
  const age=(elapsed%period)/period;
  const seed=index*47+generation*113;
  const paint=foamPaints[(index+generation)%foamPaints.length];
  const born=Math.min(1,age/.22);
  const dispersed=Math.max(0,Math.min(1,(1-age)/.44));
  const opacity=born*dispersed*.82;
  if(opacity<=0) return;
  // New waves appear behind the previous generation, surge forward, then disperse.
  const travel=age*(130+randomWave(seed+1)*90);
  const x=randomWave(seed+2)*(width+240)-120+travel*.707;
  const y=randomWave(seed+3)*(height+180)-40-travel*.707;
  const sheetWidth=(280+randomWave(seed+4)*270)*Math.max(.65,Math.min(width/1200,1.2));
  const sheetHeight=sheetWidth*(.24+randomWave(seed+5)*.12);
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(Math.PI/4+(randomWave(seed+7)-.5)*.22);
  if(seed%2===0) ctx.scale(-1,1);
  const strips=24;
  function ridge(u) {
    return Math.sin(u*7+seed*.7-age*2.2)*sheetHeight*.045
      +Math.sin(u*14+seed*.5-age)*sheetHeight*.014;
  }
  for(let strip=0;strip<strips;strip++) {
    const u=strip/strips,v=(strip+1)/strips;
    const breakTime=.61+randomWave(seed+strip*3)*.38;
    const remaining=Math.max(0,Math.min(1,(breakTime-age)/.2));
    ctx.globalAlpha=opacity*remaining;
    ctx.save();
    ctx.transform(sheetWidth/strips,ridge(v)-ridge(u),0,sheetHeight,
      -sheetWidth/2+u*sheetWidth,-sheetHeight/2+ridge(u));
    ctx.drawImage(paint,u*paint.width,0,paint.width/strips,paint.height,0,0,1.004,1);
    ctx.restore();
  }
  // Spray separates from the dissolving crest, with each fleck fading on its own.
  for(let fleck=0;fleck<8;fleck++) {
    const life=Math.max(0,Math.min(1,(age-.18)/.7));
    const alpha=Math.sin(life*Math.PI)*opacity*.65;
    ctx.fillStyle='rgba(250,240,210,'+alpha+')';
    ctx.globalAlpha=1;
    ctx.beginPath();
    ctx.ellipse((randomWave(seed+fleck+19)-.5)*sheetWidth+life*12,
      -sheetHeight*.25-life*(18+randomWave(seed+fleck)*30),
      1+life*2,1+life,seed,0,Math.PI*2);
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha=1;
}
function drawSea(progress,seconds) {
  const width=innerWidth,height=innerHeight;
  const ratio=Math.min(devicePixelRatio||1,1.4);
  if(canvas.width!==Math.round(width*ratio)||canvas.height!==Math.round(height*ratio)) {
    canvas.width=Math.round(width*ratio);
    canvas.height=Math.round(height*ratio);
  }
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.clearRect(0,0,width,height);
  if(progress<=0) return;
  prepareSurfPaints();
  const front=-180+(width+height+360)*progress;
  const edge=(y,offset=0)=>front-height+y+offset
    +Math.sin(y*.008-seconds*1.2)*24
    +Math.sin(y*.026+seconds*2)*8;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-300,-80);
  ctx.lineTo(edge(-80),-80);
  for(let y=-76;y<=height+80;y+=4) ctx.lineTo(edge(y),y);
  ctx.lineTo(-300,height+80);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle='#31594e';
  ctx.fillRect(0,0,width,height);
  // Gentle current in the painted water, under the independently renewed foam.
  if(seaUnderpaint) {
    const strips=44;
    for(let strip=0;strip<strips;strip++) {
      const u=strip/strips,v=(strip+1)/strips;
      const bend=p=>Math.sin(p*12-seconds*.8)*9+Math.sin(p*24+seconds*.65)*3;
      ctx.save();
      ctx.transform((width+40)/strips,bend(v)-bend(u),0,height+50,
        -20+u*(width+40),-25+bend(u));
      ctx.drawImage(seaUnderpaint,u*seaUnderpaint.width,0,
        seaUnderpaint.width/strips,seaUnderpaint.height,0,0,1.004,1);
      ctx.restore();
    }
  }
  const depth=ctx.createLinearGradient(0,height,width,0);
  depth.addColorStop(0,'rgba(9,40,37,.28)');
  depth.addColorStop(.34,'rgba(47,90,77,.10)');
  depth.addColorStop(.66,'rgba(98,141,119,.10)');
  depth.addColorStop(1,'rgba(181,200,171,.20)');
  ctx.fillStyle=depth;
  ctx.fillRect(0,0,width,height);

  // Very soft moving color pools keep the painted sea dreamy while preserving its teal ink.
  ctx.save();
  ctx.globalCompositeOperation='soft-light';
  const driftX=Math.sin(seconds*.18)*width*.055;
  const driftY=Math.cos(seconds*.15)*height*.045;
  const pools=[
    [width*.18+driftX,height*.78+driftY,width*.58,'rgba(41,125,133,.23)'],
    [width*.63-driftX,height*.30-driftY,width*.48,'rgba(88,102,170,.15)'],
    [width*.88+driftX,height*.72,width*.42,'rgba(202,165,96,.16)'],
    [width*.40-driftX,height*.10+driftY,width*.34,'rgba(164,126,181,.10)']
  ];
  for(const [x,y,r,color] of pools) {
    const glow=ctx.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,color);
    glow.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=glow;
    ctx.fillRect(0,0,width,height);
  }
  ctx.restore();
  if(foamPaints.length) {
    for(let wave=0;wave<26;wave++) drawRenewingBreaker(wave,width,height,seconds);
  }
  // At the shoreline, each ribbon breaks and thins instead of remaining a fixed rim.
  for(let ribbon=0;ribbon<6;ribbon++) {
    ctx.beginPath();
    for(let y=-80;y<=height+80;y+=4) {
      const x=edge(y,-ribbon*8)+Math.sin(y*.065-seconds*3+ribbon)*2;
      if(y===-80) ctx.moveTo(x,y); else ctx.lineTo(x,y);
    }
    ctx.setLineDash(ribbon<2?[]:[16+ribbon*3,7+ribbon*4]);
    ctx.lineDashOffset=-seconds*(12+ribbon*5);
    ctx.strokeStyle=ribbon<2?'rgba(249,240,215,.83)':'rgba(233,237,212,.43)';
    ctx.lineWidth=ribbon===0?7:ribbon===1?3:1.5;
    ctx.stroke();
  }
  ctx.restore();
}

function beginTide() {
  const current = ++routeVersion;
  cancelAnimationFrame(animationId);
  clearTimeout(letterFocusTimer);
  room.hidden = true;
  room.inert = true;
  room.classList.remove('writing');
  letterWrap.hidden = true;
  closeButton.hidden = true;
  canvas.hidden = false;
  page.setAttribute('aria-busy','true');
  if(!page.open) page.showModal();
  const duration = reduceMotion.matches ? 500 : 7600;
  let started;
  let revealed = false;
  function frame(now) {
    if(current !== routeVersion || !page.open) return;
    started ??= now;
    const elapsed = (now-started)/duration;
    if(elapsed >= .48 && !revealed) { revealRoom(); revealed=true; }
    const phase = elapsed < .48 ? Math.min(elapsed/.43,1) : Math.max(0,1-(elapsed-.52)/.48);
    const eased = phase*phase*(3-2*phase);
    drawSea(eased, (now-started)/1000);
    if(elapsed < 1) { animationId=requestAnimationFrame(frame); return; }
    canvas.hidden=true;
    room.inert=false;
    page.removeAttribute('aria-busy');
    closeButton.hidden=false;
    star.focus({preventScroll:true});
  }
  animationId=requestAnimationFrame(frame);
}


bootAccountJar();
