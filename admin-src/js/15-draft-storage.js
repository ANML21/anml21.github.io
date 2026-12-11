/* File-scoped optimistic locking. The Worker still checks the exact HEAD during commit. */
function adminScope(key=module,kind=archiveKind){
 if(key==='paper')return ['publications'];
 if(key==='archive')return [kind];
 if(key==='news')return ['news'];
 if(key==='members'||key==='alumni')return ['members'];
 if(key==='gallery')return ['gallery'];
 if(key==='seminars')return ['seminars','members'];
 if(key==='home')return ['professor','publications','news','gallery'];
 if(key==='research')return ['professor','publications'];
 if(['professor','labels','lectures','introduction','facilities'].includes(key))return ['professor'];
 return [];
}
function adminScopeMatches(before,after,keys){
 if(before===after)return true;
 const a=String(before||'').split(':'),b=String(after||'').split(':'),order=Object.keys(dataFiles);
 if(a.length!==order.length+1||b.length!==a.length||a[0]!==b[0]||!keys.length)return false;
 return keys.every(k=>order.includes(k)&&a[order.indexOf(k)+1]===b[order.indexOf(k)+1]);
}
function assertAdminWriteScope(latest){
 if(adminScopeMatches(sourceSha,latest.sha,adminScope()))return;
 if(latest.sha===sourceSha)return;
 persistAdminDraft();
 throw Error('같은 데이터 또는 관련 데이터가 다른 관리자에 의해 변경되었습니다. 현재 입력은 유지됩니다. 작성 백업 후 최신 데이터를 확인하고 다시 편집하세요.');
}
/* Drafts remain account/tab scoped. Image bytes use IndexedDB instead of Web Storage. */
let adminDraftAccount='',pendingAdminDraft=null,adminDraftTimer=0,adminDraftStatus='',lastDraftJSON='';
let adminDraftRevision=0,queuedDraftJSON='',adminDraftQueue=Promise.resolve(),adminDraftDB=null,adminDraftReadError='';
const adminDraftDBName='anml21-admin-draft-images-v1',adminDraftStore='drafts',adminDraftTTL=7*86400000;
function adminDraftSlotKey(account=adminDraftAccount){return 'anml21-admin-draft-slot-v1:'+account}
// sessionStorage can be cloned by another tab. Only this document may write its own slot.
const adminDraftOwnedSlots=new Map();
function adminDraftSlot(create=false,account=adminDraftAccount){
 let slot=adminDraftOwnedSlots.get(account);
 if(!slot&&create){slot=account+':'+crypto.randomUUID();adminDraftOwnedSlots.set(account,slot)}
 return slot||'';
}
function validAdminDraftSlot(slot,account){
 return typeof slot==='string'&&slot.startsWith(account+':')&&/^[a-f0-9-]{36}$/i.test(slot.slice(account.length+1));
}
async function forkAdminDraftRecord(pointer,record){
 // Copy before offering recovery, even on a normal reload. Never modify the inherited snapshot.
 const slot=adminDraftSlot(true,pointer.account);
 await adminDraftDBAction('readwrite',store=>store.put(record,slot));
 sessionStorage.setItem(adminDraftKey(),JSON.stringify({...pointer,slot}));
}
function openAdminDraftDB(){
 if(adminDraftDB)return adminDraftDB;
 adminDraftDB=new Promise((resolve,reject)=>{
  if(!window.indexedDB){reject(Error('IndexedDB 미지원'));return}
  const req=indexedDB.open(adminDraftDBName,1);let settled=false;
  const fail=()=>{if(settled)return;settled=true;clearTimeout(timer);reject(req.error||Error('이미지 임시저장소에 접근할 수 없습니다.'))};
  const timer=setTimeout(()=>{if(!settled){settled=true;reject(Error('이미지 임시저장소 연결 시간 초과'))}},4000);
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(adminDraftStore))req.result.createObjectStore(adminDraftStore)};
  req.onerror=fail;
  req.onsuccess=()=>{
   const db=req.result;if(settled){db.close();return}settled=true;clearTimeout(timer);
   db.onversionchange=()=>{db.close();adminDraftDB=null};
   resolve(db);
   // Remove abandoned records when this database is next opened.
   try{const tx=db.transaction(adminDraftStore,'readwrite'),cursor=tx.objectStore(adminDraftStore).openCursor();
    cursor.onsuccess=()=>{const c=cursor.result;if(!c)return;if(Number(c.value?.time)<Date.now()-adminDraftTTL)c.delete();c.continue()};
   }catch{}
  };
 }).catch(e=>{adminDraftDB=null;throw e});
 return adminDraftDB;
}
async function adminDraftDBAction(mode,operation){
 const db=await openAdminDraftDB();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(adminDraftStore,mode);let req;
  tx.oncomplete=()=>resolve(req?.result);
  tx.onabort=tx.onerror=()=>reject(tx.error||Error('이미지 임시저장소 작업 실패'));
  try{req=operation(tx.objectStore(adminDraftStore))}catch(e){try{tx.abort()}catch{}reject(e)}
 });
}
function queueAdminDraftTask(task){
 adminDraftQueue=adminDraftQueue.catch(()=>{}).then(task);
 return adminDraftQueue;
}
function packAdminDraft(draft){
 const images=[];
 const json=JSON.stringify(draft,(_key,value)=>{
  if(typeof value!=='string'||!/^data:image\/[a-z0-9.+-]+;base64,/i.test(value))return value;
  const comma=value.indexOf(','),type=value.slice(5,comma).split(';')[0],raw=atob(value.slice(comma+1)),bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  const index=images.push(new Blob([bytes],{type}))-1;
  return {__anmlDraftImage:index};
 });
 return {json,images,time:draft.time};
}
async function unpackAdminDraft(record){
 if(!record||typeof record.json!=='string'||!Array.isArray(record.images))throw Error('저장된 이미지 정보가 없습니다.');
 if(Number(record.time)<Date.now()-adminDraftTTL)throw Error('이미지 임시 보관 기간이 지났습니다.');
 const urls=await Promise.all(record.images.map(blob=>new Promise((resolve,reject)=>{
  if(!(blob instanceof Blob)){reject(Error('이미지 데이터가 손상되었습니다.'));return}
  const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);
 })));
 return JSON.parse(record.json,(_key,value)=>{
  if(value&&typeof value==='object'&&Object.hasOwn(value,'__anmlDraftImage')){
   const i=value.__anmlDraftImage;
   if(!Number.isInteger(i)||i<0||i>=urls.length)throw Error('임시 이미지가 누락되었습니다.');
   return urls[i];
  }
  return value;
 });
}
function setAdminDraftStatus(status){
 adminDraftStatus=status;
 if(!$('adminSaveBar').hidden)$('adminSaveContext').textContent=moduleNames[module]+' · '+status;
}
function removeAdminDraftImages(account){
 try{
  adminDraftOwnedSlots.delete(account);
  sessionStorage.removeItem(adminDraftSlotKey(account));
  // Another tab may still be opening a cloned pointer. Leave detached snapshots
  // for the existing TTL cleanup; never delete another document's recovery data.
 }catch{}
}
function adminDraftKey(){return 'anml21-admin-draft-v1:'+adminDraftAccount}
const parkedAdminDrafts=new Map();
let batchRefresh=null, draftTransaction='',directWrite=null;
const directWriteKey=()=>adminDraftKey()+':pending-write';
const draftReceiptKey=()=>adminDraftKey()+':saved-batch';
let activeRecordDraftKey='';
const recordDraftModules=new Set(['paper','archive','members','alumni','news','gallery']);
function recordKey(m,id,kind=''){return m+':'+(kind?kind+':':'')+String(id)}
function extraKey(m,item){return item?recordKey(m,item.index,item.category||'news'):''}
function currentDraftKey(){return recordDraftModules.has(module)?activeRecordDraftKey:module}
function draftKey(d){if(d.key)return d.key;const c=d.content||{};if(d.module==='paper'&&c.selected!=='new')return recordKey('paper',c.selected);if(d.module==='gallery'&&c.selected!=='new')return recordKey('gallery',c.selected);if(d.module==='archive'&&c.id!==null)return recordKey('archive',c.id,c.kind);if(['members','alumni','news'].includes(d.module)&&c.selected?.index>=0)return extraKey(d.module,c.selected);return d.module}
function firstParkedFor(m){return [...parkedAdminDrafts.values()].find(d=>d.module===m&&singleDraftMatches(d))}
function draftTitle(d){const c=d.content,v=c.values||c.data||{};const name=String(v.titleKo||v.ko||v.title||v.en||v.titleEn||'').replace(/<[^>]*>/g,'').slice(0,90);const prefix=d.module==='paper'?(c.selected==='new'?'신규 논문':'#'+c.selected):d.module==='archive'?(archiveNames[c.kind]+' '+(c.id===null?'신규':'#'+v.num)):recordDraftModules.has(d.module)?'':moduleNames[d.module];return [prefix,name].filter(Boolean).join(' · ')||'신규 항목'}
function selectParkedRecord(key){if(!parkCurrentAdminDraft())return false;const previous=currentDraftKey();const opened=openParkedAdminDraft(key);if(!opened&&currentDraftKey()===previous)parkedAdminDrafts.delete(previous);return opened}
function beginRecordSelection(key){if(busy||batchRunning)return false;if(key&&key===currentDraftKey())return false;if(key&&parkedAdminDrafts.has(key)){selectParkedRecord(key);return false}const ok=parkCurrentAdminDraft();if(ok)clearVisualAdminHighlight();return ok}
function appendNewDraftRows(frag,m,kind=''){for(const d of parkedAdminDrafts.values()){if(d.module!==m||!draftKey(d).includes(':new:')||draftKey(d)===currentDraftKey()||(kind&&d.content.kind!==kind))continue;const b=el('button','paper-row admin-has-draft');b.type='button';b.dataset.draftKey=draftKey(d);b.append(el('span','muted','미저장 신규 항목'),el('span','name',draftTitle(d)));b.addEventListener('click',()=>selectParkedRecord(draftKey(d)));frag.append(b)}}
let batchRunning=false,batchPlan=null;
const draftCopy=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
const draftEqual=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// A three-way merge preserves edits to different fields in the same file.
// Lists are atomic: ambiguous reorder/add/delete combinations must be resolved
// by the editor instead of silently choosing a winner.
function mergeAdminDraftValue(base,current,incoming,path='data'){
 if(draftEqual(base,incoming))return draftCopy(current);
 if(draftEqual(base,current)||draftEqual(current,incoming))return draftCopy(incoming);
 // A citation source, mode and its numeric values form one indivisible record.
 if(path.endsWith('.citationMetrics'))throw Error('인용 지표를 PI와 메인 페이지에서 서로 다르게 수정했습니다. 한쪽의 변경을 확인하세요.');
 const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 if(object(base)&&object(current)&&object(incoming)){
  const result={};for(const k of new Set([...Object.keys(base),...Object.keys(current),...Object.keys(incoming)])){
   const v=mergeAdminDraftValue(base[k],current[k],incoming[k],path+'.'+k);
   if(v!==undefined)Object.defineProperty(result,k,{value:v,writable:true,enumerable:true,configurable:true});
  }return result;
 }
 throw Error('같은 항목을 여러 메뉴에서 서로 다르게 수정했습니다. 각 변경을 확인하고 하나의 메뉴에서 정리하세요. ('+path+')');
}
// Merge individual records using their original identity, not an array index in
// an already edited list. New numeric records receive their final number here.
function mergeDraftRecord(base,current,incoming,d,images){
 const c=d.content,m=d.module;
 const put=(rows,index,row)=>{if(index<0)rows.unshift(draftCopy(row));else rows[index]=draftCopy(row)};
 const locate=(rows,old)=>{const matches=rows.map((r,i)=>draftEqual(r,old)?i:-1).filter(i=>i>=0);if(matches.length!==1)throw Error('원본 항목을 정확히 식별할 수 없습니다. 중복 또는 변경된 항목을 확인하세요.');return matches[0]};
 if(m==='paper'||m==='archive'||m==='gallery'){
  const k=m==='paper'?'publications':m==='archive'?c.kind:'gallery',id=m==='paper'?c.selected:m==='archive'?c.id:c.selected;
  const fresh=id==='new'||id===null,identity=m==='paper'?'num':'id';
  const old=base[k].find(x=>x[identity]===id);
  const row=draftCopy(fresh?incoming[k][0]:incoming[k].find(x=>x[identity]===id));
  if(!row||!fresh&&!old)throw Error('원본 항목을 찾을 수 없습니다.');
  if(fresh&&(m==='paper'||m==='archive')){
   const num=Math.max(0,...current[k].map(x=>Number(x.num)||0))+1;
   if(m==='paper'&&row.num!==num&&c.coverData){const from=row.cover,to='covers/paper-admin-'+num+'.webp';for(const img of images)if(img.path===from)img.path=to;row.cover=to}
   row.num=num;
  }
  put(current[k],fresh?-1:locate(current[k],old),row);return current;
 }
 if(m==='news'){
  const i=c.selected.index,old=base.news[i],row=incoming.news[i<0?0:i];
  if(!row)throw Error('소식 항목을 찾을 수 없습니다.');
  put(current.news,i<0?-1:locate(current.news,old),row);return current;
 }
 if(m==='members'||m==='alumni'){
  const {index,category}=c.selected,v=c.values,dest=v.category,old=base.members[category]?.[index];
  const baseLength=base.members[dest].length-(index>=0&&category===dest?1:0);
  const target=dest==='alumni'&&category!=='alumni'?0:Math.max(0,Math.min(Number(v.order)-1,baseLength));
  const row=incoming.members[dest][target];
  if(!row)throw Error('구성원 항목을 찾을 수 없습니다.');
  let pos=-1;
  if(index>=0){pos=locate(current.members[category],old);current.members[category].splice(pos,1)}
  const group=current.members[dest],unchanged=index>=0&&category===dest&&Number(v.order)===index+1;
  const at=unchanged?pos:dest==='alumni'&&category!=='alumni'?0:index<0&&dest!=='alumni'&&Number(v.order)===baseLength+1?group.length:Math.max(0,Math.min(Number(v.order)-1,group.length));
  group.splice(at,0,draftCopy(row));return current;
 }
 return mergeAdminDraftValue(base,current,incoming);
}
function makeDraftPreviewData(){
 const p=makeSingleRenderedPreview();return {files:Object.fromEntries(Object.entries(dataFiles).filter(([k,path])=>!draftEqual(records[k],p.files[path])).map(([k,path])=>[k,p.files[path]])),assets:p.assets};
}
function parkCurrentAdminDraft(){
 if(batchRefresh){if(batchRefresh.uncertain)showUncertainBatch();else notify('저장된 변경사항을 확인하려면 최신 데이터 불러오기를 다시 실행하세요.','error');return false}
 if(!changed())return true;
 if(!adminSaveIds[module])return discardOK();
 if(pendingAdminDraft||adminDraftReadError){notify('먼저 기존 임시 작성 내용의 복구 또는 삭제를 선택하세요.','error');return false}
 if(module==='paper'&&pendingDoiLookup){notify('DOI 자동 입력이 완료된 후 이동하세요.','error');return false}
 if(module==='seminars'&&$('weeklyRows').querySelector('[aria-invalid="true"]')){notify('올바르지 않은 발표자 입력을 먼저 수정하세요.','error');return false}
 const d=captureCurrentDraft();if(!d){notify('작성 내용을 보관할 수 없습니다.','error');return false}
 // Preview is kept separately from the original form data; invalid drafts
 // can still be parked and corrected without publishing anything.
 try{d.preview=makeDraftPreviewData()}
 catch(e){d.previewError=e.message}
 parkedAdminDrafts.set(draftKey(d),d);return true;
}
function openParkedAdminDraft(key){
 const d=parkedAdminDrafts.get(key);
 if(!d||!singleDraftMatches(d)){notify('원본 데이터가 변경된 항목입니다. 작성 백업을 내려받아 비교하세요.','error');return false}
 try{applyAdminDraft(d);parkedAdminDrafts.delete(key);refreshRecordDraftList();persistAdminDraft();scheduleAdminUX();return true}
 catch(e){notify('작성 내용을 복구하지 못했습니다. '+e.message,'error');return false}
}
function makeRenderedPreview(key){
 const p=makeSingleRenderedPreview(key),active=captureCurrentDraft();
 const current=Object.fromEntries(Object.entries(dataFiles).map(([k,path])=>[k,p.files[path]]));
 // A combined preview must use the same ordered draft list and record-number
 // allocator as reviewBatch. In particular, the active draft comes last.
 let merged=active?draftCopy(records):current;
 const activeAssets=p.assets;if(active)p.assets=Object.create(null);
 let memberTarget=null,memberGroupKey='';
 if(active&&['members','alumni'].includes(active.module)){memberGroupKey=active.content.values.category;memberTarget=current.members[memberGroupKey][Number(p.focus.split(':')[1])]}
 for(const d of batchDraftList()){
  const isActive=active&&draftKey(d)===draftKey(active);
  if(!singleDraftMatches(d))continue;
  if(!isActive&&!d.preview)throw Error(draftTitle(d)+'의 미리보기 입력을 확인하세요. '+(d.previewError||''));
  const incoming=isActive?current:{...records,...d.preview.files};
  const images=Object.entries(isActive?activeAssets:(d.preview.assets||{})).map(([path,data])=>({path,data}));
  merged=mergeDraftRecord(records,merged,incoming,d,images);
  for(const img of images){if(p.assets[img.path]&&p.assets[img.path]!==img.data)throw Error('미리보기 이미지 경로가 충돌합니다.');p.assets[img.path]=img.data}
  if(isActive&&d.module==='paper'&&d.content.selected==='new'){
   const num=merged.publications[0].num;p.route.hash='paper-'+num;p.focus='paper:'+num;
  }else if(isActive&&d.module==='archive'&&d.content.id===null){
   p.focus='archive:'+merged[d.content.kind][0].num;
  }
 }
 if(memberTarget){const i=merged.members[memberGroupKey].findIndex(r=>draftEqual(r,memberTarget));if(i>=0)p.focus='member:'+i}
 p.files=Object.fromEntries(Object.entries(dataFiles).map(([k,path])=>[path,merged[k]]));
 for(const [path,value] of Object.entries(p.files))validateANMLData(path,JSON.stringify(value));
 return p;
}
function refreshRecordDraftList(){if(module==='paper')renderList();else if(module==='archive')renderArchiveList();else if(module==='gallery')renderBoardList();else if(['members','alumni','news'].includes(module))renderExtraList()}
function recordDraftFile(d){return ({paper:'publications',news:'news',members:'members',alumni:'members',gallery:'gallery',archive:d.content.kind})[d.module]||''}
function batchDraftList(){
 const d=captureCurrentDraft();
 return [...parkedAdminDrafts.values()].filter(x=>!d||draftKey(x)!==draftKey(d)).concat(d?[d]:[]);
}
function selectedBatchModules(){return [...$('adminBatchRows').querySelectorAll('.admin-batch-row input:checked')].map(x=>x.value)}
function setBatchControls(running){
 batchRunning=running;
 $('adminBatchClose').disabled=running;
 $('adminBatchSave').disabled=running||!selectedBatchModules().length;
 for(const n of $('adminBatchRows').querySelectorAll('button,input'))n.disabled=running||n.hasAttribute('data-draft-conflict');
 scheduleAdminUX();
}
function invalidateBatchPlan() {batchPlan=null;$('adminBatchSave').disabled=batchRunning||!selectedBatchModules().length;$('adminBatchIssues').textContent='';}
function openBatchDialog(onlyCurrent=false){
 if(batchRefresh){if(batchRefresh.uncertain)showUncertainBatch();else notify('저장된 변경사항을 확인하려면 최신 데이터 불러오기를 다시 실행하세요.','error');return}
 if(busy||batchRunning||pendingAdminDraft||adminDraftReadError)return;
 const drafts=batchDraftList();if(!drafts.length)return;
 invalidateBatchPlan();const root=$('adminBatchRows');root.replaceChildren();
 const grouped=new Map();for(const d of drafts){if(!grouped.has(d.module))grouped.set(d.module,[]);grouped.get(d.module).push(d)}
 for(const [m,items] of grouped){const heading=el('div','admin-batch-group'),toggle=el('input'),label=el('label');toggle.type='checkbox';toggle.dataset.batchGroup=m;toggle.checked=items.every(d=>singleDraftMatches(d)&&(!onlyCurrent||draftKey(d)===currentDraftKey()));toggle.indeterminate=!toggle.checked&&items.some(d=>draftKey(d)===currentDraftKey());label.append(toggle,document.createTextNode(' '+moduleNames[m]+' · '+items.length+'건'));heading.append(label);root.append(heading);toggle.addEventListener('change',()=>{for(const n of root.querySelectorAll('.admin-batch-row input'))if(n.dataset.batchModule===m&&!n.hasAttribute('data-draft-conflict'))n.checked=toggle.checked;invalidateBatchPlan()});
 for(const d of items){
  const row=el('div','admin-batch-row'),label=el('label'),check=el('input');
  check.type='checkbox';check.value=draftKey(d);check.dataset.batchModule=m;const conflict=!singleDraftMatches(d);check.checked=!conflict&&(!onlyCurrent||draftKey(d)===currentDraftKey());
  if(conflict){check.disabled=true;check.dataset.draftConflict='';}
  label.append(check,document.createTextNode(' '+draftTitle(d)+(conflict?' · 원본 변경 · 작성 백업에서 확인':'')));
  check.addEventListener('change',()=>{const checks=[...root.querySelectorAll('.admin-batch-row input')].filter(n=>n.dataset.batchModule===m);toggle.checked=checks.every(n=>n.checked);toggle.indeterminate=!toggle.checked&&checks.some(n=>n.checked);invalidateBatchPlan()});
  const edit=el('button','','편집 ↗');edit.type='button';if(conflict)edit.dataset.draftConflict='';edit.disabled=conflict;edit.addEventListener('click',()=>{$('adminBatchDialog').close();if(draftKey(d)!==currentDraftKey())selectParkedRecord(draftKey(d))});
  const remove=el('button','','취소');remove.type='button';remove.addEventListener('click',()=>{
   if(!confirm(draftTitle(d)+' 변경사항만 취소할까요?'))return;
   if(draftKey(d)===currentDraftKey()){const target=module;setModule(target,true)}
   else parkedAdminDrafts.delete(draftKey(d));
   refreshRecordDraftList();
   if(batchDraftList().length){persistAdminDraft();openBatchDialog()}else{clearActiveAdminDraft();$('adminBatchDialog').close()}
   scheduleAdminUX();
  });row.append(label,edit,remove);root.append(row);
 }}
 $('adminBatchSave').disabled=!selectedBatchModules().length;
 if(!$('adminBatchDialog').open)$('adminBatchDialog').showModal();
}
