const page = document.querySelector('dialog');
const room = document.querySelector('.room');
const closeButton = page.querySelector('.close');
const star = document.querySelector('.star-hit');
const letterWrap = document.querySelector('.letter-wrap');
const letter = document.querySelector('.letter');
const wish = document.querySelector('#wish');
const wishPlace = document.querySelector('#wish-place');
const wishDate = document.querySelector('#wish-date');
const wishPlans = document.querySelector('.wish-plans');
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
const seaArrival = globalThis.PromiseJarArrival;
const data = globalThis.PromiseJarData;
const partners = globalThis.PromiseJarPartners;
const account = globalThis.PromiseJarAccount;
const beachParams=new URLSearchParams(location.search);
const beachEmbedded=beachParams.get('embed')==='beach' && window.parent!==window;
const beachToken=beachParams.get('viewToken')||'';
if(beachEmbedded)document.documentElement.dataset.beachEmbed='true';
function beachMessage(type,detail={}){if(beachEmbedded)parent.postMessage({type,token:beachToken,...detail},location.origin);}
const accountStatus = document.querySelector('.account-status');
const appLoading = document.querySelector('.app-loading');
let currentUser = null, archiveLoaded = false, loadVersion = 0, pendingWishId = null;
let lastIsland, letterFocusTimer, draftTimer;
let routeVersion = 0, islandKey = '', phase = 'idle';
let selectedWishId = null, recalledWishId = null;
let completionNode=null,completionRecord=null,completionTransferTimer;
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
  wishPlace.readOnly = wishDate.readOnly = next !== 'writing';
  wishTitle.readOnly = next !== 'writing';
  partners.setWriting(next === 'writing');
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
  seaArrival.stop();
  partners.cancelPending();
  controller.abort(); controller = new AbortController();
  clearTimeout(draftTimer); clearTimeout(letterFocusTimer);
  clearAnimations();
  clearTimeout(completionTransferTimer);completionNode=null;completionRecord=null;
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
  partners.display(document.querySelector('.peek-partner'),record);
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
  const completeButton=document.querySelector('.complete-wish');
  completeButton.hidden=record.status==='COMPLETED';completeButton.disabled=false;
  document.querySelector('.completion-status').textContent='';
  document.querySelector('#memory-title').textContent = data.titleFor(record);
  document.querySelector('.memory-era').textContent = 'MY '+islandKey+' · A WISH REMEMBERED';
  displayTime(document.querySelector('.memory-time'),record.createdAt);
  partners.display(document.querySelector('.memory-partner'),record);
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
  const draft = {text:wish.value,title:wishTitle.value,requestId:pendingWishId,location:wishPlace.value,promiseDate:wishDate.value,partner:partners.get(),partnerForm:partners.getDraft()};
  drafts.set(islandKey,draft);
  try {
    account.writeDraft(islandKey,draft);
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
  if(!partners.canSave()) return;
  if(!wish.value.trim()) { status.textContent='先写下一点愿望，再把它珍藏起来。'; wish.focus(); return; }
  clearTimeout(draftTimer);
  const text = wish.value;
  const signal = controller.signal;
  pendingWishId ||= crypto.randomUUID();
  rememberDraft();
  setPhase('saving'); status.textContent='正在保存到你的账号……';
  try {
    const record = await account.save(islandKey,data.titleFor({title:wishTitle.value,text}),text,pendingWishId,signal,undefined,partners.get()?.id ?? null, {location:wishPlace.value.trim(), promiseDate:wishDate.value});
    if(signal.aborted) return;
    archive = {...archive,wishes:[...archive.wishes.filter(w=>w.id!==record.id),record],draft:'',draftTitle:'',location:'',promiseDate:'',draftPartner:null,draftPartnerForm:null};
    account.clearDraft(islandKey); pendingWishId=null;beachMessage('promisejar:saved');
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
    letterWrap.hidden=true; wish.value=''; wishTitle.value=''; wishPlace.value=''; wishDate.value=''; wishPlans.open=false; partners.restore(null); room.classList.remove('writing');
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
      storedStars.replaceChildren(); room.hidden=false; room.inert=false; seaArrival.stop();
      if(!page.open) page.showModal();
      revealRoom(); setPhase('load-error'); counter.textContent='愿望尚未读取'; hint.textContent=error.message+' 请返回地图后重试。'; closeButton.hidden=false;
      return;
    }
    if(signal.aborted||version!==loadVersion) return;
    archiveLoaded=true; appLoading.hidden=true;
    wish.value=drafts.get(next)?.text ?? archive.draft;
    wishPlace.value=drafts.get(next)?.location ?? archive.location ?? '';
    wishDate.value=drafts.get(next)?.promiseDate ?? archive.promiseDate ?? '';
    wishPlans.open=Boolean(wishPlace.value || wishDate.value);
    wishTitle.value=drafts.get(next)?.title ?? archive.draftTitle ?? '';
    partners.restore(drafts.get(next)?.partner ?? archive.draftPartner ?? null,drafts.get(next)?.partnerForm ?? archive.draftPartnerForm ?? null);
    pendingWishId=drafts.get(next)?.requestId ?? archive.requestId ?? null;
    setPhase('idle');
    renderStoredStars(); hint.textContent='轻触星光，把愿望写成一封信';
    beginTide(); return;
  }
  rememberDraft(); resetFlow(); islandKey=''; archiveLoaded=false; ++loadVersion; appLoading.hidden=true;
  ++routeVersion; seaArrival.stop();
  if(page.open) { page.close(); lastIsland?.focus({preventScroll:true}); }
  if(beachEmbedded){document.documentElement.dataset.beachView='map';beachMessage('promisejar:view',{view:'map'});}
}
function returnToMap() {
  if(phase==='completing'||phase==='gratitude')return;
  if(beachEmbedded){rememberDraft();beachMessage('promisejar:return');return;}
  rememberDraft();location.assign('/beach/');
}
for(const island of islands) {
  island.addEventListener('click',event=>{
    if(event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if(beachEmbedded)history.replaceState({fromIslandMap:true},'',island.hash);
    else history.pushState({fromIslandMap:true},'',island.hash);
    renderRoute();
  });
}
window.addEventListener('wish-partner-change',()=>{ pendingWishId=null; rememberDraft(); });
window.addEventListener('wish-partner-draft-change',()=>{ clearTimeout(draftTimer); draftTimer=setTimeout(rememberDraft,300); });
star.addEventListener('click',openLetter);
for (const field of [wish, wishTitle, wishPlace, wishDate]) field.addEventListener('input',()=>{
  pendingWishId=null; status.textContent=''; clearTimeout(draftTimer); draftTimer=setTimeout(rememberDraft,300);
});
peek.querySelector('.peek-close').addEventListener('click',()=>dismissPeek(true));
peek.querySelector('.open-memory').addEventListener('click',openMemory);
document.querySelector('.close-memory').addEventListener('click',closeMemory);
function finishCompletedWish(){
  if(!completionRecord)return;
  clearTimeout(completionTransferTimer);
  archive={...archive,wishes:archive.wishes.filter(record=>record.id!==completionRecord.id)};
  completionNode?.remove();completionNode=null;completionRecord=null;renderStoredStars();
}
function recoverCompletedWish(){
  const id=completionRecord?.id;
  finishCompletedWish();memoryWrap.hidden=true;room.classList.remove('recalling');
  jarArt.classList.remove('cork-open');setPhase('idle');
  hint.textContent='愿望已实现。返回海滩后，在星空中回顾它。';
  if(id)beachMessage('promisejar:completion-recovered',{id});
}
document.querySelector('.complete-wish').addEventListener('click',async()=>{
  if(phase!=='reading'||!recalledWishId)return;
  const id=recalledWishId,button=document.querySelector('.complete-wish'),output=document.querySelector('.completion-status');
  const signal=controller.signal;
  setPhase('gratitude');button.disabled=true;
  try{
    const completed=await WishGratitude.open(id,{signal});
    if(signal.aborted)return;
    if(!completed){setPhase('reading');button.disabled=false;return;}
    setPhase('completing');output.textContent='正在珍藏这个实现的愿望……';
    completionRecord=await account.get(id,signal);
    if(signal.aborted)return;
    beachMessage('promisejar:completion-start',{id});
    memoryWrap.classList.add('closing');await pause(350,signal);
    memoryWrap.hidden=true;memoryWrap.classList.remove('closing');room.classList.remove('recalling');
    hint.textContent='愿望实现了，让这颗星星飞向夜空。';
    jarArt.classList.add('cork-open');await pause(1580,signal);
    const source=savedStar(id),index=archive.wishes.findIndex(record=>record.id===id);
    const p=data.layout(archive.wishes.length)[index]||{x:.5,y:.65,size:.14,angle:0};
    completionNode=document.createElement('div');completionNode.className='returning-star completion-star';
    completionNode.dataset.wishId=id;
    completionNode.setAttribute('aria-hidden','true');
    completionNode.style.cssText=`left:${p.x*100}%;top:${p.y*100}%;width:${p.size*100}%;height:${p.size*100}%;`;
    starImages(completionNode);jarArt.append(completionNode);if(source)source.style.visibility='hidden';
    await motion(completionNode,[
      {left:p.x*100+'%',top:p.y*100+'%',transform:`translate(-50%,-50%) rotate(${p.angle}deg)`,opacity:.84},
      {left:'50%',top:'18%',transform:'translate(-50%,-50%) rotate(-12deg)',opacity:.95,offset:.72},
      {left:'80%',top:'8%',transform:'translate(-50%,-50%) rotate(0deg)',opacity:1}
    ],{duration:1150,easing:'cubic-bezier(.3,.1,.4,1)'},signal);
    completionNode.classList.add('out-of-glass');
    const box=completionNode.getBoundingClientRect();
    const point={x:box.left+box.width/2,y:box.top+box.height/2,size:box.width};
    if(beachEmbedded){
      beachMessage('promisejar:star-transfer',{id,star:point});
      completionTransferTimer=setTimeout(()=>{if(completionRecord)recoverCompletedWish();},6500);
    }else{
      try{sessionStorage.setItem(`promisejar.account.${currentUser.id}.completed-flight.${id}`,JSON.stringify({x:point.x/innerWidth,y:point.y/innerHeight,size:point.size,at:Date.now()}));}catch{}
      location.assign('/beach/?completed='+encodeURIComponent(id));
    }
  }catch(error){
    if(error.name==='AbortError'||error.status===401)return;
    if(completionRecord)recoverCompletedWish();
    else{output.textContent=error.message;setPhase('reading');button.disabled=false;}
  }
});
window.addEventListener('message',event=>{
  if(!beachEmbedded||event.origin!==location.origin||event.source!==parent||event.data?.token!==beachToken)return;
  if(event.data.type==='promisejar:request-return')returnToMap();
  else if(event.data.type==='promisejar:star-received'&&event.data.id===completionRecord?.id)finishCompletedWish();
  else if(event.data.type==='promisejar:transfer-failed'&&event.data.id===completionRecord?.id)recoverCompletedWish();
});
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
    if(beachEmbedded)beachMessage('promisejar:ready',{view:page.open?'jar':'map'});
  } catch(error) {
    if(error.status===401) return;
    appLoading.hidden=true; document.querySelector('.map').inert=true;
    accountStatus.textContent=error.message+' 请刷新页面重试。';
  }
}

function beginTide() {
  if(beachEmbedded){document.documentElement.dataset.beachView='jar';beachMessage('promisejar:view',{view:'jar',era:islandKey});}
  const current = ++routeVersion;
  clearTimeout(letterFocusTimer);
  room.hidden = true;
  room.inert = true;
  room.classList.remove('writing');
  letterWrap.hidden = true;
  closeButton.hidden = true;
  page.setAttribute('aria-busy','true');
  if(!page.open) page.showModal();
  seaArrival.play({
    era:islandKey,
    signal:controller.signal,
    onReveal() {
      if(current === routeVersion && page.open) revealRoom();
    },
    onComplete() {
      if(current !== routeVersion || !page.open) return;
      room.inert = false;
      page.removeAttribute('aria-busy');
      closeButton.hidden = false;
      star.focus({preventScroll:true});
    }
  });
}

bootAccountJar();
