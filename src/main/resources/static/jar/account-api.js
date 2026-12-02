/* Account-owned server records; local storage holds only account-scoped drafts. */
globalThis.PromiseJarAccount = (() => {
  let user = null;
  const eras = ['10s','20s','30s','40s','50s'];
  function requireEra(era) {
    if(!eras.includes(era)) throw new Error('未知年代');
  }
  function draftKey(era) {
    requireEra(era);
    if(!user) throw new Error('尚未登录');
    return `promisejar.account.${user.id}.draft.${era}`;
  }
  function broadcast(userId) {
    try { localStorage.setItem('promisejar.session-event',JSON.stringify({userId,at:Date.now()})); } catch { /* Session cookies still work when local storage is unavailable. */ }
  }
  async function request(path,options={}) {
    const response = await fetch(path,{credentials:'same-origin',cache:'no-store',...options});
    if(response.status===401) {
      const error = new Error('登录已失效，请重新登录。'); error.status=401;
      if(typeof window!=='undefined' && window.parent!==window && new URLSearchParams(location.search).get('embed')==='beach') {
        parent.postMessage({type:'promisejar:session-expired',token:new URLSearchParams(location.search).get('viewToken')},location.origin);
      }
      location.replace('/index.html?next=beach');
      throw error;
    }
    if(!response.ok) {
      let message = '暂时无法连接愿望罐，请稍后重试。';
      if(response.status===404) message='这颗星星暂时无法读取，请重新进入愿望罐。';
      if(response.status===400) message='请检查标题、正文、年代和约定对象后再保存。';
      const error = new Error(message); error.status=response.status; throw error;
    }
    return response.status===204 ? null : response.json();
  }
  function normalize(record) {
    const original=record.imported ? record.originalCreatedAt : record.createdAt;
    const createdAt = original && !/(Z|[+-]\d\d:\d\d)$/.test(original) ? original+'+08:00' : original;
    return {id:String(record.id),title:record.title,text:record.description,createdAt:createdAt||null,eraKey:record.eraKey,status:record.status,completedAt:record.completedAt||null,partner:record.partnerId == null ? null : {id:String(record.partnerId),name:user && record.linkedUserId===user.id ? record.senderNickname : record.partnerName,type:record.partnerType}};
  }
  function readDraft(era) {
    try {
      const saved=JSON.parse(localStorage.getItem(draftKey(era))||'{}');
      return {draft:typeof saved.text==='string'?saved.text:'',draftTitle:typeof saved.title==='string'?saved.title:'',requestId:typeof saved.requestId==='string'?saved.requestId:null,location:saved.location || '',promiseDate:saved.promiseDate || '',draftPartner:saved.partner||null,draftPartnerForm:saved.partnerForm?.version === 1 ? saved.partnerForm : null};
    } catch { return {draft:'',draftTitle:'',requestId:null}; }
  }
  async function init() {
    user=await request('/api/auth/me');
    return user;
  }
  async function load(era,signal) {
    requireEra(era);
    const records=await request('/api/promises?eraKey='+encodeURIComponent(era),{signal});
    if(!Array.isArray(records)) throw new Error('愿望数据格式异常，请重新读取。');
    return {version:2,wishes:records.filter(record=>record.status!=='COMPLETED').map(normalize),...readDraft(era)};
  }
  async function list(signal) {
    const records=await request('/api/promises',{signal});
    if(!Array.isArray(records)) throw new Error('愿望数据格式异常，请重新读取。');
    return records.map(normalize);
  }
  async function complete(id,signal) {
    return normalize(await request('/api/promises/'+encodeURIComponent(id),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'COMPLETED'}),signal}));
  }
  async function get(id,signal) {
    return normalize(await request('/api/promises/'+encodeURIComponent(id),{signal}));
  }
  async function save(era,title,text,requestId,signal,source,partnerId=null,plans={}) {
    requireEra(era);
    const payload={eraKey:era,title,description:text,clientRequestId:requestId};
    if(plans.location) payload.location=plans.location;
    if(plans.promiseDate) payload.promiseDate=plans.promiseDate;
    if(partnerId !== null) payload.partnerId=Number(partnerId);
    if(source) { payload.imported=true; payload.originalCreatedAt=source.createdAt||null; }
    return normalize(await request('/api/promises',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal}));
  }
  function writeDraft(era,{text,title,requestId,partner,partnerForm,location,promiseDate}) {
    localStorage.setItem(draftKey(era),JSON.stringify({text,title,requestId,partner,partnerForm,location,promiseDate}));
  }
  function clearDraft(era) {
    try { localStorage.removeItem(draftKey(era)); } catch { /* The server record remains authoritative. */ }
  }
  async function logout() {
    await request('/api/auth/logout',{method:'POST'});
    broadcast(null);
    location.replace('/?intro=1');
  }
  async function importFile(file,onProgress) {
    const content=JSON.parse(await file.text());
    if(content.format!=='promisejar.local-export.v1' || !Array.isArray(content.eras)) throw new Error('请选择从旧版愿望罐导出的 JSON 文件。');
    const items=[];
    for(const group of content.eras) {
      requireEra(group.eraKey);
      if(!Array.isArray(group.wishes)) throw new Error('愿望文件格式不正确。');
      for(const record of group.wishes) {
        if(typeof record.text!=='string'||!record.text.trim()) continue;
        if(record.text.length>5000||typeof record.id!=='string') throw new Error('愿望文件包含无法识别的记录。');
        if(record.createdAt && !Number.isFinite(new Date(record.createdAt).getTime())) throw new Error('愿望文件中的时间格式不正确。');
        items.push({era:group.eraKey,record});
      }
    }
    if(items.length>2000) throw new Error('请分批导入愿望，每次最多2000条。');
    for(let index=0;index<items.length;index++) {
      const {era,record}=items[index];
      const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(era+':'+record.id));
      const key='import:'+Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('').slice(0,56);
      const title=globalThis.PromiseJarData.titleFor(record).slice(0,255);
      await save(era,title,record.text,key,undefined,{createdAt:record.createdAt?new Date(record.createdAt).toISOString():null});
      onProgress?.(index+1,items.length);
    }
    return items.length;
  }
  return Object.freeze({init,load,list,get,save,complete,writeDraft,clearDraft,logout,importFile,draftKey,normalize});
})();
