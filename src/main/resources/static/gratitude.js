/* The same persisted letter is opened from the jar, address book views and night sky. */
const WishGratitude = (() => {
  let active = false;

  async function open(id, {readOnly = false, signal} = {}) {
    if (active || signal?.aborted) return false;
    active = true;
    const url = '/api/promises/' + encodeURIComponent(id) + '/gratitude';
    const dialog = document.createElement('dialog');
    dialog.className = 'gratitude-paper';
    dialog.setAttribute('aria-labelledby', 'gratitude-heading');
    dialog.innerHTML = `<div class="gratitude-scroll"><header><div><small class="thanks-wish"></small><h2 id="gratitude-heading">愿望实现时的感谢信</h2></div>
      <button type="button" class="thanks-close" aria-label="收起感谢信" autofocus>收起</button></header>
      <section class="thanks-entries"></section>
      <form hidden><label>我想说的话<textarea maxlength="3000" rows="4" placeholder="愿望实现的那一天，谢谢你……"></textarea></label>
        <div class="thanks-own-photos"></div>
        <label class="thanks-upload">附上照片<input type="file" accept="image/jpeg,image/png" multiple></label>
        <small>每人最多 4 张 JPG 或 PNG，每张最多 4 MB。</small>
        <div class="thanks-actions"><button type="submit" value="draft">保存草稿</button>
        <button type="submit" value="sign">签名确认</button></div>
      </form><p class="thanks-status" role="status" aria-live="polite">正在展开感谢信…</p></div>`;
    document.body.append(dialog);
    const form = dialog.querySelector('form'), message = form.querySelector('textarea');
    const upload = form.querySelector('input'), ownGallery = form.querySelector('.thanks-own-photos');
    const entries = dialog.querySelector('.thanks-entries'), status = dialog.querySelector('.thanks-status');
    const close = dialog.querySelector('.thanks-close'), signButton = form.querySelector('[value="sign"]');
    const lifetime = new AbortController(), removed = new Set();
    let mine, shared, saving = false, polling = false, pollTimer, result = false, generation = 0;
    let lastRenderedRevisions;
    function finish(completed = false) { result = completed; if (dialog.open) dialog.close(); }
    const abort = () => finish();
    signal?.addEventListener('abort', abort, {once:true});
    close.onclick = () => finish();
    dialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
    const closed = new Promise(resolve => dialog.addEventListener('close', resolve, {once:true}));
    dialog.showModal();

    async function request(options = {}) {
      const response = await fetch(url, {credentials:'same-origin', cache:'no-store', signal:lifetime.signal, ...options});
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(response.status === 413 ? '照片太大，请压缩后重试。' :
          error.message || (response.status === 401 ? '请先登录，再打开感谢信。' : '感谢信暂时无法读取，请稍后再试。'));
      }
      return response.json();
    }
    function image(photo, name) {
      const img = document.createElement('img');
      img.src = url + '/photos/' + encodeURIComponent(photo);
      img.alt = name + '留在感谢信里的照片';
      img.loading = 'lazy';
      const original = document.createElement('a');
      original.href = img.src; original.target = '_blank'; original.rel = 'noopener';
      original.setAttribute('aria-label', '查看' + name + '的照片原图');
      original.append(img);
      return original;
    }
    function renderOwnPhotos() {
      ownGallery.replaceChildren();
      for (const photo of mine.photos) {
        if (removed.has(photo)) continue;
        const item = document.createElement('div'), button = document.createElement('button');
        button.type = 'button'; button.textContent = '移除';
        button.onclick = () => { removed.add(photo); renderOwnPhotos(); };
        item.append(image(photo,mine.nickname),button); ownGallery.append(item);
      }
    }
    function render(letter, replaceMine) {
      const revisions = letter.entries.map(entry => entry.revision).join(':') + '/' + letter.completed;
      if (!replaceMine && revisions === lastRenderedRevisions) return;
      lastRenderedRevisions = revisions;
      const own = letter.entries.find(entry => entry.mine);
      shared = letter.entries.length > 1;
      const writable = !readOnly && !letter.completed && !(shared && own.signed);
      if (replaceMine) {
        mine = own; message.value = mine.message; upload.value = '';
        removed.clear(); renderOwnPhotos();
      }
      const fragments = [];
      for (const entry of letter.entries) {
        if (writable && entry.mine) continue;
        const section = document.createElement('section'), title = document.createElement('h3');
        title.textContent = entry.nickname + (entry.mine ? '（我）' : '') + (entry.signed ? ' · 已签名' : '');
        const words = document.createElement('p');
        words.textContent = entry.message || (entry.signed || letter.completed ? '没有留下文字。' : '还没有留下文字。');
        section.append(title,words);
        const gallery = document.createElement('div'); gallery.className = 'thanks-gallery';
        for (const photo of entry.photos) gallery.append(image(photo,entry.nickname));
        section.append(gallery); fragments.push(section);
      }
      entries.replaceChildren(...fragments);
      dialog.querySelector('.thanks-wish').textContent = letter.title;
      form.hidden = !writable;
      signButton.textContent = shared ? '签上我的名字' : '确认并让星星升空';
      if (!letter.completed && shared && own.signed) status.textContent = '你已签名。等对方也签名，星星就会升空。可以先收起信纸。';
      else if (replaceMine) status.textContent = letter.completed ? '' : shared ? '你们可以分别保存自己的留言。两人都签名后，愿望星星会飞向夜空。' : '';
    }
    async function refresh() {
      if (saving || polling || !dialog.open || document.hidden) return;
      const version = generation;
      polling = true;
      try {
        const letter = await request();
        if (version !== generation || saving || !dialog.open) return;
        if (letter.completed && !readOnly) finish(true);
        else render(letter, false);
      } catch (error) {
        if (dialog.open) status.textContent = error.message;
      } finally { polling = false; }
    }
    form.onsubmit = async event => {
      event.preventDefault();
      if (saving || !mine) return;
      const sign = event.submitter?.value === 'sign', files = Array.from(upload.files);
      if (mine.photos.length - removed.size + files.length > 4 || files.some(f => f.size > 4 * 1024 * 1024)) {
        status.textContent = '每人最多 4 张照片，每张最多 4 MB。'; return;
      }
      const payload = new FormData();
      payload.set('message',message.value); payload.set('revision',String(mine.revision)); payload.set('sign',String(sign));
      for (const photo of removed) payload.append('remove',String(photo));
      for (const file of files) payload.append('photos',file);
      saving = true; generation++;
      const controls = [...form.elements, close]; controls.forEach(node => { node.disabled = true; });
      status.textContent = '正在保存…';
      try {
        const letter = await request({method:'POST',headers:{'X-Requested-With':'PromiseJar'},body:payload});
        if (letter.completed) finish(true);
        else { render(letter, true); if (!sign) status.textContent = '草稿已保存。'; }
      } catch (error) { status.textContent = error.message; }
      finally { saving = false; controls.forEach(node => { node.disabled = false; }); }
    };
    try {
      const letter = await request();
      if (dialog.open) {
        render(letter, true);
        if (letter.completed && !readOnly) finish(true);
        else if (shared && !readOnly) pollTimer = setInterval(refresh, 3500);
      }
    } catch (error) { status.textContent = error.message; }
    await closed;
    signal?.removeEventListener('abort', abort);
    clearInterval(pollTimer); lifetime.abort(); dialog.remove(); active = false;
    return result;
  }
  return {open};
})();
