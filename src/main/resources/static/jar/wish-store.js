/* One atomic document per era. The original legacy keys are retained. */
globalThis.PromiseJarData = (() => {
  const eras = ['10s', '20s', '30s', '40s', '50s'];
  function key(era) {
    if (!eras.includes(era)) throw new Error('Unknown era');
    return 'promisejar.v2.year.' + era;
  }
  function titleFor(record) {
    if (typeof record.title === 'string' && record.title.trim()) return record.title.trim();
    const text = typeof record.text === 'string' ? record.text.trim().split(/\r?\n/)[0] : '';
    const chars = Array.from(text);
    return chars.length ? chars.slice(0,24).join('') + (chars.length > 24 ? '…' : '') : '旧时的愿望';
  }
  function load(storage, era) {
    const raw = storage.getItem(key(era));
    if (raw !== null) {
      const data = JSON.parse(raw);
      if (data.version !== 2 || !Array.isArray(data.wishes) || typeof data.draft !== 'string') {
        throw new Error('Invalid wish archive');
      }
      return {...data, draftTitle: data.draftTitle || '', draftPartnerForm:data.draftPartnerForm?.version === 1 ? data.draftPartnerForm : null, wishes: data.wishes.map(w => ({...w,title:titleFor(w)}))};
    }
    const latest = storage.getItem('promisejar.wish.' + era) || '';
    const count = Math.max(0, Math.floor(Number(storage.getItem('promisejar.stars.' + era)) || 0));
    // Older code overwrote each letter. Preserve its count without inventing lost text.
    const wishes = Array.from({length: count}, (_, i) => ({
      id: 'legacy-' + era + '-' + i,
      text: i === count - 1 ? latest : null,
      createdAt: null,
      legacy: true
    }));
    return {version: 2, wishes: wishes.map(w=>({...w,title:titleFor(w)})), draft: count ? '' : latest, draftTitle:''};
  }
  function write(storage, era, data) {
    storage.setItem(key(era), JSON.stringify(data));
  }
  function append(storage, era, text, id, createdAt, title = '', partner = null) {
    if (!text.trim()) throw new Error('Empty wish');
    const data = load(storage, era);
    if (data.wishes.some(w => w.id === id)) return data;
    const next = {...data, draft: '', draftTitle:'', draftPartner:null, draftPartnerForm:null, wishes: [...data.wishes, {id, text, createdAt,title:titleFor({title,text}),partner}]};
    write(storage, era, next);
    return next;
  }
  function seed(i) {
    const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return v - Math.floor(v);
  }
  function wall(y) {
    const points = [[.24,.34],[.34,.27],[.46,.17],[.63,.12],[.76,.16],[.86,.28]];
    for (let i = 1; i < points.length; i++) {
      if (y <= points[i][0]) {
        const [ay, ax] = points[i-1], [by, bx] = points[i];
        return ax + (bx-ax) * Math.max(0,(y-ay)/(by-ay));
      }
    }
    return .28;
  }
  function layout(count) {
    // Deterministic gravity/contact settling; positions survive revisits and resizing.
    const size = Math.min(.145, .68 / Math.sqrt(Math.max(20, count)));
    const radius = size * .37;
    const pile = [];
    for (let i = 0; i < count; i++) {
      const p = {x: .5 + (seed(i+1)-.5)*.16, y: .24, size, angle: seed(i+44)*110-55};
      let vx = (seed(i+8)-.5)*.002, vy = 0;
      for (let step = 0; step < 500; step++) {
        vy = Math.min(vy + .00065, .016);
        p.x += vx; p.y += vy;
        const edge = wall(p.y) + radius;
        p.x = Math.max(edge, Math.min(1-edge, p.x));
        const floor = .848 - .19 * (p.x-.5)**2 - radius;
        if (p.y > floor) { p.y = floor; vy = 0; vx *= .65; }
        for (const q of pile) {
          let dx = p.x-q.x, dy = p.y-q.y;
          const min = radius*2.02, distance = Math.hypot(dx,dy);
          if (distance < min) {
            if (distance < .00001) { dx=.0001; dy=-.0001; }
            const d = Math.hypot(dx,dy);
            p.x = q.x + dx/d*min; p.y = q.y + dy/d*min;
            vx += dx/d*.00015; vy = Math.min(vy,.001);
          }
        }
        vx *= .96;
      }
      pile.push(p);
    }
    return pile;
  }
  return Object.freeze({load, write, append, layout, key, titleFor});
})();
