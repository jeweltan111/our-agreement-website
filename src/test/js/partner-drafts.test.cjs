const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {test}=require('node:test');
const root=process.env.PROMISEJAR_SOURCE || path.resolve(__dirname,'../../main/resources/static/jar');
const plain=value=>JSON.parse(JSON.stringify(value));
const form={version:1,mode:'new',type:'CHARACTER',name:'星野草稿',avatar:'✦',
  relationshipType:'挚友',nicknameForUser:'小朋友',personality:'温柔认真',speakingStyle:'语气轻柔',
  expanded:true,profileOpen:true,search:'星',pickedId:null,dirty:true,
  created:{id:'18',name:'星野草稿',type:'CHARACTER'},profileSaved:false};
function storage(){const map=new Map();return {
  getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)};}
function accountPage(localStorage,userId){
  let mutations=0;
  const sandbox={localStorage,location:{replace(){throw new Error('Unexpected login redirect');}},
    fetch:async(url,options)=>{
      if(options?.method&&options.method!=='GET')mutations++;
      return {status:200,ok:true,json:async()=>url==='/api/auth/me'?{id:userId,nickname:'复核'}:[]};
    }};
  vm.runInNewContext(fs.readFileSync(path.join(root,'account-api.js'),'utf8'),sandbox);
  return {api:sandbox.PromiseJarAccount,mutations:()=>mutations};
}
test('full partner draft survives a new account page and stays isolated by user and era',async()=>{
  const saved=storage(),first=accountPage(saved,11);
  await first.api.init();
  first.api.writeDraft('20s',{text:'愿望正文',title:'愿望标题',requestId:'stable-request',location:'海边',promiseDate:'2027-06-01',partner:null,partnerForm:form});
  const refreshed=accountPage(saved,11);await refreshed.api.init();
  const restored=await refreshed.api.load('20s');
  assert.deepEqual(plain(restored.draftPartnerForm),form);
  assert.equal(restored.location,'海边');assert.equal(restored.promiseDate,'2027-06-01');
  assert.equal(restored.draft,'愿望正文');assert.equal(restored.requestId,'stable-request');
  assert.equal((await refreshed.api.load('30s')).draftPartnerForm,null);
  const other=accountPage(saved,12);await other.api.init();
  assert.equal((await other.api.load('20s')).draftPartnerForm,null);
  assert.equal(first.mutations()+refreshed.mutations()+other.mutations(),0,
    'Restoring an unfinished form must not create a partner or profile');
});
test('clearing an account wish removes its complete form draft and old drafts remain readable',async()=>{
  const saved=storage(),page=accountPage(saved,11);await page.api.init();
  page.api.writeDraft('20s',{text:'正文',title:'标题',partnerForm:form});
  page.api.clearDraft('20s');
  assert.equal((await page.api.load('20s')).draftPartnerForm,null);
  saved.setItem(page.api.draftKey('20s'),JSON.stringify({text:'旧草稿',title:'旧标题',partner:{id:'7',name:'旧对象'}}));
  const legacy=await page.api.load('20s');
  assert.equal(legacy.draft,'旧草稿');assert.equal(legacy.draftPartner.name,'旧对象');
  assert.equal(legacy.draftPartnerForm,null);
});
test('standalone forms stay with their era; saving clears the form without changing prior wishes',()=>{
  const saved=storage(),sandbox={};
  vm.runInNewContext(fs.readFileSync(path.join(root,'wish-store.js'),'utf8'),sandbox);
  const data=sandbox.PromiseJarData;
  data.append(saved,'20s','原有愿望','old','2026-11-17T00:00:00Z','原有标题');
  data.write(saved,'20s',{...data.load(saved,'20s'),draft:'待寄的信',draftPartnerForm:form});
  assert.deepEqual(plain(data.load(saved,'20s').draftPartnerForm),form);
  assert.equal(data.load(saved,'30s').draftPartnerForm??null,null);
  data.append(saved,'20s','新愿望','new','2026-11-28T00:00:00Z','新标题');
  const after=data.load(saved,'20s');
  assert.equal(after.draftPartnerForm,null);assert.equal(after.draft,'');
  assert.equal(after.wishes.length,2);assert.equal(after.wishes[0].text,'原有愿望');
});
