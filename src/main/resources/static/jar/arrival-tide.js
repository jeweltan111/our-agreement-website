/* Opening-page water dynamics inside the original cover-and-recede transition. No opening-page layout. */
globalThis.PromiseJarArrival = (() => {
    const stage = document.querySelector('.arrival-scene');
    const output = stage.querySelector('.surf');
    const outputContext = output.getContext('2d');
    const surface = document.createElement('canvas');
    const surfaceContext = surface.getContext('2d', {alpha:false});
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const seaSource = new Image();
    let shore = null;
    const interval = 3.15, tau = Math.PI * 2;
    let frame, startTime = 0, lastPaint = -Infinity, active = false;
    let version = 0, revealed = false, detachAbort = null, callbacks = {};
    const clamp = (value,min=0,max=1) => Math.min(max,Math.max(min,value));
    function smooth(start,end,value) {
        const p=clamp((value-start)/(end-start));
        return p*p*(3-2*p);
    }
    // Affine-map one texture triangle to its projected 3D face.
    function drawFace(target, art, texture, points) {
        const [[u0, v0], [u1, v1], [u2, v2]] = texture;
        const [[x0, y0], [x1, y1], [x2, y2]] = points;
        const du1 = u1 - u0, du2 = u2 - u0, dv1 = v1 - v0, dv2 = v2 - v0;
        const area = du1 * dv2 - du2 * dv1;
        const a = ((x1 - x0) * dv2 - (x2 - x0) * dv1) / area;
        const b = ((y1 - y0) * dv2 - (y2 - y0) * dv1) / area;
        const c = (du1 * (x2 - x0) - du2 * (x1 - x0)) / area;
        const d = (du1 * (y2 - y0) - du2 * (y1 - y0)) / area;
        const centerX = (x0 + x1 + x2) / 3;
        const centerY = (y0 + y1 + y2) / 3;
        target.save();
        target.beginPath();
        points.forEach(([x, y], index) => {
            const expansion = 1 / Math.max(1, Math.hypot(x - centerX, y - centerY));
            const px = x + (x - centerX) * expansion;
            const py = y + (y - centerY) * expansion;
            if (index === 0) target.moveTo(px, py);
            else target.lineTo(px, py);
        });
        target.closePath();
        target.clip();
        target.setTransform(a, b, c, d, x0 - a * u0 - c * v0, y0 - b * u0 - d * v0);
        const left = Math.max(0, Math.floor(Math.min(u0, u1, u2)) - 2);
        const top = Math.max(0, Math.floor(Math.min(v0, v1, v2)) - 2);
        const right = Math.min(art.width, Math.ceil(Math.max(u0, u1, u2)) + 2);
        const bottom = Math.min(art.height, Math.ceil(Math.max(v0, v1, v2)) + 2);
        target.drawImage(art, left, top, right - left, bottom - top, left, top, right - left, bottom - top);
        target.restore();
    }

    // Keep the approved artwork's orientation and carry its paint northeast.
    function paintWaterSurface(time, width, height) {
        if (!surfaceContext) return;
        if (surface.width !== width || surface.height !== height) {
            surface.width = width; surface.height = height;
        }
        const padding = Math.max(width, height) * .14;
        const scale = Math.max((width + padding * 2) / shore.width,
            (height + padding * 2) / shore.height);
        const imageWidth = shore.width * scale, imageHeight = shore.height * scale;
        const left = (width - imageWidth) / 2, top = (height - imageHeight) / 2;
        const shortSide = Math.min(width, height);
        const cellSize = Math.max(width, height) / 30;
        const columns = Math.max(12, Math.ceil(width / cellSize));
        const rows = Math.max(12, Math.ceil(height / cellSize));
        const flowTime = clamp(time - interval, 0, 7.6);
        const drift = flowTime * shortSide * .020;
        const longPhase = time * tau / interval;
        const vertices = [];
        for (let row = 0; row <= rows; row++) {
            const y = height * row / rows;
            const band = [];
            for (let col = 0; col <= columns; col++) {
                const x = width * col / columns;
                const u = (x - y) * Math.SQRT1_2 / shortSide;
                const v = (x + y) * Math.SQRT1_2 / shortSide;
                const swell = longPhase - u * 22 + .58 * Math.sin(v * 8.6);
                const chop = time * 3.22 - u * 44 + .34 * Math.sin(v * 21);
                const fold = Math.sin(swell) * .014 + Math.sin(chop) * .003
                    + Math.sin(time * 1.47 - u * 15 + Math.sin(v * 9)) * .003;
                const edgeX = smooth(0, width * .12, Math.min(x, width - x));
                const edgeY = smooth(0, height * .08, Math.min(y, height - y));
                const travel = (drift + fold * shortSide * edgeX * edgeY) * Math.SQRT1_2;
                band.push({
                    uv: [(x - left - travel) / scale, (y - top + travel) / scale],
                    point: [x, y]
                });
            }
            vertices.push(band);
        }
        for (let row = 0; row < rows; row++) {
            const near = vertices[row], far = vertices[row + 1];
            for (let col = 0; col < columns; col++) {
                const a = near[col], b = near[col + 1], c = far[col], d = far[col + 1];
                drawFace(surfaceContext, shore, [a.uv, b.uv, c.uv], [a.point, b.point, c.point]);
                drawFace(surfaceContext, shore, [b.uv, d.uv, c.uv], [b.point, d.point, c.point]);
            }
        }
        surface.setAttribute('data-ready', '');
    }

    function paintSea(time) {
        if (!surfaceContext || !shore?.width || time - lastPaint < .033) return;
        lastPaint = time;
        const surfaceRatio = Math.min(1, 1080 / Math.max(innerWidth, innerHeight));
        paintWaterSurface(time, Math.max(1, Math.round(innerWidth * surfaceRatio)),
            Math.max(1, Math.round(innerHeight * surfaceRatio)));
    }


    function prepareSea() {
        // Use the exact approved PNG, with its original colors and orientation.
        shore=seaSource; schedule();
    }
    function drawWipe(coverage,seconds,leaving=false) {
        if (!outputContext) return;
        const width=innerWidth,height=innerHeight,ratio=Math.min(devicePixelRatio||1,1.4);
        if(output.width!==Math.round(width*ratio)||output.height!==Math.round(height*ratio)) {
            output.width=Math.round(width*ratio); output.height=Math.round(height*ratio);
        }
        const target=outputContext;
        target.setTransform(ratio,0,0,ratio,0,0);
        target.clearRect(0,0,width,height);
        if(coverage<=0) return;
        paintSea(seconds+interval);
        // Both edges travel from bottom left to top right. The trailing edge
        // reveals the jar behind the water instead of reversing the incoming wave.
        const travel=leaving ? 1-coverage : coverage;
        const front=-180+(width+height+360)*travel;
        const edge=y=>front-height+y+Math.sin(y*.008-seconds*1.2)*24+Math.sin(y*.026+seconds*2)*8;
        const outerX=leaving ? width+300 : -300;
        target.save();
        target.beginPath(); target.moveTo(outerX,-80); target.lineTo(edge(-80),-80);
        for(let y=-76;y<=height+80;y+=4) target.lineTo(edge(y),y);
        target.lineTo(outerX,height+80); target.closePath(); target.clip();
        target.fillStyle='#31594e'; target.fillRect(0,0,width,height);
        if(surface.hasAttribute('data-ready')) target.drawImage(surface,0,0,width,height);
        target.beginPath();
        for(let y=-80;y<=height+80;y+=4) {
            if(y===-80) target.moveTo(edge(y),y); else target.lineTo(edge(y),y);
        }
        target.strokeStyle='rgba(249,240,215,.78)'; target.lineWidth=6; target.stroke();
        target.restore();
    }
    function reveal() {
        if(revealed) return;
        revealed=true; callbacks.onReveal?.();
    }
    function stop() {
        ++version; active=false;
        if(frame!==undefined) cancelAnimationFrame(frame);
        frame=undefined; detachAbort?.(); detachAbort=null;
        stage.hidden=true; stage.removeAttribute('data-active'); callbacks={};
    }
    function complete() {
        if(!active) return;
        reveal();
        const finish=callbacks.onComplete;
        stop(); finish?.();
    }
    function schedule() {
        if(!active||frame!==undefined) return;
        const current=version;
        frame=requestAnimationFrame(now=>tick(now,current));
    }
    function tick(now,current) {
        frame=undefined;
        if(!active||current!==version||document.hidden) return;
        const seconds=Math.max(0,(now-startTime)/1000);
        const duration=reducedMotion.matches ? .5 : 7.6;
        const elapsed=seconds/duration;
        if(elapsed>=.48) reveal();
        const progress=elapsed<.48 ? Math.min(elapsed/.43,1) : Math.max(0,1-(elapsed-.52)/.48);
        const coverage=progress*progress*(3-2*progress);
        stage.dataset.phase=elapsed<.43?'covering':elapsed<.52?'covered':'receding';
        drawWipe(coverage,seconds,elapsed>=.52);
        if(elapsed>=1) { complete(); return; }
        schedule();
    }
    function play({signal,onReveal,onComplete}) {
        stop();
        if(signal?.aborted) return;
        active=true; revealed=false; callbacks={onReveal,onComplete};
        startTime=performance.now(); lastPaint=-Infinity;
        surface.removeAttribute('data-ready');
        stage.hidden=false; stage.setAttribute('data-active',''); stage.dataset.phase='covering';
        if(signal) {
            const abort=()=>stop();
            signal.addEventListener('abort',abort,{once:true});
            detachAbort=()=>signal.removeEventListener('abort',abort);
        }
        schedule();
    }
    reducedMotion.addEventListener('change',()=>{if(active&&reducedMotion.matches) complete();});
    document.addEventListener('visibilitychange',schedule);
    seaSource.onload=prepareSea;
    seaSource.src='assets/sea-northeast-v2.png';
    return Object.freeze({play,stop});
})();
