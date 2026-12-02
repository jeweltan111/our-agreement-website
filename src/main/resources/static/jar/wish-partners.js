/* The same letter UI uses account APIs in the app and explicit browser storage in the standalone preview. */
globalThis.PromiseJarPartners = (() => {
  const sheet = document.querySelector('.letter-sheet');
  const panel = document.querySelector('#partner-panel');
  const toggle = document.querySelector('#partner-toggle');
  const remove = document.querySelector('#remove-recipient');
  const editor = document.querySelector('#recipient-form');
  const name = document.querySelector('#recipient-name');
  const existing = document.querySelector('#existing-panel');
  const list = document.querySelector('.existing-people');
  const applyExisting = document.querySelector('#apply-existing');
  const createButton = document.querySelector('#create-recipient');
  const errorBox = document.querySelector('#partner-error');
  const accountMode = !!globalThis.PromiseJarAccount;
  const localKey = 'promisejar.local.partners.v1';
  let selected = null, picked = null, rows = [], writing = false, busy = false;
  let dirty = false, created = null, profileSaved = false, context = 0, listVersion = 0;
  let restoring = false, restoredPickId = null;

  const pickerHost = editor.querySelector('.account-picker');
  const picker = createAccountPicker(pickerHost, account => {
    name.value = account.nickname;
    dirty = true; previewCard(); draftChanged();
  });
  editor.querySelector('[value="USER"]').closest('label').hidden = !accountMode;
  function summary(record) {
    if (!record || record.id == null || typeof record.name !== 'string') return null;
    return {id:String(record.id),name:record.name,type:record.type || 'CUSTOM',avatar:record.avatar || record.profile?.avatar || ''};
  }
  function mark(record) {
    return ['☾','✦','❋','☀'].includes(record?.avatar) ? record.avatar : record?.type === 'CHARACTER' ? '☾' : '❋';
  }
  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = !message;
  }
  function changed() {
    window.dispatchEvent(new CustomEvent('wish-partner-change'));
  }
  function draftChanged() {
    if (writing && !restoring) window.dispatchEvent(new CustomEvent('wish-partner-draft-change'));
  }
  function showSelection() {
    toggle.replaceChildren();
    const symbol = document.createElement('span');
    symbol.setAttribute('aria-hidden','true');
    symbol.textContent = selected ? mark(selected) : '＋';
    toggle.append(symbol,' ' + (selected ? '与 ' + selected.name + ' 约定' : '添加约定对象'));
    toggle.classList.toggle('has-recipient',!!selected);
    remove.hidden = !selected;
    remove.disabled = !writing || busy;
  }
  function expand(open) {
    panel.hidden = !open;
    sheet.classList.toggle('is-expanded',open);
    toggle.setAttribute('aria-expanded',String(open));
    if (!open) {
      name.setCustomValidity('');
      if (panel.contains(document.activeElement)) toggle.focus({preventScroll:true});
    }
    draftChanged();
  }
  function isNew() {
    return sheet.querySelector('[name="recipient-mode"]:checked').value === 'new';
  }
  function lock() {
    panel.querySelectorAll('input,textarea,button').forEach(node => { node.disabled = !writing || busy; });
    toggle.disabled = !writing || busy;
    remove.disabled = !writing || busy;
    applyExisting.disabled = !writing || busy || !picked;
    if (created) editor.querySelectorAll('[name="object-type"]').forEach(node => { node.disabled = true; });
    createButton.textContent = busy ? '正在保存对象……' : created ? '保存档案并选中' : '创建并选中';
  }
  function previewCard() {
    const type = editor.querySelector('[name="object-type"]:checked').value;
    const character = type === 'CHARACTER';
    pickerHost.hidden = type !== 'USER';
    sheet.querySelector('.character-fields').hidden = !character;
    sheet.querySelector('.recipient-preview-name').textContent = name.value.trim() || '一个值得记住的名字';
    sheet.querySelector('#name-count').textContent = name.value.length + ' / 100';
    sheet.querySelector('.recipient-preview-symbol').textContent = character ? editor.querySelector('[name="avatar"]:checked').value : '❋';
  }
  async function api(path,options={}) {
    const response = await fetch(path,{credentials:'same-origin',cache:'no-store',...options});
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const error = new Error(data?.message || (response.status === 401 ? '登录已失效，请重新登录。' : '对象暂时无法保存，请稍后重试。'));
      error.status = response.status;
      if (response.status === 401) location.assign('/index.html?next=jar');
      throw error;
    }
    return data;
  }
  function json(method,payload) {
    return {method,headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)};
  }
  function readLocal() {
    const raw = localStorage.getItem(localKey);
    if (!raw) return [];
    const saved = JSON.parse(raw);
    if (saved.version !== 1 || !Array.isArray(saved.partners)) throw new Error('本地对象数据暂时无法读取，请先保留你的信息。');
    return saved.partners.filter(item => summary(item));
  }
  function renderList() {
    const query = sheet.querySelector('#recipient-search').value.trim().toLocaleLowerCase();
    const matches = rows.filter(record => record.name.toLocaleLowerCase().includes(query));
    list.replaceChildren();
    for (const record of matches) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'person-option';
      button.setAttribute('aria-pressed',String(picked?.id === record.id));
      const symbol = document.createElement('span');
      symbol.className = 'person-symbol'; symbol.setAttribute('aria-hidden','true'); symbol.textContent = mark(record);
      const text = document.createElement('span');
      const title = document.createElement('strong'); title.textContent = record.name;
      const type = document.createElement('small'); type.textContent = record.type === 'USER' ? '已绑定账号' : record.type === 'CHARACTER' ? '虚拟角色' : '自定义对象';
      text.append(title,type);
      const check = document.createElement('span'); check.className = 'person-check'; check.setAttribute('aria-hidden','true'); check.textContent = '✓';
      button.append(symbol,text,check);
      button.disabled = !writing || busy;
      button.addEventListener('click',() => { picked = record; restoredPickId = null; renderList(); lock(); draftChanged(); });
      list.append(button);
    }
    if (!matches.length) {
      const empty = document.createElement('p');
      empty.className = 'partner-empty';
      empty.textContent = query ? '还没有找到这个名字，试试新建一个。' : '还没有约定对象。点击“新建对象”，为 TA 留一个位置。';
      list.append(empty);
    }
  }
  async function loadList() {
    const version = ++listVersion;
    picked = null; rows = []; lock(); list.textContent = '正在读取约定对象……';
    sheet.querySelector('#retry-partners').hidden = true;
    try {
      const records = accountMode ? await api('/api/partners') : readLocal();
      if (!Array.isArray(records)) throw new Error('对象列表暂时无法读取，请重试。');
      const normalized = records.map(summary).filter(Boolean);
      if (accountMode) {
        await Promise.all(normalized.filter(item => item.type === 'CHARACTER').map(async item => {
          try { const profile = await api('/api/partners/' + encodeURIComponent(item.id) + '/profile'); item.avatar = profile.avatar || ''; }
          catch (error) { if (error.status === 401) throw error; }
        }));
      }
      if (version !== listVersion) return;
      rows = normalized;
      picked = rows.find(item => item.id === restoredPickId) || null;
      restoredPickId = null;
      renderList(); lock();
    } catch (error) {
      if (version !== listVersion) return;
      list.textContent = error.message;
      sheet.querySelector('#retry-partners').hidden = false;
    }
  }
  function modeChanged() {
    const newMode = isNew();
    editor.hidden = !newMode;
    existing.hidden = newMode;
    applyExisting.hidden = newMode;
    showError(''); name.setCustomValidity('');
    if (!newMode) loadList();
    draftChanged();
  }
  function profileValues() {
    return {
      avatar:editor.querySelector('[name="avatar"]:checked').value,
      relationshipType:sheet.querySelector('#recipient-relationship').value.trim(),
      nicknameForUser:sheet.querySelector('#recipient-nickname').value.trim(),
      personality:sheet.querySelector('#recipient-personality').value.trim(),
      speakingStyle:sheet.querySelector('#recipient-style').value.trim()
    };
  }
  function getDraft() {
    return {
      version:1, mode:isNew() ? 'new' : 'existing',
      type:editor.querySelector('[name="object-type"]:checked').value,
      name:name.value, account:picker.value, ...profileValues(),
      expanded:!panel.hidden, profileOpen:sheet.querySelector('.character-details').open,
      search:sheet.querySelector('#recipient-search').value,
      pickedId:picked?.id || restoredPickId, dirty,
      created:summary(created), profileSaved
    };
  }
  async function createAndSelect() {
    if (!writing || busy) return;
    const type = editor.querySelector('[name="object-type"]:checked').value;
    if (type === 'USER' && !picker.value) { showError('请先查找并选中对方的账号。'); return; }
    const text = name.value.trim();
    if (!text) { name.setCustomValidity('请给约定对象起一个名字。'); name.reportValidity(); return; }
    if (text.length > 100) { showError('名称不能超过 100 个字符。'); return; }
    const profile = profileValues();
    const token = context;
    let record = created;
    busy = true; lock(); showError('');
    try {
      if (accountMode) {
        record = record
          ? await api('/api/partners/' + encodeURIComponent(record.id),json('PUT',{name:text}))
          : await api('/api/partners',json('POST',{name:text,type,linkedUserId:type === 'USER' ? picker.value.id : null}));
        if (token === context) { created = record; draftChanged(); }
        if (type === 'CHARACTER') {
          try {
            await api('/api/partners/' + encodeURIComponent(record.id) + '/profile',json(profileSaved ? 'PUT' : 'POST',profile));
          } catch (error) {
            if (error.status !== 409) throw error;
            await api('/api/partners/' + encodeURIComponent(record.id) + '/profile',json('PUT',profile));
          }
          if (token === context) { profileSaved = true; draftChanged(); }
        }
      } else {
        record = {id:record?.id || 'local-' + crypto.randomUUID(),name:text,type,profile:type === 'CHARACTER' ? profile : null};
        const saved = readLocal().filter(item => item.id !== record.id);
        localStorage.setItem(localKey,JSON.stringify({version:1,partners:[...saved,record]}));
        if (token === context) created = record;
      }
      if (token !== context) return;
      selected = summary({...record,avatar:type === 'CHARACTER' ? profile.avatar : ''});
      dirty = false; showSelection(); expand(false); changed();
    } catch (error) {
      if (token !== context) return;
      showError((created ? '对象已创建，档案尚未保存；可继续重试，不会再次创建对象。 ' : '') + error.message);
    } finally {
      if (token === context) { busy = false; lock(); }
    }
  }
  function restore(record, savedDraft=null) {
    ++context; ++listVersion;
    restoring = true;
    const draft = savedDraft?.version === 1 ? savedDraft : null;
    const text = (key,max) => typeof draft?.[key] === 'string' ? draft[key].slice(0,max) : '';
    busy = false; dirty = !!draft?.dirty;
    picker.reset(accountMode ? draft?.account : null);
    created = ['CHARACTER','CUSTOM','USER'].includes(draft?.created?.type) ? summary(draft.created) : null;
    profileSaved = !!created && !!draft?.profileSaved;
    picked = null; rows = []; restoredPickId = text('pickedId',100) || null;
    selected = summary(record);
    name.value = text('name',100); name.setCustomValidity('');
    for (const [field,key,max] of [
      ['recipient-relationship','relationshipType',255], ['recipient-nickname','nicknameForUser',255],
      ['recipient-personality','personality',2000], ['recipient-style','speakingStyle',2000]
    ]) sheet.querySelector('#'+field).value = text(key,max);
    const type = created?.type || (accountMode && draft?.type === 'USER' ? 'USER' : draft?.type === 'CUSTOM' ? 'CUSTOM' : 'CHARACTER');
    const avatar = ['☾','✦','❋','☀'].includes(draft?.avatar) ? draft.avatar : '☾';
    const mode = draft?.mode === 'existing' ? 'existing' : 'new';
    editor.querySelector('[name="object-type"][value="'+type+'"]').checked = true;
    editor.querySelector('[name="avatar"][value="'+avatar+'"]').checked = true;
    sheet.querySelector('[name="recipient-mode"][value="'+mode+'"]').checked = true;
    sheet.querySelector('.character-details').open = !!draft?.profileOpen;
    sheet.querySelector('#recipient-search').value = text('search',100);
    showError(''); modeChanged(); showSelection(); previewCard(); expand(draft?.expanded !== false); lock();
    restoring = false;
  }
  function canSave() {
    if (busy) { showError('对象正在保存，请稍后再珍藏愿望。'); return false; }
    if (!panel.hidden && isNew() && dirty) {
      showError('请先点击“创建并选中”，再珍藏愿望；也可以收起添加信息后只保存愿望。');
      createButton.focus({preventScroll:true}); return false;
    }
    return true;
  }
  toggle.addEventListener('click',() => { if (writing && !busy) expand(panel.hidden); });
  sheet.querySelector('#collapse-panel').addEventListener('click',() => expand(false));
  remove.addEventListener('click',() => { selected = null; showSelection(); changed(); toggle.focus(); });
  sheet.querySelectorAll('[name="recipient-mode"]').forEach(input => input.addEventListener('change',modeChanged));
  editor.addEventListener('input',() => { dirty = true; name.setCustomValidity(''); showError(''); previewCard(); draftChanged(); });
  editor.addEventListener('change',() => { dirty = true; previewCard(); draftChanged(); });
  sheet.querySelector('.character-details').addEventListener('toggle',draftChanged);
  editor.addEventListener('keydown',event => {
    if (event.key === 'Enter' && pickerHost.contains(event.target)) {
      if (event.target.tagName === 'INPUT') event.preventDefault();
      return;
    }
    if (event.key === 'Enter' && event.target.tagName !== 'TEXTAREA' && event.target.tagName !== 'BUTTON') { event.preventDefault(); createAndSelect(); }
  });
  createButton.addEventListener('click',createAndSelect);
  applyExisting.addEventListener('click',() => {
    if (!picked || busy || !writing) return;
    selected = summary(picked); dirty = false; showSelection(); expand(false); changed();
  });
  sheet.querySelector('#retry-partners').addEventListener('click',loadList);
  sheet.querySelector('#recipient-search').addEventListener('input',() => { renderList(); draftChanged(); });
  sheet.querySelector('#partner-storage-hint').textContent = accountMode
    ? '选择保存在当前账号里的对象。' : '对象保存在本浏览器中，可在不同年份再次选择。';
  sheet.querySelector('.wish-storage-note').textContent = accountMode ? '保存到你的账号' : '当前预览保存在本浏览器';
  previewCard(); showSelection(); lock();
  return Object.freeze({
    get:() => selected ? {...selected} : null,
    getDraft,
    restore, canSave,
    setWriting(value) { writing = value; lock(); },
    cancelPending() { ++context; ++listVersion; busy = false; lock(); },
    display(node,record) {
      const partner = summary(record?.partner);
      node.hidden = !partner;
      node.textContent = partner ? '与 ' + partner.name + ' 的约定' : '';
    }
  });
})();
