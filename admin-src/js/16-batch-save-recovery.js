/* BEGIN GENERATED ANML REFERENCE CONTRACT */
function brokenAdminReferences(data,today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())){
 const homeNewsKey=r=>String(r.id||r.legacyId||'');
 const plainInline=v=>String(v??'').replace(/<\/?(?:sub|sup|i)>/g,'');
 const weeklySlots=['research1','research2','journal'];
 function weeklyName(p){return typeof p==='string'?p:p?.ko||p?.en||''}
 function weeklyNameKey(v){return String(v||'').normalize('NFKC').toLowerCase().replace(/[\s.\-‐‑–—·'’]+/g,'')}
 function weeklyAliases(p){return [...new Set((typeof p==='string'?[p]:[p?.ko,p?.en]).map(weeklyNameKey).filter(Boolean))]}
 function sameWeeklyPerson(a,b){const keys=weeklyAliases(a);return keys.length>0&&weeklyAliases(b).some(k=>keys.includes(k))}
 const issues=new Map(),p=data.professor,home=p.homepage||{};
 const papers=new Set(data.publications.filter(x=>['published','in press'].includes(x.status)).map(x=>String(x.num)));
 const news=new Set(data.news.map(homeNewsKey));
 const add=(id,label,detach)=>issues.set(id,{label,detach});
 const checkList=(owner,field,valid,key,id,label)=>{
  const values=owner?.[field]||[];
  for(const item of values){
   if(valid(item))continue;
   const value=key(item);
   add(JSON.stringify([id,value]),label(item),()=>{owner[field]=owner[field].filter(candidate=>key(candidate)!==value)});
  }
 };
 checkList(home,'featured',r=>papers.has(String(r.num)),r=>String(r.num),'home.featured',r=>'메인 페이지 › 대표 연구 › 논문 #'+r.num);
 if(['manual','pinned'].includes(home.recent?.mode))checkList(home.recent,'ids',id=>papers.has(String(id)),String,'home.recent',id=>'메인 페이지 › 최근 논문 › #'+id);
 if(['manual','pinned'].includes(home.news?.mode))checkList(home.news,'ids',id=>news.has(String(id)),String,'home.news',id=>'메인 페이지 › 공지 및 소식 › '+id);
 checkList(home.gallery,'photos',photo=>data.gallery.some(album=>String(album.id)===String(photo.albumId)&&album.images.includes(photo.image)),
  photo=>JSON.stringify([String(photo.albumId),photo.image]),'home.gallery',photo=>'메인 페이지 › 구성원 및 갤러리 › '+photo.image);
 const research=p.sitePages?.research;
 for(const [tab,fields] of [['연구실 연구분야',research?.fields],['리더연구과제',research?.leader?.fields]]){
  for(const [i,field] of (fields||[]).entries()){
   const topic=field.topicId||field.frameworkRole||field.ko||field.en||i;
   const label='연구 분야 › '+tab+' › '+plainInline(field.ko||field.en||'주제 '+(i+1));
   checkList(field,'paperNums',num=>papers.has(String(num)),String,[tab,topic],num=>label+' › 관련 논문 #'+num);
   for(const [j,row] of (field.detailSections||[]).entries()){
    const heading=plainInline(row.ko||row.en||'소주제 '+(j+1));
    checkList(row,'paperNums',num=>papers.has(String(num)),String,[tab,topic,j],num=>label+' › '+heading+' › 관련 논문 #'+num);
   }
  }
 }
 const people=['research-professor','postdoc','student','researcher'].flatMap(k=>data.members[k]||[]);
 const slots={research1:'연구 발표 1',research2:'연구 발표 2',journal:'논문 발표'};
 for(const r of data.seminars){
  if(r.status==='off'||r.date<today)continue;
  for(const k of weeklySlots){
   const name=weeklyName(r[k]);
   if(name&&!people.some(person=>sameWeeklyPerson(person,r[k])))add(JSON.stringify(['seminar',r.id||r.date,k,name]),'세미나 일정 › '+r.date+' › '+slots[k]+' › '+name,()=>{r[k]=''});
  }
 }
 return issues;
}
function introducedReferenceIssues(base,next,today){
 const old=brokenAdminReferences(base,today);
 return [...brokenAdminReferences(next,today)].filter(([key])=>!old.has(key)).map(([,issue])=>issue);
}
/* END GENERATED ANML REFERENCE CONTRACT */
function validateReferenceChanges(base,next){
 const issues=introducedReferenceIssues(base,next);
 if(issues.length)throw Error('복원하면 연결이 끊깁니다. 연결된 공개 위치에서 먼저 해제하거나 교체하세요.\n'+issues.map(issue=>issue.label).join('\n'));
}
function authorizeReferenceChanges(base,next){
 const issues=introducedReferenceIssues(base,next);
 if(!issues.length)return;
 const list=issues.map(issue=>'• '+issue.label).join('\n');
 if(!confirm('이 변경으로 아래 공개 연결이 끊깁니다. 해당 연결을 해제하고 변경사항을 같은 커밋에 저장할까요?\n\n'+list+'\n\n취소하면 저장하지 않습니다. 교체하려면 관련 관리 메뉴에서 새 항목을 선택하세요.'))throw Error('연결 해제와 저장을 취소했습니다. 작성 내용은 유지됩니다.');
 for(const issue of issues)issue.detach();
}
function validateBatchCandidate(base,next){
 validateData(next);
 for(const [k,path] of Object.entries(dataFiles))if(!draftEqual(base[k],next[k]))validateANMLData(path,encodeData(next[k]));
}
async function prepareBatchDraft(d){
 if(!singleDraftMatches(d))throw Error('원본 또는 관련 데이터가 변경되었습니다.');
 applyAdminDraft(d);
 const issues=collectAdminReview().map(x=>describeSaveIssue(x,d.module));
 if(issues.some(x=>x.level==='error'))return {issues};
 const prep={batch:true,latest:{data:draftCopy(records),sha:sourceSha,legacy:false,canActivate:false}};
 const fn=({paper:save,news:saveExtra,members:saveExtra,alumni:saveExtra,archive:saveArchive,gallery:saveBoard,seminars:saveWeekly,lectures:saveLectures,professor:savePI,labels:saveLabels,home:saveHome,introduction:saveSitePage,research:saveSitePage,facilities:saveSitePage})[d.module];
 if(['paper','news','members','alumni','archive','gallery'].includes(d.module))await fn(false,prep);else await fn(prep);
 if(!prep.result){issues.push({module:d.module,key:draftKey(d),level:'error',message:prep.error||'저장 조건을 충족하지 않습니다.',context:''});return {issues}}
 return {issues,data:prep.result.data,images:prep.result.images};
}
async function reviewBatch(){
 if(busy||batchRunning||adminRecoveryAuthBlocked)return;
 if(module==='paper'&&pendingDoiLookup||module==='seminars'&&$('weeklyRows').querySelector('[aria-invalid="true"]')){$('adminBatchIssues').textContent='현재 입력 중인 DOI 또는 발표자를 먼저 확인하세요.';return}
 persistAdminDraft();
 const selected=selectedBatchModules(),drafts=batchDraftList(),active=captureCurrentDraft(),start=module;
 if(!selected.length){$('adminBatchIssues').textContent='저장할 항목을 선택하세요.';return}
 invalidateBatchPlan();setBatchControls(true);const messages=[],blocking=[],warnings=[];let errors=0,merged=draftCopy(records),uploads=new Map();
 try{
  for(const d of drafts.filter(x=>selected.includes(draftKey(x)))){
   try{
    const p=await prepareBatchDraft(d);
    for(const x of p.issues){messages.push((x.level==='error'?'수정 필수':'확인 권장')+' · '+moduleNames[d.module]+' · '+x.message+(x.context?' ('+x.context+')':''));if(x.level==='error'){errors++;blocking.push(x)}else {
     const label=d.module==='paper'?draftTitle(d):moduleNames[d.module];
     warnings.push(label+'\n   '+x.message+(x.context?' ('+x.context+')':''));
    }}
    if(!p.data)continue;
    const images=draftCopy(Array.isArray(p.images)?p.images:p.images?[p.images]:[]);
    merged=mergeDraftRecord(records,merged,p.data,d,images);
    if(d.module==='paper'&&d.content.values.doi&&merged.publications.filter(r=>normalizeDoi(r.doi)===d.content.values.doi).length>1){errors++;blocking.push({module:d.module,key:draftKey(d),level:'error',message:'다른 작성 중인 논문과 DOI가 중복됩니다.',fieldId:'doi',context:''});continue}
    for(const image of images){if(uploads.has(image.path)&&uploads.get(image.path).data!==image.data)throw Error('이미지 경로 충돌');uploads.set(image.path,image)}
   }catch(e){errors++;messages.push('수정 필수 · '+moduleNames[d.module]+' · '+e.message);blocking.push({module:d.module,key:draftKey(d),level:'error',message:e.message,context:''})}
  }
  if(!errors){
   validateBatchCandidate(records,merged);
   const writes=Object.keys(dataFiles).filter(k=>!draftEqual(records[k],merged[k]));
   const linked=introducedReferenceIssues(records,merged);
   if(linked.length)messages.push('저장 시 연결 해제 확인 · '+linked.map(issue=>issue.label).join(' / '));
   if(uploads.size>160)throw Error('한 번에 저장할 이미지는 최대 160개입니다. 메뉴를 나누어 저장하세요.');
   if(!writes.length&&!uploads.size)throw Error('저장할 실제 변경사항이 없습니다.');
   batchPlan={selected,base:sourceSha,original:draftCopy(records),data:merged,images:[...uploads.values()],drafts:draftCopy(drafts),start,active,warnings};
   messages.unshift('검수 완료 · '+selected.length+'개 항목 · '+writes.length+'개 데이터 파일 · 이미지 '+uploads.size+'개');
  }
 }catch(e){errors++;messages.push('수정 필수 · '+e.message);blocking.push({level:'error',message:e.message,context:''})}
 finally{
  try{if(active)applyAdminDraft(active);else setModule(start,true)}
  catch(e){errors++;batchPlan=null;messages.push('작성 화면 복원 오류 · '+e.message);if(active)parkedAdminDrafts.set(draftKey(active),active)}
  if(errors)batchPlan=null;
  $('adminBatchIssues').textContent=messages.join('\n');
  setBatchControls(false);persistAdminDraft();
  if(blocking.length)showSaveErrors(blocking);
 }
 return !!batchPlan;
}
// A partial save may shift member/news indexes. Re-identify remaining records
// against the confirmed saved data and rebuild their preview on the new base.
function rebaseRemainingDraft(d,original,expected,fresh,originalSha){
 const scope=adminScope(d.module,d.content?.kind);
 if(!adminScopeMatches(d.base,originalSha,scope))return d;
 if(!scope.every(k=>draftEqual(expected[k],fresh.data[k])))return d;
 const settings=settingsDraftSource(d.module,original.professor);
 if(settings!==undefined&&!draftEqual(original.professor,fresh.data.professor))return rebaseSettingsDraft(d,fresh);
 const copy=draftCopy(d),c=copy.content,k=recordDraftFile(copy);
 if(k&&['news','members','alumni'].includes(copy.module)&&c.selected.index>=0){
  const oldRows=k==='news'?original.news:original.members[c.selected.category];
  const newRows=k==='news'?fresh.data.news:fresh.data.members[c.selected.category];
  const oldIndex=c.selected.index,old=oldRows[oldIndex];
  const matches=newRows.map((r,i)=>draftEqual(r,old)?i:-1).filter(i=>i>=0);
  if(matches.length!==1)return d;
  const index=matches[0];
  if(k==='members'&&c.values.category===c.selected.category&&Number(c.values.order)===oldIndex+1)c.values.order=String(index+1);
  c.selected.index=index;copy.key=extraKey(copy.module,c.selected);
 }
 if(k==='members'&&c.selected.index<0&&c.values.category!=='alumni'&&Number(c.values.order)===original.members[c.values.category].length+1)c.values.order=String(fresh.data.members[c.values.category].length+1);
 if(k&&['paper','archive','gallery'].includes(copy.module)){
  const id=copy.module==='archive'?c.id:c.selected,field=copy.module==='paper'?'num':'id';
  if(id!==null&&id!=='new'&&!draftEqual(original[k].find(r=>r[field]===id),fresh.data[k].find(r=>r[field]===id)))return d;
 }
 copy.base=fresh.sha;delete copy.preview;delete copy.previewError;return copy;
}
// Use the exact JSON bytes sent to GitHub to describe the committed baseline.
async function committedDraftVersion(latest,next){
 const hashes=latest.sha.split(':');
 await Promise.all(Object.keys(dataFiles).map(async(k,i)=>{
  if(draftEqual(latest.data[k],next[k]))return;
  const body=encodeData(next[k]),bytes=new TextEncoder(),size=bytes.encode(body).length;
  const digest=await crypto.subtle.digest('SHA-1',bytes.encode('blob '+size+'\0'+body));
  hashes[i+1]=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
 }));
 return hashes.join(':');
}
function rebuildParkedPreviews(drafts){
 for(const d of drafts){if(d.preview||!singleDraftMatches(d))continue;try{applyAdminDraft(d);d.preview=makeDraftPreviewData()}catch(e){d.previewError=e.message}}
 return drafts;
}
function storeParkedDrafts(drafts){
 parkedAdminDrafts.clear();
 for(const draft of drafts){
  let d=draft;
  // A conflicted index can now belong to an independently restored row.
  if(!singleDraftMatches(d)&&drafts.some(other=>other!==d&&draftKey(other)===draftKey(d)))d={...d,key:draftKey(d)+':conflict:'+crypto.randomUUID()};
  parkedAdminDrafts.set(draftKey(d),d);
 }
}
async function refreshCommittedBatch(){
 const job=batchRefresh;
 if(!job||busy||batchRunning)return;
 if(job.direct)return resolveDirectWrite(job);
 if(job.uncertain)return resolveUncertainBatch(job);
 setBusy(true);
 try{
  const fresh=await readLatest();
  install(fresh);
  setBusy(false);
  storeParkedDrafts(rebuildParkedPreviews([...parkedAdminDrafts.values()].map(d=>rebaseUnchangedRecord(d,fresh))));
  batchRefresh=null;setModule(job.start,true);
  const pending=firstParkedFor(job.start)||[...parkedAdminDrafts.values()].find(singleDraftMatches);
  const stale=[...parkedAdminDrafts.values()].filter(d=>!singleDraftMatches(d)).length;
  notify('선택한 '+job.count+'개 항목 저장 완료.'+(stale?' · 원본이 변경된 초안 '+stale+'건은 작성 백업에서 확인하세요.':''),'success',job.commit);
  if(pending)openParkedAdminDraft(draftKey(pending));
  await persistAdminDraft();
 }catch(e){
  notify('커밋은 생성됐지만 최신 데이터를 다시 읽지 못했습니다. 상단의 최신 데이터 불러오기로 다시 확인하세요. '+e.message,'error',job.commit);
 }finally{setBusy(false);scheduleAdminUX()}
}
function verifyWriteResult(result,journal){
 if(!isCommitSHA(result?.sha)||(journal.prepared&&journal.prepared.sha!==result.sha)||
  (journal.kind==='restore'&&result.previous!==journal.baseHead)||
  (journal.kind==='delete'&&result.deleted!==journal.paths.length)){
  throw Error('저장 응답의 커밋 또는 작업 결과가 올바르지 않습니다.');
 }
 return result;
}
async function publishTrackedWrite(journal){
 const result=await withAuthTimeout(45000,signal=>gh('/write/commit','POST',{ticket:journal.prepared.ticket},signal));
 return verifyWriteResult(result,journal);
}
async function sendTrackedWrite(path,body,journal,key){
 const request={...body};
 if(path==='/save')request.message=(journal.kind?'ANML write ':'ANML batch ')+journal.transaction+' '+body.message;
 if(path==='/maintenance/restore')request.label=('ANML write '+journal.transaction+' '+(body.label||'')).trim().slice(0,100);
 if(adminPreparedWrites){
  // The prepare endpoint never moves main, even when its response is lost.
  let prepared;
  try{prepared=await withAuthTimeout(120000,signal=>gh(path+'?prepare=1','POST',request,signal))}
  catch(e){throw Error(e.message+' · 저장 준비 단계에서 중단되었습니다. 초안으로 다시 저장할 수 있습니다.')}
  verifyWriteResult(prepared,journal);
  if(typeof prepared.ticket!=='string'||!prepared.ticket)throw Error('저장을 확정할 확인 정보를 받지 못했습니다.');
  journal.prepared={sha:prepared.sha,ticket:prepared.ticket};
 }
 // Record the exact commit before the first request that can move main.
 sessionStorage.setItem(key,JSON.stringify(journal));
 try{
  return journal.prepared
   ?await publishTrackedWrite(journal)
   :verifyWriteResult(await withAuthTimeout(120000,signal=>gh(path,'POST',request,signal)),journal);
 }catch(e){
  const status=Number(String(e.message).match(/^GitHub (\d{3}):/)?.[1]);
  if(!journal.prepared&&status>=400&&status<500&&status!==408&&status!==429){try{sessionStorage.removeItem(key)}catch{}}
  else e.saveOutcomeUnknown=true;
  throw e;
 }
}
function clearDirectWrite(){
 directWrite=null;
 try{sessionStorage.removeItem(directWriteKey())}catch{}
}
async function trackedDirectWrite(path,body,options={}){
 if(batchRefresh||directWrite&&!directWrite.journal.commit)throw Error('기존 저장 결과를 먼저 확인하세요.');
 if(pendingAdminDraft||adminDraftReadError)throw Error('기존 임시 작성 내용을 먼저 복구하거나 작성 백업을 내려받으세요.');
 const transaction=crypto.randomUUID(),draft=options.draft?captureCurrentDraft():null;
 if(draft){
  draftTransaction=transaction;await persistAdminDraft();
  if(!lastDraftJSON||JSON.parse(lastDraftJSON).transaction!==transaction){draftTransaction='';throw Error('저장 전에 초안을 보관하지 못했습니다. 작성 백업을 내려받은 후 다시 시도하세요.')}
 }
 const kind=path==='/maintenance/delete'?'delete':path==='/maintenance/restore'?'restore':'save';
 const journal={pending:true,kind,transaction,baseHead:body.head,start:module,selected:draft?[draftKey(draft)]:[],offsets:[],...(kind==='delete'?{paths:body.paths.slice()}:kind==='restore'?{path:body.path,source:body.source}:{})};
 const job={journal,recovery:draft?captureAdminDraft():null,direct:true,uncertain:true};
 // A previous acknowledged maintenance batch must not be mistaken for this one.
 directWrite=null;
 try{
  const result=await sendTrackedWrite(path,body,journal,directWriteKey());
  journal.commit=result.sha;directWrite=job;
  try{sessionStorage.setItem(directWriteKey(),JSON.stringify(journal))}catch{}
  return result;
 }catch(e){
  if(!e.saveOutcomeUnknown){clearDirectWrite();draftTransaction='';throw e}
  directWrite=job;batchRefresh=job;
  if(!publishJob?.writing)publishBegin();
  showUncertainBatch();
  // Resolve a lost response automatically when evidence is immediately available.
  // If the read fails, leave the journal and allow only read-only reconciliation.
  let outcome;try{outcome=await findBatchOutcome(journal)}catch{}
  if(outcome?.commit){
   journal.commit=outcome.commit;batchRefresh=null;
   try{sessionStorage.setItem(directWriteKey(),JSON.stringify(journal))}catch{}
   return {sha:outcome.commit,...(kind==='restore'?{previous:body.head}:kind==='delete'?{deleted:body.paths.length}:{})};
  }
  if(outcome?.notCommitted){batchRefresh=null;clearDirectWrite();draftTransaction='';throw Error('해당 저장 요청이 반영되지 않았음을 확인했습니다. 최신 데이터를 확인하세요.')}
  throw Error('저장 결과 확인 중');
 }
}
async function resolveDirectWrite(job,retry=false){
 if(busy||batchRunning)return;
 setBusy(true);showUncertainBatch();
 try{
  const outcome=isCommitSHA(job.journal.commit)?{commit:job.journal.commit}:await resolveWriteOutcome(job.journal,retry);
  if(outcome.pending){showUncertainBatch('아직 저장 여부를 확정할 수 없습니다. 다시 저장하지 마세요. 최신 데이터 불러오기로 확인하세요.');return}
  const fresh=await withAuthTimeout(45000,signal=>readLatest(signal));
  // On successful reconciliation, discard only the confirmed saved draft.
  // On rejection retain/rebase the original draft for explicit user review.
  if(adminDraftReadError&&!job.recovery)throw Error('기존 작성 백업을 불러오지 못했습니다. 새로고침해 복구하세요.');
  install(fresh);if(outcome.commit&&job.recovery)rememberBatchReceipt(job.journal,outcome.commit);batchRefresh=null;draftTransaction='';clearDirectWrite();setBusy(false);
  pendingAdminDraft=null;
  if(job.recovery){
   const receipt=outcome.commit?{transaction:job.journal.transaction,commit:outcome.commit,selected:job.journal.selected,offsets:[]}:null;
   pendingAdminDraft=prepareDraftRecovery(job.recovery,receipt);
  }
  const start=job.journal.start;
  setModule(start==='system'&&sessionRole!=='owner'?'dashboard':start,true);
  showAdminDraftOffer();
  if(start==='system'){$('maintenanceProgress').hidden=true;$('systemStatus').textContent='최신 저장소를 확인했습니다. 이미지 정리를 계속하려면 이미지 참조 검사를 다시 실행하세요.'}
  if(outcome.commit){notify('저장 결과 확인 완료. 중복 저장하지 않았습니다.'+(start==='system'?' 확인된 요청(배치)만 완료되었으며, 남은 작업은 최신 검사 결과를 확인하세요.':''),'success',outcome.commit)}
  else{$('deployProgress').hidden=true;notify('해당 요청이 반영되지 않았음을 확인했습니다. 남은 초안을 확인한 뒤 다시 진행하세요.')}
  // Maintenance scanning is explicit after recovery; never scan just to open the module.
 }catch(e){showUncertainBatch('저장 결과 조회에 실패했습니다. 다시 저장하지 마세요. '+e.message)}
 finally{setBusy(false);scheduleAdminUX()}
}
async function findBatchOutcome(journal){
 return withAuthTimeout(20000,async signal=>{
  const ref=await gh('/git/ref/heads/'+branch,'GET',undefined,signal),head=ref.object?.sha;
  if(!isCommitSHA(head)||!isCommitSHA(journal.baseHead))throw Error('최신 커밋을 확인하지 못했습니다.');
  const prepared=journal.prepared?.sha;
  if(isCommitSHA(prepared)){
   if(head===prepared)return {commit:prepared};
   if(head===journal.baseHead)return {pending:true,canRetry:true};
   const comparison=await gh('/compare/'+prepared+'...'+head,'GET',undefined,signal);
   if(!isCommitSHA(comparison.merge_base_commit?.sha))throw Error('저장된 커밋의 이력을 확인하지 못했습니다.');
   return comparison.merge_base_commit.sha===prepared?{commit:prepared}:{notCommitted:true};
  }
  if(head===journal.baseHead)return {pending:true};
  let cursor=head;
  for(let n=0;n<32&&cursor!==journal.baseHead;n++){
   const commit=await gh('/git/commits/'+cursor,'GET',undefined,signal);
   if(commit.sha!==cursor||!Array.isArray(commit.parents)||!isCommitSHA(commit.parents[0]?.sha))throw Error('커밋 이력을 확인하지 못했습니다.');
   if(commit.parents.length===1&&commit.parents[0].sha===journal.baseHead){
    const message=String(commit.message||'');
    if(message.startsWith((journal.kind?'ANML write ':'ANML batch ')+journal.transaction+' '))return {commit:cursor};
    if(journal.kind==='restore'&&message.startsWith('Restore '+journal.path+' · ANML write '+journal.transaction+' '))return {commit:cursor};
    // Existing Worker does not accept a custom delete title. Confirm the exact
    // intended effect using the direct child, complete compare, and paths.
    if(journal.kind==='delete'&&message.split('\n')[0]==='Remove '+journal.paths.length+' unreferenced image files'){
     const diff=await gh('/compare/'+journal.baseHead+'...'+cursor,'GET',undefined,signal);
     if(diff.total_commits!==1||diff.commits?.[0]?.sha!==cursor||!Array.isArray(diff.files))throw Error('삭제 파일 이력을 확인하지 못했습니다.');
     const expected=new Set(journal.paths);
     if(diff.files.length===expected.size&&diff.files.every(f=>f.status==='removed'&&expected.delete(f.filename))&&!expected.size)return {commit:cursor};
    }
   }
   cursor=commit.parents[0].sha;
  }
  // The original request is fenced out once a different commit advances main.
  // If history is incomplete, keep the pending state instead of guessing.
  return cursor===journal.baseHead?{notCommitted:true}:{pending:true};
 });
}
async function resolveWriteOutcome(journal,retry){
 const outcome=await findBatchOutcome(journal);
 if(!retry||!outcome.canRetry)return outcome;
 try{return {commit:(await publishTrackedWrite(journal)).sha}}
 catch(e){
  if(!/^GitHub 409:/.test(e.message))throw e;
  const latest=await findBatchOutcome(journal);
  if(latest.pending)throw e;
  return latest;
 }
}
function showUncertainBatch(detail='최신 커밋에서 저장 결과를 확인하고 있습니다.'){
 if(!publishJob)publishBegin();
 const prepared=batchRefresh?.journal.prepared;
 publishJob.writing=false;
 publishRender('verifying',detail+(prepared?' 아래 버튼으로 결과를 확인하고 같은 요청만 이어서 저장할 수 있습니다.':''));
 if(prepared)$('publishRecovery').textContent='결과 확인 후 같은 요청 재시도';
 notify('저장 결과 확인 중 · 최신 데이터 불러오기로 조회할 수 있습니다.');
 scheduleAdminUX();
}
function rememberBatchReceipt(journal,commit){
 try{sessionStorage.setItem(draftReceiptKey(),JSON.stringify({transaction:journal.transaction,commit,selected:journal.selected,offsets:journal.offsets}))}catch{}
}
async function finishConfirmedBatch(job,commit){
 rememberBatchReceipt(job.journal,commit);
 draftTransaction='';
 storeParkedDrafts(job.rebased);
 batchRefresh={commit,start:job.journal.start,count:job.journal.selected.length};
 batchPlan=null;if($('adminBatchDialog').open)$('adminBatchDialog').close();setBatchControls(false);setBusy(false);setModule(job.journal.start,true);
 const savedBackup=persistAdminDraft();
 setBusy(true);await savedBackup;setBusy(false);
 await refreshCommittedBatch();
}
async function resolveUncertainBatch(job,retry=false){
 if(busy||batchRunning)return;
 setBusy(true);showUncertainBatch();
 try{
  const outcome=await resolveWriteOutcome(job.journal,retry);
  if(outcome.pending){showUncertainBatch('아직 저장 결과를 확정할 수 없습니다. 작성 내용은 보존됩니다. 최신 데이터 불러오기로 다시 확인하세요.');return}
  if(outcome.commit){
   if(job.recovery){
    const fresh=await readLatest();install(fresh);rememberBatchReceipt(job.journal,outcome.commit);batchRefresh=null;draftTransaction='';setBusy(false);
    pendingAdminDraft=null;pendingAdminDraft=prepareDraftRecovery(job.recovery);showAdminDraftOffer();
    notify('저장 결과 확인 완료. 남은 초안만 복구할 수 있습니다.','success',outcome.commit);
   }else{setBusy(false);await finishConfirmedBatch(job,outcome.commit)}
  }else{
   // Another commit has advanced main without this request. Preserve all
   // drafts; rebase only records whose original data remains unchanged.
   const fresh=await readLatest();
   try{sessionStorage.removeItem(draftReceiptKey())}catch{}
   batchRefresh=null;draftTransaction='';install(fresh);setBusy(false);
   if(job.recovery){pendingAdminDraft=null;pendingAdminDraft=prepareDraftRecovery(job.recovery);showAdminDraftOffer()}
   else{
    storeParkedDrafts(rebuildParkedPreviews(job.drafts.map(d=>rebaseUnchangedRecord(d,fresh))));
    setModule(job.journal.start,true);const next=firstParkedFor(job.journal.start)||[...parkedAdminDrafts.values()].find(singleDraftMatches);
    if(next)openParkedAdminDraft(draftKey(next));
    await persistAdminDraft();
   }
   $('deployProgress').hidden=true;notify('해당 저장 요청이 반영되지 않았음을 확인했습니다. 보존된 초안을 확인한 뒤 다시 저장하세요.');
  }
 }catch(e){showUncertainBatch('저장 결과 조회에 실패했습니다. 작성 내용은 유지됩니다. 최신 데이터 불러오기로 다시 확인하세요. '+e.message)}
 finally{setBusy(false);scheduleAdminUX()}
}
async function saveBatch(){
 const plan=batchPlan;if(!plan||busy||batchRunning||batchRefresh||adminRecoveryAuthBlocked)return;
 const notice=plan.warnings?.length
  ?'\n\n확인 권장 사항 '+plan.warnings.length+'건 (저장 가능)\n'+plan.warnings.map((warning,i)=>(i+1)+'. '+warning).join('\n\n')
  :'';
 if(!confirm('선택한 '+plan.selected.length+'개 항목을 한 번에 저장하고 공개 홈페이지에 반영할까요?'+notice))return;
 hideSaveErrors();
 const transaction=crypto.randomUUID();draftTransaction=transaction;
 const backup=persistAdminDraft();let attempt=null;
 setBatchControls(true);setBusy(true);publishBegin();publishJob.subject='여러 메뉴 변경사항 저장';publishJob.writing=true;
 try{
  await backup;
  if(!lastDraftJSON||JSON.parse(lastDraftJSON).transaction!==transaction)throw Error('저장 요청 전 작성 내용을 임시 보관하지 못했습니다. 작성 백업을 내려받은 뒤 다시 시도하세요.');
  const latest=await readLatest();
  for(const d of plan.drafts.filter(x=>plan.selected.includes(draftKey(x))))if(!adminScopeMatches(d.base,latest.sha,adminScope(d.module,d.content?.kind)))throw Error('같은 데이터 또는 관련 데이터가 다른 관리자에 의해 변경되었습니다. 초안은 유지됩니다.');
  const next=mergeAdminDraftValue(plan.original,latest.data,plan.data);
  authorizeReferenceChanges(latest.data,next);
  validateBatchCandidate(latest.data,next);
  const expected={data:next,sha:await committedDraftVersion(latest,next)};
  const remaining=plan.drafts.filter(d=>!plan.selected.includes(draftKey(d)));
  const rebased=remaining.map(d=>rebaseRemainingDraft(d,plan.original,next,expected,plan.base));
  const offsets=rebased.map((d,i)=>{
   const original=remaining[i];
   const base=draftEqual(d.content.data,original.content.data)?d.base:original.base;
   return [draftKey(original),{key:draftKey(d),base,index:d.content.selected?.index,order:d.content.values?.order}];
  });
  attempt={journal:{pending:true,transaction,baseHead:latest.head,selected:plan.selected,offsets,start:plan.start},rebased,drafts:plan.drafts};
  const commit=await commitData(next,latest,'Update '+[...new Set(plan.drafts.filter(d=>plan.selected.includes(draftKey(d))).map(d=>d.module))].join(', ')+' content in one batch',plan.images,null,attempt);
  await finishConfirmedBatch(attempt,commit);
 }catch(e){
  batchPlan=null;setBatchControls(false);
  if(attempt&&e.saveOutcomeUnknown){
   batchRefresh={...attempt,uncertain:true};if($('adminBatchDialog').open)$('adminBatchDialog').close();
   setBusy(false);showUncertainBatch();await resolveUncertainBatch(batchRefresh);
  }else{
   setBusy(false);draftTransaction='';
   $('adminBatchIssues').textContent='저장 실패 · '+e.message;notify(e.message,'error');persistAdminDraft();
  }
 }finally{setBusy(false);setBatchControls(false);scheduleAdminUX()}
}
$('adminBatchOpen').addEventListener('click',()=>openBatchDialog());
$('adminBatchClose').addEventListener('click',()=>{if(!batchRunning){invalidateBatchPlan();$('adminBatchDialog').close()}});
$('adminBatchDialog').addEventListener('cancel',e=>{if(batchRunning)e.preventDefault();else invalidateBatchPlan()});
$('adminBatchSave').addEventListener('click',async()=>{if(await reviewBatch())await saveBatch()});
function captureCurrentDraft(){
 if(!adminDraftAccount||!adminSaveIds[module]||!changed())return null;
 let content;
 if(module==='paper')content={selected,values:values(),coverData,coverRemoved};
 else if(['members','alumni','news'].includes(module))content={selected:extraSelected,values:extraValues(),photo:extraImageData,removed:extraRemoved};
 else if(module==='archive')content={kind:archiveKind,id:archiveId,data:archiveDraft};
 else if(module==='gallery')content={selected:boardSelected,values:boardValues(),photos:boardPhotos};
 else if(module==='seminars')content={data:weeklyDraft,term:$('weeklyTerm').value};
 else if(module==='lectures')content={data:lectureDraft};
 else if(module==='professor')content={data:piDraft,photo:piPhotoData};
 else if(module==='labels')content={data:labelsDraft};
 else if(module==='home')content={data:homeDraft,images:[...homeImages.entries()]};
 else if(isSitePage(module))content={data:sitePageDraft,images:[...sitePageImages.entries()]};
 if(!content)return null;
 return JSON.parse(JSON.stringify({version:1,account:adminDraftAccount,module,key:currentDraftKey(),base:sourceSha,content,basis:recordRecoveryBasis(module,content),previewKey:currentPreviewTarget(),time:Date.now()}));
}
function captureAdminDraft(){
 const active=captureCurrentDraft(),parked=[...parkedAdminDrafts.values()].filter(d=>!active||draftKey(d)!==draftKey(active));
 const primary=active||parked.shift();if(!primary)return null;
 return {...primary,parked,focusModule:module,transaction:draftTransaction,time:Date.now()};
}
function persistAdminDraft(){
 clearTimeout(adminDraftTimer);adminDraftTimer=0;
 if(pendingAdminDraft||adminDraftReadError||!adminDraftAccount||batchRunning||batchRefresh?.uncertain)return;
 try{
  const draft=captureAdminDraft();if(!draft){if(lastDraftJSON||queuedDraftJSON)clearActiveAdminDraft();return;}
  const stable=JSON.stringify({...draft,time:0});
  if(stable===queuedDraftJSON)return adminDraftQueue;
  if(stable===lastDraftJSON&&!queuedDraftJSON&&adminDraftStatus.startsWith('이 탭'))return;
  const revision=++adminDraftRevision,account=adminDraftAccount,key=adminDraftKey();
  const snapshot=JSON.parse(stable);snapshot.time=draft.time;
  const finish=()=>{if(!snapshot.transaction)try{sessionStorage.removeItem(draftReceiptKey())}catch{}};
  const hasImages=/data:image\/[a-z0-9.+-]+;base64,/i.test(stable),useDB=hasImages||stable.length>300000;
  if(!useDB){
   queuedDraftJSON='';
   sessionStorage.setItem(key,JSON.stringify(snapshot));finish();
   lastDraftJSON=stable;
   removeAdminDraftImages(account);
   setAdminDraftStatus('이 탭에 임시 보관됨');
   return;
  }
  // Store a single atomic snapshot with JSON metadata and binary image blobs.
  queuedDraftJSON=stable;setAdminDraftStatus((hasImages?'이미지 포함 ':'')+'임시 보관 중… 완료 후 새로고침하세요');
  return queueAdminDraftTask(async()=>{
   if(revision!==adminDraftRevision||account!==adminDraftAccount)return;
   try{
    const slot=adminDraftSlot(true,account),packed=packAdminDraft(snapshot);
    await adminDraftDBAction('readwrite',store=>store.put(packed,slot));
    if(revision!==adminDraftRevision||account!==adminDraftAccount)return;
    sessionStorage.setItem(key,JSON.stringify({version:2,account,slot,time:snapshot.time}));finish();
    lastDraftJSON=stable;
    setAdminDraftStatus('이 탭에 '+(hasImages?'이미지 포함 ':'')+'임시 보관됨');
   }catch{
    if(revision!==adminDraftRevision||account!==adminDraftAccount)return;
    // A small draft can still be saved in the original storage if IndexedDB is unavailable.
    try{
     sessionStorage.setItem(key,JSON.stringify(snapshot));finish();lastDraftJSON=stable;
     removeAdminDraftImages(account);
     setAdminDraftStatus('이 탭에 임시 보관됨 (기존 저장소)');
    }catch{
     setAdminDraftStatus('최신 작성 내용 임시 보관 실패 · 기존 백업이 최신 상태가 아닐 수 있습니다. 작성 백업을 내려받으세요');
    }
   }finally{if(revision===adminDraftRevision&&account===adminDraftAccount)queuedDraftJSON=''}
  }).catch(()=>{});
 }catch{queuedDraftJSON='';setAdminDraftStatus('최신 작성 내용 임시 보관 실패 · 작성 백업을 내려받으세요')}
}
function scheduleAdminDraft(){
 if(adminDraftTimer||pendingAdminDraft||adminDraftReadError||!adminDraftAccount||busy||batchRunning)return;
 adminDraftTimer=setTimeout(persistAdminDraft,650);
}
function clearActiveAdminDraft(){
 if(batchRunning||batchRefresh?.uncertain)return;
 if(parkedAdminDrafts.size){lastDraftJSON='';queuedDraftJSON='';adminDraftRevision++;scheduleAdminDraft();return}
 clearTimeout(adminDraftTimer);adminDraftTimer=0;
 if(pendingAdminDraft||adminDraftReadError)return;
 adminDraftRevision++;queuedDraftJSON='';lastDraftJSON='';adminDraftStatus='';
 if(adminDraftAccount){
  try{sessionStorage.removeItem(adminDraftKey());sessionStorage.removeItem(draftReceiptKey())}catch{}
  removeAdminDraftImages(adminDraftAccount);
 }
}
function singleDraftMatches(d){return !!d&&d.version===1&&d.account===adminDraftAccount&&adminSaveIds[d.module]&&adminScopeMatches(d.base,sourceSha,adminScope(d.module,d.content?.kind))}
function settingsDraftSource(m,p){
 if(m==='professor'||m==='labels')return p;
 if(m==='lectures')return p.lectures||[];
 if(m==='home')return homeSettingsDraft(p);
 if(m==='research')return {...p.sitePages.research,_frameworkLabels:labFrameworkLabels(p.siteLabels)};
 if(m==='introduction'||m==='facilities')return p.sitePages[m];
}
function rebaseSettingsDraft(d,fresh){
 if(d.basis===undefined)return d;
 try{
  const latest=settingsDraftSource(d.module,fresh.data.professor);
  const data=mergeAdminDraftValue(d.basis,latest,d.content.data);
  const copy={...d,base:fresh.sha,basis:draftCopy(latest),content:{...d.content,data}};
  delete copy.preview;delete copy.previewError;
  return copy;
 }catch{return d}
}
function recordRecoveryBasis(m,c){
 if(m==='paper'&&typeof c.selected==='number')return records.publications.find(r=>r.num===c.selected);
 if(m==='archive'&&c.id!==null)return records[c.kind].find(r=>r.id===c.id);
 if(m==='gallery'&&c.selected!=='new')return records.gallery.find(r=>r.id===c.selected);
 if(m==='news'&&c.selected.index>=0)return records.news[c.selected.index];
 return settingsDraftSource(m,records.professor);
}
function rebaseUnchangedRecord(d,fresh){
 if(singleDraftMatches(d)||!d.basis||fresh.legacy||fresh.canActivate||d.base.split(':')[0]!==fresh.sha.split(':')[0])return d;
 const scope=adminScope(d.module,d.content?.kind);
 if(scope.includes('professor')&&scope.filter(k=>k!=='professor').every(k=>adminScopeMatches(d.base,fresh.sha,[k])))return rebaseSettingsDraft(d,fresh);
 const k=recordDraftFile(d),rows=fresh.data[k];
 if(!Array.isArray(rows))return d;
 const matches=rows.reduce((found,row,i)=>{if(draftEqual(row,d.basis))found.push(i);return found},[]);
 if(matches.length!==1)return d;
 const copy={...d,base:fresh.sha};delete copy.preview;delete copy.previewError;
 if(d.module==='news'){copy.content=draftCopy(d.content);copy.content.selected.index=matches[0];copy.key=extraKey(copy.module,copy.content.selected)}
 return copy;
}
function recoveryItems(d){return [d,...(Array.isArray(d.parked)?d.parked:[])].map(({parked,transaction,focusModule,...item})=>item)}
function prepareDraftRecovery(d,explicitReceipt=undefined){
 let items=recoveryItems(d);
 let receipt=explicitReceipt;if(receipt===undefined)try{receipt=JSON.parse(sessionStorage.getItem(draftReceiptKey())||'null')}catch{}
 if(d.transaction&&receipt?.transaction===d.transaction&&isCommitSHA(receipt.commit)&&Array.isArray(receipt.offsets)&&Array.isArray(receipt.selected)){
  const changes=new Map(receipt.offsets);
  items=items.filter(item=>!receipt.selected.includes(draftKey(item))).map(item=>{
   const change=changes.get(draftKey(item));if(!change)return item;
   item.key=change.key;item.base=change.base;
   if(change.index!==undefined)item.content.selected.index=change.index;
   if(change.order!==undefined)item.content.values.order=change.order;
   delete item.preview;delete item.previewError;return item;
  });
 }
 items=items.map(item=>rebaseUnchangedRecord(item,{data:records,sha:sourceSha}));
 const [first,...parked]=items;
 if(!first){clearActiveAdminDraft();return null}
 return {...first,parked};
}
async function loadAdminDraftOffer(){
 pendingAdminDraft=null;lastDraftJSON='';queuedDraftJSON='';adminDraftStatus='';adminDraftReadError='';
 let directJournal=null;try{directJournal=JSON.parse(sessionStorage.getItem(directWriteKey())||'null')}catch{}
 try{
  let d=JSON.parse(sessionStorage.getItem(adminDraftKey())||'null');
  if(d?.version===2){
   if(d.account!==adminDraftAccount||!validAdminDraftSlot(d.slot,adminDraftAccount))throw Error('현재 계정의 이미지 임시 보관 정보와 일치하지 않습니다.');
   const pointer=d,record=await adminDraftDBAction('readonly',store=>store.get(pointer.slot));
   d=await unpackAdminDraft(record);
   if(d?.version!==1||d.account!==adminDraftAccount||!adminSaveIds[d.module]||!d.content)throw Error('저장된 작성 내용이 올바르지 않습니다.');
   // If copying fails (e.g. quota), keep the old pointer intact and allow download/recovery
   // from the loaded snapshot. Later edits still write only to a new document-owned slot.
   try{await forkAdminDraftRecord(pointer,record)}catch{}
  }
  if(directJournal?.pending&&['save','delete','restore'].includes(directJournal.kind)&&isCommitSHA(directJournal.baseHead)&&typeof directJournal.transaction==='string'&&Array.isArray(directJournal.selected)&&Object.hasOwn(moduleNames,directJournal.start)){
   const recovery=d?.version===1&&d.account===adminDraftAccount&&adminSaveIds[d.module]&&d.content?d:null;
   directWrite={journal:directJournal,recovery,direct:true,uncertain:true};batchRefresh=directWrite;pendingAdminDraft=recovery;showAdminDraftOffer();return
  }
  if(d?.version===1&&d.account===adminDraftAccount&&adminSaveIds[d.module]&&d.content){
   let journal;try{journal=JSON.parse(sessionStorage.getItem(draftReceiptKey())||'null')}catch{}
   if(journal?.pending&&d.transaction===journal.transaction&&isCommitSHA(journal.baseHead)&&Array.isArray(journal.selected)&&Array.isArray(journal.offsets)){
    let outcome;try{outcome=await findBatchOutcome(journal)}catch{}
    if(outcome?.commit){try{const fresh=await readLatest();install(fresh);rememberBatchReceipt(journal,outcome.commit)}catch{outcome=null}}
    if(outcome?.notCommitted){try{sessionStorage.removeItem(draftReceiptKey())}catch{}}
    else if(!outcome?.commit){batchRefresh={journal,uncertain:true,recovery:d};pendingAdminDraft=d;showAdminDraftOffer();return}
   }
   pendingAdminDraft=prepareDraftRecovery(d);
  }
 }catch(e){adminDraftReadError='임시 작성 내용을 불러오지 못했습니다. '+e.message+' 새로고침하여 다시 시도하거나 기존 임시 내용을 삭제하세요.';if(directJournal?.pending&&isCommitSHA(directJournal.baseHead)){directWrite={journal:directJournal,direct:true,uncertain:true};batchRefresh=directWrite}}
 showAdminDraftOffer();
}
function showAdminDraftOffer(){
 const d=pendingAdminDraft;$('adminDraftRecovery').hidden=!d&&!adminDraftReadError;
 $('adminDraftDiscard').disabled=!!batchRefresh?.uncertain;
 $('adminDraftDownload').disabled=!d;
 if(!d){$('adminDraftRestore').disabled=true;if(adminDraftReadError)$('adminDraftInfo').textContent=adminDraftReadError;return;}
 const items=recoveryItems(d),safe=items.filter(singleDraftMatches).length,conflicts=items.length-safe;
 $('adminDraftInfo').textContent='이어서 편집할 수 있는 초안 '+safe+'건'+(conflicts?' · 원본 변경으로 적용할 수 없는 초안 '+conflicts+'건 · 작성 백업에서 확인하세요.':'');
 $('adminDraftRestore').disabled=safe===0||!!batchRefresh?.uncertain;if(batchRefresh?.uncertain)$('adminDraftInfo').textContent='저장 결과 확인 중 · 최신 데이터 불러오기로 조회할 수 있습니다. '+(batchRefresh.journal.prepared?'아래 저장 진행 화면에서 같은 요청을 재시도할 수 있습니다. ':'')+'작성 백업은 내려받을 수 있습니다.';
}
function downloadAdminDraft(d){
 if(!d){notify('백업할 작성 내용이 없습니다.','error');return}
 const url=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'}));
 const a=el('a');a.href=url;a.download='ANML21-draft-'+d.module+'-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function restoreAdminDraft(){
 const d=pendingAdminDraft;if(busy||!d||batchRefresh?.uncertain)return;
 const items=recoveryItems(d),active=items.find(singleDraftMatches);if(!active)return;
 if(changed()&&!confirm('현재 작성 중인 내용 대신 이전 임시 작성 내용을 불러올까요?'))return;
 try{
  storeParkedDrafts(rebuildParkedPreviews(items.filter(item=>item!==active)));
  applyAdminDraft(active);
  refreshRecordDraftList();
  pendingAdminDraft=null;lastDraftJSON='';showAdminDraftOffer();persistAdminDraft();notify('복구할 수 있는 초안을 열었습니다. 원본이 변경된 항목은 작성 백업에서 확인할 수 있습니다.','success');scheduleAdminUX();
 }catch(e){notify('임시 작성 내용을 완전히 복구하지 못했습니다. 작성 백업을 이용하세요. '+e.message,'error')}
}
function applyAdminDraft(d){
 const c=JSON.parse(JSON.stringify(d.content));if(module!==d.module||!recordDraftModules.has(d.module))setModule(d.module,true);else{lastPreviewEdit=null;closeRenderedPreview();cancelDoiLookup()}
  if(module==='paper'){
   choose(c.selected,true);for(const k of fieldNames)if(k!=='title')$(k).value=k==='date'?formatPaperDate(c.values[k]):c.values[k]??'';
   setTitle(c.values);$('doi').value=c.values.doi||'';$('doiAuto').checked=!!c.values.doiAuto;$('paperLeaderProject').checked=!!c.values.leaderProject;
   for(const k of doiSyncFields)$('doi-lock-'+k).checked=(c.values.doiLocked||[]).includes(k);
   coverData=c.coverData||'';coverRemoved=!!c.coverRemoved;updatePreview();
  }else if(['members','alumni','news'].includes(module)){
   extraChoose(c.selected,true);const v=c.values;
   if(module==='news'){for(const [id,k] of [['newsCategory','category'],['newsDate','date'],['newsEndDate','endDate'],['newsEn','title'],['newsKo','ko'],['newsUrl','url']]){$(id).value=v[k]||'';refreshInlineEditor($(id))}}
   else{
    $('memberCategory').value=v.category;$('memberCategory').dataset.previous=v.category;configureMemberCategory(v.category,v.role||'',true);
    for(const [id,k] of [['memberOrder','order'],['memberEn','en'],['memberKo','ko'],['memberEmail','email'],['memberNation','nation'],['memberGrade','grade'],['alumniDestination','destination']])$(id).value=v[k]||'';
    $('memberOrder').readOnly=v.category==='alumni'&&c.selected.category!=='alumni';$('alumniHistory').replaceChildren();for(const h of v.history||[])addHistoryRow(h);
   }
   extraImageData=c.photo||'';extraRemoved=!!c.removed;updateExtraPreview();
  }else if(module==='archive'){archiveKind=c.kind;loadArchive(false);chooseArchive(c.id,c.data)}
  else if(module==='gallery'){boardChoose(c.selected,true);for(const [k,id] of Object.entries(boardFields))$(id).value=c.values[k]||'';boardPhotos=c.photos;renderBoardPhotos();updateBoard()}
  else if(module==='seminars'){weeklyDraft=c.data;refreshWeeklyTerms(c.term);renderWeekly()}
  else if(module==='lectures'){lectureDraft=c.data;renderLectures()}
  else if(module==='professor'){loadPI(c)}
  else if(module==='labels'){labelsDraft=c.data;renderLabels()}
  else if(module==='home'){homeDraft=c.data;if(!Object.hasOwn(homeDraft,'citationMetrics')&&records.professor.citationMetrics!==undefined)homeDraft.citationMetrics=draftCopy(records.professor.citationMetrics);homeDraft.sectionLabels=homeSectionLabels(homeDraft.sectionLabels||records.professor.siteLabels);homeImages.clear();for(const [key,value] of c.images||[])homeImages.set(key,value);renderHome()}
  else if(isSitePage(module)){sitePageDraft=c.data;if(module==='research')sitePageDraft._frameworkLabels=labFrameworkLabels({...records.professor.siteLabels,...sitePageDraft._frameworkLabels});sitePageImages.clear();for(const [key,value] of c.images||[])sitePageImages.set(key,value);renderSitePage()}
  if(recordDraftModules.has(module)&&draftKey(d)!==d.module)activeRecordDraftKey=draftKey(d);
  if(d.previewKey)lastPreviewEdit={module,key:d.previewKey,row:null,list:d.previewKey.endsWith(':list')};
  scheduleAdminUX();
}
$('adminDraftRestore').addEventListener('click',restoreAdminDraft);
$('adminDraftDownload').addEventListener('click',()=>downloadAdminDraft(pendingAdminDraft));
$('adminDraftBackup').addEventListener('click',()=>downloadAdminDraft(captureAdminDraft()));
$('adminDraftDiscard').addEventListener('click',()=>{if(batchRefresh?.uncertain)return;if(!confirm('임시 작성 내용을 삭제할까요?'))return;pendingAdminDraft=null;adminDraftReadError='';clearActiveAdminDraft();showAdminDraftOffer();scheduleAdminDraft()});
window.addEventListener('beforeunload',persistAdminDraft);
window.addEventListener('pagehide',persistAdminDraft);
document.addEventListener('visibilitychange',()=>{if(document.hidden)persistAdminDraft()});


