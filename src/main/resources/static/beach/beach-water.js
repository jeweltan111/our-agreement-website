/* The original painting stays still; only its painted sea pixels gently ripple. */
(() => {
  const canvas=document.querySelector('.shore-water');
  const host=document.querySelector('.shore-painting');
  const ambient=document.querySelector('.ambient-stars');
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const small=matchMedia('(max-width:640px)');
  const points=[[12,17],[21,12],[30,19],[39,14],[48,25],[57,12],[66,18],[75,11],[86,19],[92,30],[18,40],[33,38],[46,43],[61,35],[79,39],[88,46]];
  for(const [i,p] of points.entries()){
    const dot=document.createElement('i');dot.className='ambient-star';
    dot.style.cssText=`left:${p[0]}%;top:${p[1]}%;--duration:${5+(i%5)*1.1}s;--delay:-${i*.73}s`;
    ambient.append(dot);
  }
  const context=canvas?.getContext('2d');
  if(!context){globalThis.PromiseJarSea=Object.freeze({setCovered(){}});return;}
  const base=document.createElement('canvas'),mask=document.createElement('canvas');
  const baseContext=base.getContext('2d',{alpha:false}),maskContext=mask.getContext('2d');
  const painting=new Image();
  let covered=false,loaded=false,frame=0,lastDraw=0,lastTick=0,elapsed=0;
  let width=0,height=0,dpr=1,seaTop=0,seaBottom=0;
  function stop(){if(frame)cancelAnimationFrame(frame);frame=0;lastTick=0;}
  function active(){return loaded&&!covered&&!document.hidden&&!reduced.matches;}
  function schedule(){
    canvas.dataset.motion=reduced.matches?'still':covered||document.hidden?'paused':'active';
    if(!active()){stop();if(reduced.matches)context.clearRect(0,0,width,height);return;}
    if(!frame)frame=requestAnimationFrame(draw);
  }
  function resize(){
    if(!loaded)return;
    dpr=Math.min(devicePixelRatio||1,1.25);
    width=Math.max(1,Math.round(host.clientWidth*dpr));height=Math.max(1,Math.round(host.clientHeight*dpr));
    for(const item of [canvas,base,mask]){item.width=width;item.height=height;}
    const scale=Math.max(width/painting.naturalWidth,height/painting.naturalHeight);
    const imageWidth=painting.naturalWidth*scale,imageHeight=painting.naturalHeight*scale;
    const left=(width-imageWidth)*(small.matches ? .52 : .5),top=(height-imageHeight)/2;
    baseContext.drawImage(painting,left,top,imageWidth,imageHeight);
    const coast=[[0,.575],[1,.575],[1,.605],[.93,.625],[.83,.665],[.72,.71],[.6,.755],[.45,.79],[.29,.82],[.13,.84],[0,.845]];
    maskContext.clearRect(0,0,width,height);maskContext.save();maskContext.filter=`blur(${5*dpr}px)`;
    maskContext.beginPath();coast.forEach(([x,y],i)=>maskContext[i?'lineTo':'moveTo'](left+x*imageWidth,top+y*imageHeight));
    maskContext.closePath();maskContext.fillStyle='#fff';maskContext.fill();maskContext.restore();
    seaTop=Math.max(0,Math.floor(top+imageHeight*.568));seaBottom=Math.min(height,Math.ceil(top+imageHeight*.855));
    lastDraw=0;schedule();
  }
  function draw(now){
    frame=0;if(!active())return;
    if(now-lastDraw<(small.matches?1000/24:1000/30)){schedule();return;}
    elapsed+=lastTick?Math.min(now-lastTick,80)/1000:0;lastTick=now;lastDraw=now;
    context.clearRect(0,0,width,height);
    const band=Math.max(2,Math.round(dpr*2.2));
    for(let y=seaTop;y<seaBottom;y+=band){
      const depth=Math.max(0,Math.min(1,(y-seaTop)/Math.max(1,seaBottom-seaTop)));
      const strength=Math.sin(depth*Math.PI*.8)*dpr*1.22;
      const dy=Math.sin(y/(17*dpr)-elapsed*.75)*1.35*strength;
      const dx=(Math.sin(y/(34*dpr)-elapsed*.44)*1.8+Math.sin(elapsed*.28)*.45)*strength;
      const sy=Math.max(0,Math.min(height-band-1,y+dy));
      context.drawImage(base,0,sy,width,band+.6,dx-3*dpr,y,width+6*dpr,band+.6);
    }
    context.globalCompositeOperation='destination-in';context.drawImage(mask,0,0);context.globalCompositeOperation='source-over';
    if(!canvas.hasAttribute('data-ready'))canvas.setAttribute('data-ready','');
    schedule();
  }
  globalThis.PromiseJarSea=Object.freeze({setCovered(value){covered=!!value;schedule();}});
  const observer=new ResizeObserver(resize);observer.observe(host);
  painting.onload=()=>{loaded=true;resize();};
  painting.onerror=()=>{canvas.dataset.motion='still';stop();};
  painting.src=new URL('assets/night-beach-v1.png',document.currentScript.src).href;
  reduced.addEventListener('change',schedule);small.addEventListener('change',resize);
  document.addEventListener('visibilitychange',schedule);window.addEventListener('pagehide',stop);
  window.addEventListener('pageshow',schedule);
})();
