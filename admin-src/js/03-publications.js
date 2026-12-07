function renderList(){if(!records)return;const q=normalize($('query').value),status=$('filter').value;const list=records.publications.filter(p=>(!$('paperLeaderOnly').checked||p.leaderProject===true)&&(!status||p.status===status)&&(!q||adminSearchText(p,()=>[p.num,p.title,p.authors,p.journal,p.year].join(' ')).includes(q))).sort((a,b)=>b.num-a.num);$('stats').textContent='전체 '+records.publications.length+'편 · Published '+records.publications.filter(p=>p.status==='published').length+'편';$('matchCount').textContent=list.length+'건';const frag=adminListRows('list');for(const p of list){frag.row(recordKey('paper',p.num),p,selected===p.num,()=>{const b=el('button','paper-row');b.type='button';const meta=el('div','meta');meta.append(el('span','','#'+p.num+' · '+p.year+(p.leaderProject===true?' · 리더과제':'')),el('span','status',p.status));const name=el('span','name');renderTitle(name,p);b.append(meta,name,el('span','muted',p.journal||'—'));b.dataset.draftKey=recordKey('paper',p.num);b.addEventListener('click',()=>choose(p.num));return b})}appendNewDraftRows(frag,'paper');frag.finish()}
function formatPaperCitation(value){return String(value??'').replace(/^(\d+)\s+\(/,'$1(').replace(/(^|,\s*)pp?(?:\.\s*|\s+)(?=\d)/gi,'$1')}
function formatPaperDate(value){return String(value??'').replace(/[-/]/g,'.')}
function values(){const fields=Object.fromEntries(fieldNames.map(k=>[k,$(k).value.trim()]));fields.date=fields.date.replace(/\./g,'-');fields.citation=formatPaperCitation(fields.citation);return {...fields,...collectTitle(),leaderProject:$('paperLeaderProject').checked,doi:normalizeDoi($('doi').value),doiAuto:$('doiAuto').checked,doiLocked:doiSyncFields.filter(doiLocked)}}
function changed(){if(module==='dashboard')return false;if(module==='labels')return labelsChanged();if(module==='home')return homeChanged();if(module==='system')return figureDraft.length>0;if(isSitePage(module))return sitePageChanged();if(module==='lectures')return lectureChanged();if(module==='seminars')return weeklyChanged();if(isBoard(module))return boardChanged();if(module==='archive')return archiveChanged();if(module==='professor')return piChanged();return module==='paper'?baseline!==null&&(JSON.stringify(values())!==baseline||!!coverData||coverRemoved):extraBaseline!==null&&(JSON.stringify(extraValues())!==extraBaseline||!!extraImageData||extraRemoved)}
function discardOK(){if(!changed())return true;if(!confirm('저장하지 않은 변경사항을 취소할까요?'))return false;clearActiveAdminDraft();return true}
function current(){return records?.publications.find(p=>p.num===selected)}
function resetCover(){coverData='';coverRemoved=false;$('coverFile').value=''}
function choose(num,force=false){
 if(busy||(!force&&!beginRecordSelection(num==='new'?'':num===null?'':recordKey('paper',num))))return;
 cancelDoiLookup();
 selected=num;activeRecordDraftKey=num===null?'':num==='new'?'paper:new:'+crypto.randomUUID():recordKey('paper',num);
 const p=current(),fresh=num==='new';
 resetCover();
 $('doi').value=p?.doi||'';
 lastDoiLookup=normalizeDoi($('doi').value);
 $('doiAuto').checked=p?.doiSync?.enabled===true||fresh;
 for(const k of doiSyncFields){
  const value=String(p?.[k]??''),sync=p?.doiSync;
  $('doi-lock-'+k).checked=Boolean(sync?.locked?.includes(k)||String(sync?.last?.[k]??'')!==value);
 }
 if(!p&&!fresh){baseline=null;$('editor').hidden=true;$('empty').hidden=false;renderList();return}
 const data=p||{year:new Date().getFullYear(),status:'submitted'};
 for(const k of fieldNames)$(k).value=k==='date'?formatPaperDate(data.date):k==='citation'?formatPaperCitation(data.citation):data[k]??'';
 setTitle(data);
 $('paperLeaderProject').checked=data.leaderProject===true;
 baseline=JSON.stringify(values());
 $('recordLabel').textContent=fresh?'신규 논문 · 저장 시 번호 자동 부여':'논문 #'+p.num;
 $('delete').disabled=fresh;
 $('editor').hidden=false;
 $('empty').hidden=true;
 updatePreview();
 renderList();
}
function safeCover(path){return typeof path==='string'&&/^covers\/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$/i.test(path)?path:''}
function showImage(id,src){const img=$(id);img.hidden=!src;if(src)img.src=previewAsset(src);else img.removeAttribute('src')}
function renderPaperCitation(target,p){
 const base=current();
 const date=formatPaperDate(p.date||(p.date===(base?.date??'')?base?.dateLabel:'')||(p.status==='published'?p.year:''));
 const details=[p.citation,date,p.publisher,p.status].filter(Boolean).join(', ');
 target.replaceChildren();
 if(p.journal)target.append(el('em','',p.impact?p.journal+' (IF='+p.impact+')':p.journal));
 if(details)target.append((p.journal?', ':'')+details);
}
function updatePreview(){updateDoiHint();const v=values(),src=coverData||(!coverRemoved?safeCover(current()?.cover):'');renderTitle($('previewTitle'),v.title?v:{title:'논문 제목'});const author= $('previewAuthors');author.replaceChildren();let pos=0;for(const m of v.authors.matchAll(/\bS\.\s*[-‐‑–]?\s*J\.\s*Hwang\b/gi)){author.append(document.createTextNode(v.authors.slice(pos,m.index)),el('strong','',m[0]));pos=m.index+m[0].length}author.append(document.createTextNode(v.authors.slice(pos)));renderPaperCitation($('previewCitation'),v);$('previewNote').textContent=v.note;showImage('coverPreview',src);showImage('previewImage',src);$('coverInfo').textContent=coverData?'새 표지 선택됨 (아직 저장되지 않음)':src?'기존 표지 연결됨':'이미지 없음';$('dirty').textContent=changed()?'저장되지 않은 변경사항':'';$('save').disabled=!!pendingDoiLookup||(selected!=='new'&&!changed())}
function validate(v){if(v.doi&&!validDoi(v.doi))throw Error('유효한 DOI를 입력하세요.');if(v.doi&&records.publications.some(p=>p.num!==selected&&normalizeDoi(p.doi)===v.doi))throw Error('이미 등록된 DOI입니다.');if(!v.title||!v.authors)throw Error('제목과 저자는 필수입니다.');if(!/^\d{4}$/.test(v.year)||+v.year<1900||+v.year>2199)throw Error('연도를 확인하세요.');if(v.impact&&!/^\d+(?:\.\d+)?$/.test(v.impact))throw Error('IF는 숫자로 입력하세요.');if(v.date){if(!/^\d{4}-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/.test(v.date))throw Error('출판일은 YYYY.MM 또는 YYYY.MM.DD 형식이어야 합니다.');if(v.date.length===10){const date=new Date(v.date+'T00:00:00Z');if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==v.date)throw Error('유효한 출판일을 입력하세요.')}}if(v.url){let u;try{u=new URL(v.url)}catch{throw Error('논문 URL이 올바르지 않습니다.')}if(!['https:','http:'].includes(u.protocol)||u.username||u.password||/\s|…/.test(v.url))throw Error('유효한 HTTP(S) 논문 주소를 입력하세요.')}if(!['submitted','revised','accepted','in press','published'].includes(v.status))throw Error('출판 상태를 확인하세요.')}
function buildRecord(v,base,num){const {doi,doiAuto,doiLocked,...fields}=v;const p={...(base||{}),...fields,num,year:Number(v.year)};if(p.leaderProject!==true)delete p.leaderProject;if(!p.impact)delete p.impact;if(doi){p.doi=doi;p.doiSync={enabled:doiAuto,locked:doiLocked,last:Object.fromEntries(doiSyncFields.map(k=>[k,p[k]??'']))}}else{delete p.doi;delete p.doiSync}if(!p.titleRuns.length)delete p.titleRuns;if(!base||base.date!==v.date)p.dateLabel=formatPaperDate(v.date);if(!base||base.url!==v.url){delete p.directLink;delete p.linkKind;if(v.url){if(/^https?:\/\/scholar\.google\.com\/scholar(?:\?|$)/i.test(v.url))p.linkKind='scholar-search';else p.directLink=true}}if(coverRemoved)delete p.cover;if(coverData)p.cover='covers/paper-admin-'+num+'.webp';return p}
async function commitData(next,latest,message,img,onProgress=null,batchAttempt=null){
 const progress=onProgress;onProgress=(stage,n,total)=>{publishSaveProgress(stage,n,total);progress?.(stage,n,total)};
 if(publishJob?.writing){publishJob.failedStage=1;publishRender('saving','데이터 저장을 준비하고 있습니다. 페이지를 닫지 마세요.')}
 validateData(next);const previous=JSON.parse(latest.snapshot),tree=[];
 authorizeReferenceChanges(previous,next);
 for(const [k,path] of Object.entries(dataFiles)){if(JSON.stringify(next[k])!==JSON.stringify(previous[k])){const content=encodeData(next[k]);validateANMLData(path,content);if(new TextEncoder().encode(content).length>=990000)throw Error(path+' 파일이 읽기 한도에 근접했습니다. 연도별 분리가 필요합니다.');tree.push({path,mode:'100644',type:'blob',content})}}
 if(workerVersion>=7){
  if(latest.legacy||latest.canActivate)throw Error('데이터 분리 전환이 필요합니다.');
  const images=[],uploads=Array.isArray(img)?img:img?[img]:[];
  for(const image of uploads){onProgress?.('upload',images.length,uploads.length);const upload=await gh('/upload','POST',{path:image.path,data:image.data});images.push(upload.receipt);onProgress?.('uploaded',images.length,uploads.length)}
  if(!tree.length&&!images.length)throw Error('저장할 변경사항이 없습니다.');
  onProgress?.('commit',images.length,uploads.length);
  const body={head:latest.head,message,files:tree.map(({path,content})=>({path,content})),images};
  const saved=batchAttempt
   ?await sendTrackedWrite('/save',body,batchAttempt.journal,draftReceiptKey())
   :await trackedDirectWrite('/save',body,{draft:! /^(Generate|Convert|Finalize) /.test(message)});
  publishSaved(saved.sha);return saved.sha;
 }
 if(latest.legacy)tree.push({path:'content.js',mode:'100644',type:'blob',content:serialize(latest.src,next)});
 else if(latest.canActivate)tree.push({path:'content.js',mode:'100644',type:'blob',content:'/* ANML_SPLIT_ACTIVE_V2 — Editable records are stored in data/*.json. Public renderer: site-content.js. */\n'});
 const uploads=Array.isArray(img)?img:img?[img]:[];let uploaded=0;
 for(const image of uploads){onProgress?.('upload',uploaded,uploads.length);const blob=await gh('/git/blobs','POST',{content:image.data.split(',')[1],encoding:'base64'});tree.push({path:image.path,mode:'100644',type:'blob',sha:blob.sha});onProgress?.('uploaded',++uploaded,uploads.length)}
 if(!tree.length)throw Error('저장할 변경사항이 없습니다.');
 onProgress?.('commit',uploaded,uploads.length);
 const currentCommit=await gh('/git/commits/'+latest.head);
 const tr=await gh('/git/trees','POST',{base_tree:currentCommit.tree.sha,tree});const commit=await gh('/git/commits','POST',{message,tree:tr.sha,parents:[latest.head]});await gh('/git/refs/heads/'+branch,'PATCH',{sha:commit.sha,force:false});publishSaved(commit.sha);return commit.sha
}
$('activateSplit').addEventListener('click',async()=>{if(busy||!splitCanActivate||!discardOK())return;if(!confirm('분리된 데이터 파일을 사용하도록 전환할까요? 기존 데이터는 그대로 유지됩니다.'))return;setBusy(true);notify('데이터 구조 전환 중…');let commit='';try{const latest=await readLatest();if(!latest.canActivate||latest.sha!==sourceSha)throw Error('최신 데이터를 다시 불러오세요.');commit=await commitData(latest.data,latest,'Finalize split data storage',null);install(await readLatest());setBusy(false);setModule(module,true);notify('데이터 분리 전환 완료.','success',commit)}catch(e){notify(e.message,'error',commit)}finally{setBusy(false)}});
// Batch review uses the same draft validation and records the result before any write.
function savePreparationContext(preparation){
 if(preparation?.batch!==true)return {prep:null,report:notify};
 return {
  prep:preparation,
  report(message,type){if(type==='error')preparation.error=message}
 };
}
function recordPreparedSave(preparation,data,images=null){
 if(!preparation)return false;
 preparation.result={data,images};
 return true;
}
async function save(remove=false,preparation=null){const {prep,report}=savePreparationContext(preparation);if(remove&&!prep&&parkedAdminDrafts.size){notify('다른 메뉴에 작성 중인 변경사항을 먼저 저장 또는 취소한 뒤 삭제하세요.','error');return;}if(busy||selected===null||!records||(!remove&&pendingDoiLookup))return;let v=values();if(!remove){try{validate(v)}catch(e){report(e.message,'error');return}}const base=current();if(remove&&(!base||!prep&&!confirm('#'+base.num+' 논문을 삭제할까요? GitHub 커밋 이력에는 남습니다.')))return;if(!remove&&!prep&&!confirm('이 변경사항을 공개 홈페이지에 반영할까요?'))return;cancelDoiLookup();if(!prep){publishBegin();publishJob.writing=true;setBusy(true);}report('GitHub에 저장 중…');let committed='';let num=selected;try{const latest=prep?prep.latest:await readLatest();assertAdminWriteScope(latest);const next=latest.data;if(remove){next.publications=next.publications.filter(p=>p.num!==num)}else{if(num==='new')num=Math.max(0,...next.publications.map(p=>p.num))+1;const p=buildRecord(v,base,num);const idx=next.publications.findIndex(x=>x.num===num);if(idx<0)next.publications.unshift(p);else next.publications[idx]=p}const img=!remove&&coverData?{path:'covers/paper-admin-'+num+'.webp',data:coverData}:null;if(recordPreparedSave(prep,latest.data,img))return;committed=await commitData(next,latest,(remove?'Delete':base?'Update':'Add')+' publication #'+num,img);const refreshed=await readLatest();install(refreshed);baseline=null;resetCover();setBusy(false);choose(remove?null:num,true);report('저장 완료. GitHub Pages 배포 후 반영됩니다.','success',committed)}catch(e){report(committed?'커밋은 생성됐지만 재조회하지 못했습니다. 최신 데이터를 불러오세요. '+e.message:e.message,'error',committed)}finally{if(!prep)setBusy(false);if(selected!==null)updatePreview()}}
async function reload(){if(busy||batchRunning)return;if(batchRefresh)return refreshCommittedBatch();if(parkedAdminDrafts.size){notify('다른 메뉴에 보관된 변경사항을 먼저 저장하거나 취소하세요.','error');return}if(!discardOK())return;cancelDoiLookup();if(module==='paper'&&selected!==null)updatePreview();setBusy(true,false);notify('최신 데이터 확인 중…');try{const latest=await readLatest();install(latest);baseline=null;resetCover();setBusy(false);if(module==='dashboard')renderAdminDashboard();else if(module==='paper')choose(typeof selected==='number'?selected:null,true);else if(module==='labels')loadLabels();else if(module==='home')loadHome();else if(module==='professor')loadPI();else if(module==='archive')loadArchive(false);else if(module==='lectures')loadLectures();else if(isSitePage(module))loadSitePage();else if(module==='system'){resetFileHistory();figureDraft=[];maintenanceResult=null;renderMaintenance();await scanMaintenance()}else if(module==='seminars')loadWeekly($('weeklyTerm').value);else if(isBoard(module))boardChoose(null,true);else extraChoose(null,true);notify('최신 데이터 로드 완료.','success')}catch(e){notify(e.message,'error')}finally{setBusy(false)}}
async function logout(){
 if(busy||batchRunning)return;if(parkedAdminDrafts.size&&!confirm('다른 메뉴에 보관 중인 작성 내용도 있습니다. 모두 취소하고 로그아웃할까요?'))return;if(!discardOK())return;
 closeRenderedPreview();
 cancelDoiLookup();
 setBusy(true);
 try{
  const response=await fetch('/logout',{method:'POST',cache:'no-store'});
  if(!response.ok)throw Error('로그아웃 실패');
 }catch(error){
  notify(error.message,'error');
  return;
 }finally{
  setBusy(false);
 }
 parkedAdminDrafts.clear();records=null;source='';sourceSha='';installedHead='';adminReadCache.clear();baseline=null;selected=null;
 resetCover();setTitle({title:''});$('list').replaceChildren();clearExtra();setModule('paper',true);
 $('workspace').hidden=true;$('login').hidden=false;$('editor').hidden=true;$('empty').hidden=false;sessionRole='';showAuthState('login');
 clearTimeout(publishCollapseTimer);stopDeployWatch();deployWatch=null;publishJob=null;deployRemember();$('deployProgress').hidden=true;pendingAdminDraft=null;adminDraftReadError='';clearActiveAdminDraft();adminDraftAccount='';$('adminDraftRecovery').hidden=true;if(visualWindow&&!visualWindow.closed){visualWindow.postMessage({type:'ANML_VISUAL_END'},visualSite)}if(adminChannel){adminChannel.postMessage({type:'logout',id:adminTabId});adminChannel.close();adminChannel=null}visualWindow=null;visualPreview=false;clearTimeout(visualReadyTimer);notify('로그아웃 완료.','success');
}
async function optimizeUpload(file,kind){
 const limits={gallery:[1600,350000,10000000,.86],cover:[900,250000,15000000,.92],portrait:[900,200000,15000000,.92],facility:[1600,350000,15000000,.9],research:[4000,2500000,15000000,.96]};
 const [max,cap,inputCap,quality]=limits[kind];
 if(!file||file.size>inputCap)throw Error('원본 이미지 용량 제한을 초과했습니다.');
 if(/\.svgz?$/i.test(file.name)||file.type==='image/svg+xml')throw Error('SVG는 PNG 등 래스터 이미지로 변환하세요.');
 if(file.type&&!file.type.startsWith('image/')&&file.type!=='application/octet-stream')throw Error('이미지 파일을 선택하세요.');
 let bitmap;
 try{bitmap=await createImageBitmap(file)}catch{throw Error('이 브라우저에서 읽을 수 없는 이미지 형식입니다. JPG 또는 PNG로 변환해 주세요.')}
 try{
  const canvas=document.createElement('canvas'),widths=[max,Math.round(max*.88),Math.round(max*.75),Math.round(max*.6)],qualities=kind==='research'?[quality,.94,.92,.90]:[quality,.82,.74,.66,.58];
  for(const width of widths){
   const scale=Math.min(1,width/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('이미지 변환 실패');
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   for(const q of qualities){const data=canvas.toDataURL('image/webp',q);if(!data.startsWith('data:image/webp;base64,'))throw Error('WebP 변환을 지원하는 최신 Chrome 또는 Edge를 사용하세요.');if(imageByteLength(data)<=cap)return data;}
  }
  throw Error('이미지를 '+Math.round(cap/1000)+'KB 이하로 줄일 수 없습니다. 더 작은 이미지를 선택하세요.');
 }finally{bitmap.close()}
}
async function readCover(){const file=$('coverFile').files[0];if(!file||busy)return;setBusy(true);try{coverData=await optimizeUpload(file,'cover');coverRemoved=false;updatePreview();notify('WebP 표지 준비 완료 · '+Math.ceil(imageByteLength(coverData)/1000)+'KB','success')}catch(e){notify(e.message,'error')}finally{setBusy(false);updatePreview()}}
function validDateParts(value){
 const parts=value?.['date-parts']?.[0];
 if(!Array.isArray(parts)||parts.length<1)return null;
 const [year,month,day]=parts;
 if(!Number.isInteger(year)||year<1900||year>2199)return null;
 if(parts.length>1&&(!Number.isInteger(month)||month<1||month>12))return null;
 if(parts.length>2&&(!Number.isInteger(day)||day<1||day>new Date(Date.UTC(year,month,0)).getUTCDate()))return null;
 return parts.slice(0,3);
}
function cleanMetadata(value){
 return String(value??'').replace(/<\/?[^>]+>/g,'').replace(/&amp;/g,'&').trim();
}
function authorInitials(given){
 return String(given??'').trim().split(/\s+/).filter(Boolean).map(word=>
  word.split(/[-‐‑–]/).filter(Boolean).map(part=>part[0].toUpperCase()+'.').join('-')
 ).join(' ');
}
function doiUrl(doi){
 return 'https://doi.org/'+doi.split('/').map(encodeURIComponent).join('/');
}
function metadata(m){
 const print=validDateParts(m['published-print']),online=validDateParts(m['published-online']),published=validDateParts(m.published);
 const parts=print||online||published||validDateParts(m.issued);
 const shortJournal=cleanMetadata(m['short-container-title']?.[0]),fullJournal=cleanMetadata(m['container-title']?.[0]);
 const volume=cleanMetadata(m.volume),issue=cleanMetadata(m.issue),page=cleanMetadata(m.page).replace(/^pp?(?:\.\s*|\s+)(?=\d)/i,'')||cleanMetadata(m['article-number']);
 let authors='';
 if(Array.isArray(m.author))authors=m.author.map(a=>a&&(
  cleanMetadata(a.name)||[authorInitials(a.given),cleanMetadata(a.family)].filter(Boolean).join(' ')
 )).filter(Boolean).join(', ');
 return {
  title:cleanMetadata(m.title?.[0]),authors,journal:shortJournal||fullJournal,publisher:cleanMetadata(m.publisher),
  year:parts?.[0],
  date:parts?.length>1?parts.map((n,i)=>i?String(n).padStart(2,'0'):String(n)).join('-'):'',
  citation:[volume+(issue?'('+issue+')':''),page].filter(Boolean).join(', '),
  status:print||(volume&&page&&(online||published))?'published':online||published?'in press':'',
  url:doiUrl(m.DOI),completeCitation:Boolean(volume&&page),journalNames:[shortJournal,fullJournal].filter(Boolean),
 };
}
const journalKey=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
function archiveImpact(records,journal,year,aliases,selected){
 const names=new Set(aliases.map(journalKey).filter(Boolean)),matches=new Map();
 if(!names.has(journalKey(journal))||!year)return '';
 for(const record of records){
  if(record.num===selected||String(record.year)!==String(year)||!names.has(journalKey(record.journal)))continue;
  // Use imported and manually maintained values as references, not values filled by a previous lookup.
  if(record.doi&&!record.legacyId&&!record.doiSync?.locked?.includes('impact'))continue;
  const value=String(record.impact??'').trim();
  if(/^\d+(?:\.\d+)?$/.test(value)&&!matches.has(Number(value)))matches.set(Number(value),value);
 }
 return matches.size===1?matches.values().next().value:'';
}
async function lookup(force=false){
 if(busy||selected===null)return;
 const doi=normalizeDoi($('doi').value);
 if(!validDoi(doi)){if(force)notify('유효한 DOI를 입력하세요.','error');return}
 if(pendingDoiLookup?.doi===doi||(!force&&lastDoiLookup===doi))return;
 cancelDoiLookup();
 lastDoiLookup=doi;
 if(!doiLocked('url'))$('url').value=doiUrl(doi);
 const request={doi,controller:new AbortController()};
 let timedOut=false,timeoutTimer=0;
 pendingDoiLookup=request;
 $('lookup').disabled=true;
 updatePreview();
 notify('Crossref 조회 중…');
 try{
  timeoutTimer=setTimeout(()=>{timedOut=true;request.controller.abort()},20000);
  const signal=request.controller.signal;
  const res=await fetch('https://api.crossref.org/works/'+encodeURIComponent(doi),{cache:'no-store',credentials:'omit',redirect:'error',signal});
  if(!res.ok)throw Error('Crossref 조회 실패: '+res.status);
  const m=(await res.json()).message;
  if(pendingDoiLookup!==request)return;
  if(!m||normalizeDoi(m.DOI)!==doi||m.type!=='journal-article')throw Error('DOI와 일치하는 학술지 논문 정보가 없습니다.');
  const next=metadata(m),draft=values();
  for(const k of doiSyncFields){
   const value=next[k];
   if(doiLocked(k)||value===undefined||value==='')continue;
   if(k==='status'&&paperStatusRank[value]<=paperStatusRank[draft.status])continue;
   if(k==='citation'&&draft.citation&&!next.completeCitation)continue;
   if(k==='date'&&draft.date&&value.length<draft.date.length)continue;
   if(k==='title'){if(value!==draft.title)setTitle({title:value});continue}
   $(k).value=k==='date'?formatPaperDate(value):value;
  }
  const journal=$('journal').value,year=$('year').value;
  const contextChanged=journalKey(journal)!==journalKey(draft.journal)||year!==draft.year;
  const impact=!doiLocked('impact')&&(!draft.impact||contextChanged)
   ?archiveImpact(records.publications,journal,year,next.journalNames,selected):'';
  if(!doiLocked('impact')&&(impact||contextChanged))$('impact').value=impact;
  $('doi').value=doi;
  notify(impact?'서지 정보를 불러왔습니다. IF는 같은 저널·출판연도의 연구실 기록에서 가져왔습니다.':'서지 정보를 불러왔습니다. 검토 후 저장하세요.','success');
 }catch(e){
  if(pendingDoiLookup===request)notify(timedOut?'Crossref 응답 시간이 초과되었습니다. 다시 시도하세요.':e.message,'error');
 }finally{
  clearTimeout(timeoutTimer);
  if(pendingDoiLookup===request){cancelDoiLookup();updatePreview()}
 }
}

