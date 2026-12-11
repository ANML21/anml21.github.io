/* Visual navigation is an explicit, authenticated-admin-initiated public preview tab.
   It never transfers tokens, full records, unpublished papers or personal records. */
let visualSite='https://anml21.github.io';
const adminPublicOrigin=()=>isolatedPreviewOrigin||(workerVersion>=13?location.origin:'https://anml21.github.io');
const adminAsset=path=>(workerVersion>=13?'/admin-assets/':'/')+String(path).replace(/^\//,'');
const previewAsset=src=>workerVersion>=13&&safeCover(src)?adminAsset(src):src;
let adminChannel=null;
const adminTabId=crypto.randomUUID();
const adminRememberKey='anml21-admin-visited-v1',adminReturnKey='anml21-admin-return-v1';
let rememberLegacyWindow=null,rememberLegacyNonce='';
function returnToPublicAfterAuth(){
 try{if(sessionStorage.getItem('anml21-bridge-edit')){sessionStorage.removeItem(adminReturnKey);return false}const raw=sessionStorage.getItem(adminReturnKey);if(!raw)return false;sessionStorage.removeItem(adminReturnKey);const u=new URL(raw,location.origin);if(u.origin!==location.origin||!['/','/index.html','/section.html'].includes(u.pathname))return false;for(const key of ['anml-admin-entry','anml-admin-remember','anml-edit','anml-focus'])u.searchParams.delete(key);u.searchParams.set('anml-admin-entry','1');location.replace(u.href);return true}catch{return false}
}
$('adminRememberLegacy').addEventListener('click',()=>{if(!sessionRole||workerVersion<13)return;rememberLegacyNonce=crypto.randomUUID();const u=new URL('https://anml21.github.io/');u.searchParams.set('anml-admin-remember',rememberLegacyNonce);rememberLegacyWindow=window.open(u.href,'_blank');$('adminRememberStatus').textContent=rememberLegacyWindow?'기존 홈페이지에서 버튼 등록을 확인합니다.':'팝업 차단을 해제한 뒤 다시 시도하세요.';});
window.addEventListener('message',event=>{if(event.origin!=='https://anml21.github.io'||event.source!==rememberLegacyWindow||!sessionRole||$('workspace').hidden||!rememberLegacyNonce||event.data?.nonce!==rememberLegacyNonce)return;if(event.data.type==='ANML_ADMIN_HISTORY_REQUEST'){event.source.postMessage({type:'ANML_ADMIN_HISTORY_CONFIRMED',nonce:rememberLegacyNonce},event.origin)}else if(event.data.type==='ANML_ADMIN_HISTORY_SAVED'){rememberLegacyNonce='';$('adminRememberStatus').textContent=event.data.ok?'기존 홈페이지의 관리자 진입 버튼이 등록되었습니다.':'브라우저 저장소에 기록할 수 없습니다.';}});
function enableUnifiedAdmin(){
 visualSite=adminPublicOrigin();
 document.querySelector('header a').href=visualSite+'/';
 $('adminDirectGuide').hidden=workerVersion<13;
 $('adminDirectSite').href=visualSite+'/';
 if(workerVersion<13||adminChannel||typeof BroadcastChannel!=='function')return;
 try{window.name='anml21Admin';adminChannel=new BroadcastChannel('anml21-admin-navigation-v1');
 adminChannel.onmessage=event=>{const d=event.data;if(!sessionRole||$('workspace').hidden||!d||typeof d!=='object')return;
 if(d.type==='discover'){adminChannel.postMessage({type:'present',request:d.request,id:adminTabId,active:document.hasFocus()});return}
 if(d.type!=='edit'||d.id!==adminTabId||typeof d.target!=='string'||d.target.length>=200)return;
 const ok=navigateVisualAdmin(d.target);try{window.focus()}catch{}adminChannel.postMessage({type:'result',request:d.request,ok});};
 }catch{}
}
let visualWindow=null,visualTarget='',visualPreview=false,visualTimer=0,visualLastPayload='',visualReadyTimer=0;
// Preview is an immutable, local-only draft snapshot. No write API is used.
let renderedPreviewWindow=null,renderedPreviewNonce='',renderedPreviewSnapshot=null,renderedPreviewTimer=0;
let lastPreviewEdit=null;
// The sticky section indicator is a different UI concern from the last edited record.
function rememberPreviewEdit(event){
 if(busy||!sessionRole)return;
 const node=event.target.closest?.('[data-visual-target],[data-preview-edit-target]'),key=node?.dataset.previewEditTarget||node?.dataset.visualTarget;
 if(!key||!key.startsWith(module+':'))return;
 if(event.type==='pointerdown'&&!event.target.closest('button'))return;
 if(event.target.closest('.admin-visual-actions,#adminSaveBar'))return;
 lastPreviewEdit={module,key,row:node.researchRow||node.editorLocationRow||null,list:key.endsWith(':list')};
}
for(const type of ['input','change','pointerdown','dragstart'])$('workspace').addEventListener(type,rememberPreviewEdit,true);
function currentPreviewTarget(){
 const last=lastPreviewEdit;
 if(!last||last.module!==module)return '';
 if(last.row){
  const node=[...$('workspace').querySelectorAll('[data-visual-target],[data-preview-edit-target]')].find(n=>(n.researchRow||n.editorLocationRow)===last.row&&String(n.dataset.previewEditTarget||n.dataset.visualTarget).endsWith(':list')===last.list&&!n.closest('[hidden]'));
  return node?.dataset.previewEditTarget||node?.dataset.visualTarget||'';
 }
 return last.key;
}
function labelPreviewRoute(key,data,route){
 const label=key.slice('labels:'.length),p=label.split('.'),view=p[0];
 const setView=v=>{route.pathname='/section.html';route.search='';route.searchParams.set('view',v)};
 if(label.startsWith('introduction:')){setView('introduction');return label}
 if(label.startsWith('facilities:')){setView('facilities');return label}
 if(view==='pi'){setView('professor');return 'professor:'+(p[1]==='publications'?'stats':p[1])}
 if(view==='lecture'&&p[1]){setView('lecture');return label}
 if(view==='seminar'&&p[1]){setView('seminar');return label}
 if(view==='news'&&p[1]){setView('news');if(p[1]==='lab')route.searchParams.set('category','lab');return label}
 if(view==='research'&&p[1]){
  setView('research');route.searchParams.set('tab',p[1]==='leader'?'leader':'general');
  if(['overview','related','selected','other'].includes(p[1])){const fields=data.professor.sitePages.research.fields;const index=fields.findIndex(f=>p[1]==='related'?f.detailSections?.some(v=>v.paperNums?.length):p[1]==='selected'?f.paperNums?.length:true);if(index>=0)route.searchParams.set('topic',fields[index].topicId||fields[index].frameworkRole||'field-'+(index+1))}
  return label;
 }
 if(label==='under-review'){setView('paper');route.searchParams.set('status','under-review');return label}
 const valid=['introduction','research','professor','research-professor','postdoc','student','researcher','alumni','facilities','paper','patent','international-conference','local-conference','book','leader-paper','leader-patent','lecture','news','gallery','seminar'];
 if(valid.includes(label)){setView(label);return 'page-title'}
 if(label==='outcomes'){setView('leader-paper');return 'page-group'}
 return label.startsWith('footer.')?label:'navigation';
}
function closeRenderedPreview(){clearTimeout(renderedPreviewTimer);try{renderedPreviewWindow?.close()}catch{}renderedPreviewWindow=null;renderedPreviewNonce='';renderedPreviewSnapshot=null}
function makeSingleRenderedPreview(key){
 const data=JSON.parse(JSON.stringify(records)),assets=Object.create(null),copy=v=>JSON.parse(JSON.stringify(v));
 if(!key)key=currentPreviewTarget();
 let focus=key||'';
 const route=new URL(actualPublicRoute()),putImage=(path,value)=>{if(value&&safeCover(path))assets[path]=value;return path};
 const replace=(rows,index,entry)=>{if(index<0)rows.unshift(entry);else rows[index]=entry};
 if(key&&key.startsWith(module+':')&&module!=='labels'){const target=new URL(visualRoute(key));route.pathname=target.pathname;route.search=target.search;route.searchParams.delete('anml-edit');route.searchParams.delete('anml-focus')}
 if(module==='paper'&&selected!==null){
  const num=selected==='new'?Math.max(0,...data.publications.map(p=>p.num))+1:selected;
  const p=buildRecord(values(),current(),num);replace(data.publications,data.publications.findIndex(x=>x.num===num),p);
  if(coverData)putImage(p.cover,coverData);route.hash='paper-'+num;focus='paper:'+num;
 }else if(module==='archive'&&archiveDraft){
  const d=copy(archiveDraft);for(const k of Object.keys(d))if(typeof d[k]==='string')d[k]=d[k].trim();
  if(archiveKind==='patent'){if(d.applicationDate)d.year=d.applicationDate.slice(0,4);if(d.applicationDate)delete d.migrationNote}
  else if(isConference()){if(d.startDate){d.year=d.startDate.slice(0,4);if(d.endDate===d.startDate)d.endDate='';delete d.partialDate}d.conference=d.conference.replace(conferenceTagPattern,'').trim();d.invited=(d.legacyTypes||[d.type]).some(t=>['invited','keynote','plenary'].includes(t))}
  const rows=data[archiveKind];if(archiveId===null){d.id='preview-'+crypto.randomUUID();d.num=Math.max(0,...rows.map(r=>r.num))+1}
  replace(rows,rows.findIndex(r=>r.id===d.id),d);focus='archive:'+d.num;
 }else if(module==='news'&&extraSelected){
  const v=extraValues(),old=extraRecord(),entry={...(old||{}),...v,id:old?.id||old?.legacyId||'preview-'+crypto.randomUUID()};
  if(extraRemoved)delete entry.img;if(extraImageData&&v.category==='highlight')entry.img=putImage('covers/preview-news-'+crypto.randomUUID()+'.webp',extraImageData);
  replace(data.news,extraSelected.index,entry);focus='news:'+entry.id;if(v.category==='lab')route.searchParams.set('category','lab');else route.searchParams.delete('category');
 }else if(['members','alumni'].includes(module)&&extraSelected){
  const v=extraValues(),old=extraRecord(),{category,order,en,ko,role,email,nation,grade}=v;
  const details=(old?.details||[]).filter(([k])=>!['E-mail','Nation','Grade'].includes(k));
  if(nation)details.push(['Nation',nation]);if(email)details.push(['E-mail',email]);if(grade)details.push(['Grade',grade]);
  if(extraSelected.index>=0)data.members[extraSelected.category].splice(extraSelected.index,1);
  let photo=extraRemoved?'':old?.img||'';if(extraImageData)photo=putImage('covers/preview-'+module+'-'+crypto.randomUUID()+'.webp',extraImageData);
  const group=data.members[category];if(!group)throw Error('구성원 분류를 확인하세요.');
  const index=category==='alumni'&&extraSelected.category!=='alumni'?0:Math.max(0,Math.min(Number(order)-1,group.length));
  group.splice(index,0,{...(old||{}),en,ko,role,details,img:photo,...(category==='alumni'?{history:v.history,destination:v.destination}:{})});
  route.pathname='/section.html';route.searchParams.set('view',category);focus='member:'+index;
 }else if(module==='gallery'&&boardSelected!==null){
  const v=boardValues(),old=data.gallery.find(r=>r.id===boardSelected),entry={id:old?.id||'preview-'+crypto.randomUUID(),...v};
  if(old?.thumbnail&&old.images?.[0]===v.images[0])entry.thumbnail=old.thumbnail;
  for(const p of boardPhotos)putImage(p.path,p.data);
  replace(data.gallery,data.gallery.findIndex(r=>r.id===boardSelected),entry);focus='gallery:'+entry.id;
 }else if(module==='seminars')data.seminars=copy(weeklyDraft);
 else if(module==='lectures')data.professor.lectures=copy(lectureDraft);
 else if(module==='professor'&&piDraft){
  Object.assign(data.professor,copy(historyPIProfile(piDraft)));if(piPhotoData)data.professor.photo=putImage('covers/preview-pi.webp',piPhotoData);
 }else if(module==='home'&&homeDraft){
  const draft=copy(homeDraft);data.professor.siteLabels={...data.professor.siteLabels,...draft.sectionLabels};delete draft.sectionLabels;if(Object.hasOwn(draft,'citationMetrics'))data.professor.citationMetrics=draft.citationMetrics;delete draft.citationMetrics;data.professor.homepage=draft;
  for(const img of homeImages.values())putImage(img.path,img.data);
 }else if(isSitePage(module)&&sitePageDraft){
  const draft=copy(sitePageDraft);if(module==='research'){data.professor.siteLabels={...data.professor.siteLabels,...draft._frameworkLabels};delete draft._frameworkLabels}
  if(module==='facilities')for(const row of draft.equipment)row.spec=row.spec.map(x=>x.trim()).filter(Boolean);
  data.professor.sitePages[module]=draft;for(const img of sitePageImages.values())putImage(img.path,img.data);
 }else if(module==='labels'&&labelsDraft){data.professor=copy(labelsDraft);if(key?.startsWith('labels:'))focus=labelPreviewRoute(key,data,route)}
 const files=Object.fromEntries(Object.entries(dataFiles).map(([k,path])=>[path,data[k]]));
 // The same published data contract rejects unsafe or structurally invalid drafts.
 for(const [path,value] of Object.entries(files))validateANMLData(path,JSON.stringify(value));
 return {route,files,assets,focus};
}
function openRenderedPreview(key='',mobile=false){
 if(busy||!sessionRole||!records||workerVersion<13||adminRecoveryAuthBlocked)return;
 let snapshot;try{snapshot=makeRenderedPreview(key)}catch(e){notify('미리보기 전 입력 내용을 확인하세요. '+e.message,'error');return}
 closeRenderedPreview();const nonce=crypto.randomUUID();snapshot.route.searchParams.set('anml-draft-preview',nonce);
 // Separate popup uses the website's actual responsive CSS, not a simulated layout.
 let next;try{next=window.open(snapshot.route.href,'anmlPreview-'+adminTabId,'popup,width='+(mobile?390:1280)+',height='+(mobile?844:900)+',resizable=yes,scrollbars=yes')}catch{}
 if(!next){notify('미리보기 창이 차단되었습니다. 팝업 허용 후 다시 시도하세요.','error');return}
 renderedPreviewWindow=next;renderedPreviewNonce=nonce;renderedPreviewSnapshot=snapshot;
 renderedPreviewTimer=setTimeout(()=>{if(renderedPreviewNonce===nonce)notify('실제 화면 미리보기 연결을 확인하지 못했습니다. 공개 코드 배포 후 다시 시도하세요.','error')},20000);
}
window.addEventListener('message',event=>{
 if(!renderedPreviewSnapshot||event.origin!==renderedPreviewSnapshot.route.origin||event.source!==renderedPreviewWindow||!sessionRole||$('workspace').hidden||adminRecoveryAuthBlocked)return;
 const d=event.data;if(d?.type!=='ANML_DRAFT_PREVIEW_REQUEST'||d.nonce!==renderedPreviewNonce||!renderedPreviewSnapshot)return;
 clearTimeout(renderedPreviewTimer);
 event.source.postMessage({type:'ANML_DRAFT_PREVIEW_DATA',nonce:d.nonce,files:renderedPreviewSnapshot.files,assets:renderedPreviewSnapshot.assets,focus:renderedPreviewSnapshot.focus},renderedPreviewSnapshot.route.origin);
});
$('adminRenderPreview').addEventListener('click',()=>openRenderedPreview());
$('adminRenderPreviewMobile').addEventListener('click',()=>openRenderedPreview('',true));
function bindVisualTarget(node,key){
 node.dataset.visualTarget=key;
 const body=node.querySelector(':scope > .site-page-inner,:scope > .admin-accordion-body,:scope > .pi-inner');
 if(!body)return;
 const row=el('div','admin-visual-actions'),button=el('button','','실제 위치 · 미리보기 ↗');button.type='button';
 button.addEventListener('click',()=>openRenderedPreview(key));const mobile=el('button','','모바일 미리보기 ↗');mobile.type='button';mobile.addEventListener('click',()=>openRenderedPreview(key,true));row.append(button,mobile,el('small','','저장 전 현재 작성 내용을 실제 홈페이지 디자인으로 확인합니다.'));body.prepend(row);
 if(key.startsWith('research:')&&key.includes(':topic:')&&!key.includes(':sub:')&&!key.endsWith(':list')){
  const list=el('button','','목록에서 위치 보기 ↗');list.type='button';list.addEventListener('click',()=>openRenderedPreview(key+':list'));row.append(list);
 }
}
function visualModuleTarget(){
 const locationKey=locationVisualKey(researchLocationTarget);if(locationKey)return locationKey;
 if(module==='paper'&&typeof selected==='number')return 'paper:'+selected;
 if(module==='archive')return 'archive:'+archiveKind;
 if(module==='members')return selectedMemberPublicCategory()==='alumni'?'alumni':'members:'+selectedMemberPublicCategory();
 return module==='dashboard'||module==='labels'?'home':module;
}
function visualRoute(key){
 const parts=String(key||'').split(':'),m=parts[0];let url=new URL(visualSite+'/'),view='';
 if(m==='news'){view='news';const category=extraSelected?.index>=0?extraRecord()?.category:$('newsCategory').value;if(category==='lab')url.searchParams.set('category','lab')}
 else if(m==='research'){view='research';url.searchParams.set('tab',parts[1]==='leader'?'leader':'general');if(parts[2]==='topic'&&parts[3]&&parts[4]!=='list')url.searchParams.set('topic',parts[3])}
 else if(m==='archive')view=({patent:'patent',international:'international-conference',local:'local-conference',book:'book'})[parts[1]]||'patent';
 else if(m==='members')view=['research-professor','postdoc','student','researcher'].includes(parts[1])?parts[1]:'student';
 else view=({paper:'paper',news:'news',alumni:'alumni',gallery:'gallery',seminars:'seminar',lectures:'lecture',professor:'professor',introduction:'introduction',facilities:'facilities'})[m]||'';
 if(view){url.pathname='/section.html';url.searchParams.set('view',view)}
 url.searchParams.set('anml-edit','1');url.searchParams.set('anml-focus',key);return url.href;
}
// Keep an explicit WindowProxy when an administrator opens a public view.
for(const link of [document.querySelector('header a'),$('adminPublicLink')]){
 link.addEventListener('click',event=>{
  if(!isolatedPreviewOrigin||!sessionRole||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return;
  let url;try{url=new URL(link.href)}catch{return}
  if(url.origin!==isolatedPreviewOrigin||!['/','/index.html','/section.html'].includes(url.pathname))return;
  event.preventDefault();url.searchParams.set('anml-linked','1');
  let next;try{next=window.open(url.href,'_blank')}catch{}
  if(next)try{next.focus()}catch{}else notify('팝업 차단을 해제한 후 다시 시도하세요.','error');
 });
}
$('adminDirectSite').addEventListener('click',event=>{if(workerVersion<13||!sessionRole)return;event.preventDefault();openVisualEditor('home',false)});
function openVisualEditor(key,preview){
 if(busy||!sessionRole)return;
 const target=String(key||visualModuleTarget());visualTarget=target;visualPreview=!!preview&&Object.keys(visualDraftPayload(target)).length>0;visualLastPayload='';
 // Activate the named related browsing context during the click, before navigating.
 const route=visualRoute(target),tabName='anml21VisualEditor-'+adminTabId;
 let next=null;
 try{next=window.open('',tabName)}catch{}
 if(!next){notify('새 탭이 차단되었습니다. 팝업 허용 후 다시 시도하세요.','error');return}
 visualWindow=next;
 try{next.focus()}catch{}
 try{next.location.href=route}catch(e){notify('미리보기 탭으로 이동하지 못했습니다. '+e.message,'error');return}
 clearTimeout(visualReadyTimer);visualReadyTimer=setTimeout(()=>{if(visualWindow&&!visualWindow.closed&&sessionRole)notify('편집 위치 연결이 확인되지 않았습니다. 공개 페이지의 배포 상태를 확인하거나, 브라우저에서 새 탭 연결을 허용한 뒤 다시 시도하세요.','error')},18000);
 try{visualWindow.focus()}catch{}
}
function visualText(en,ko=en){return {en:plainInline(String(en??'')).slice(0,12000),ko:plainInline(String(ko??en??'')).slice(0,12000)}}
function visualDraftPayload(key){
 const [m,t,k,id,sub,j]=key.split(':'),f={};
 if(m!==module)return f;
 if(m==='home'&&homeDraft){
  if(t==='hero'){const h=homeDraft.hero;f.eyebrow=visualText(h.eyebrowEn,h.eyebrowKo);f.title=visualText(h.titleEn);f.body=visualText(h.introEn,h.introKo)}
  if(t==='research'){const r=homeDraft.research;f.title=visualText(r.title,r.titleKo);f.kicker=visualText(r.kickerEn,r.kickerKo);f.body=visualText(r.leadEn,r.leadKo);r.areas.forEach((v,n)=>{f['area'+n+'title']=visualText(v.titleEn,v.titleKo);f['area'+n+'body']=visualText(v.descriptionEn,v.descriptionKo)})}
 }else if(m==='introduction'&&sitePageDraft){
  const row=t==='lead'?sitePageDraft.lead:t==='section'?(id==='card'?sitePageDraft.sections[Number(k)]?.cards?.[Number(sub)]:sitePageDraft.sections[Number(k)]):null;
  if(row){f.title=visualText(row.en,row.ko);if(t!=='lead')f.body=visualText(row.bodyEn,row.bodyKo)}
  if(t==='program'){const p=sitePageDraft.program;if(p){f.name=visualText(p.name);f.period=visualText(p.period);f.title=visualText(p.en,p.ko);f.body=visualText(p.bodyEn,p.bodyKo)}}
 }else if(m==='research'&&sitePageDraft){
  const data=t==='leader'?sitePageDraft.leader:sitePageDraft;
  if(k==='overview-list'){const v=sitePageDraft._frameworkLabels?.[t==='leader'?'research.leaderThemes':'research.areas'];if(v)f.title=visualText(v.en,v.ko)}
  else if(t==='general'&&k==='framework'){for(const [key,field] of [['research.framework','kicker'],['research.frameworkTitle','title'],['research.frameworkDesign','design'],['research.frameworkAnalysis','analysisRole']]){const v=sitePageDraft._frameworkLabels?.[key];if(v)f[field]=visualText(v.en,v.ko)}labFrameworkRows().forEach(({role,row})=>{if(row)f[role]=visualText(row.en,row.ko)})}
  else if(k==='overview'&&data?.overview)f.body=visualText(data.overview.en,data.overview.ko);
  else if(k==='topic'){const row=data?.fields?.find((r,n)=>(r.topicId||r.frameworkRole||'field-'+(n+1))===id);
   if(row&&sub==='sub'){const v=row.detailSections?.[Number(j)];if(v){f.title=visualText(v.en,v.ko);f.body=visualText(v.bodyEn,v.bodyKo)}}
   else if(row){f.title=visualText(row.en,row.ko);f.body=sub==='list'?visualText(row.summaryEn,row.summaryKo):visualText(row.enText,row.koText);f.credit=visualText(row.figureCreditEn,row.figureCreditKo)}
  }
 }
 return f;
}
function sendVisualUpdate(){
 if(!visualWindow||visualWindow.closed||!visualPreview)return;
 const fields=visualDraftPayload(visualTarget),payload=JSON.stringify({target:visualTarget,fields});
 if(payload===visualLastPayload)return;visualLastPayload=payload;
 visualWindow.postMessage({type:'ANML_VISUAL_PREVIEW',target:visualTarget,fields},visualSite);
}
function scheduleVisualUpdate(){if(!visualWindow||!visualPreview)return;clearTimeout(visualTimer);visualTimer=setTimeout(sendVisualUpdate,220)}
function handleVisualAdminEntry(){
 const params=new URLSearchParams(location.search);let bridgeTarget='';try{bridgeTarget=sessionStorage.getItem('anml21-bridge-edit')||'';sessionStorage.removeItem('anml21-bridge-edit')}catch{}
 const target=params.get('edit')||bridgeTarget;
 if(target&&target.length<200){try{navigateVisualAdmin(target)}catch(e){notify('편집 위치를 열지 못했습니다. '+e.message,'error')}params.delete('edit');history.replaceState(history.state,'',location.pathname+(params.toString()?'?'+params.toString():'')+location.hash)}
 if(window.opener&&!window.opener.closed)try{window.opener.postMessage({type:'ANML_ADMIN_READY'},visualSite)}catch{}
}
function visualMemberToken(r){let h=2166136261;for(const c of JSON.stringify([String(r.en||'').trim(),String(r.ko||'').trim()])){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return (h>>>0).toString(16).padStart(8,'0')}
function navigateVisualRecord(m,parts){
 const [,,third,fourth]=parts;
 let destination=null;
 if(m==='archive'&&third&&Object.hasOwn(archiveNames,parts[1])){
  const kind=parts[1],id=third;
  if(!records?.[kind]?.some(r=>r.id===id))return false;
  if(archiveKind!==kind){if(!parkCurrentAdminDraft())return false;archiveKind=kind;loadArchive(false)}
  if(archiveId!==id&&beginRecordSelection(recordKey('archive',id,kind)))chooseArchive(id);
  if(archiveId!==id)return false;
  destination=$('archiveEditor');
 }else if(m==='gallery'&&parts[1]){
  const id=parts[1];if(!records?.gallery?.some(r=>r.id===id))return false;
  if(boardSelected!==id)boardChoose(id);
  if(boardSelected!==id)return false;
  destination=$('boardEditor');
 }else if(m==='news'&&parts[1]||m==='members'&&third==='person'&&fourth||m==='alumni'&&parts[1]==='person'&&third){
  const category=m==='news'?'':m==='alumni'?'alumni':parts[1];
  if(m==='members'&&!['research-professor','postdoc','student','researcher'].includes(category))return false;
  const rows=m==='news'?records?.news||[]:memberGroup(category);
  const token=m==='news'?parts[1]:m==='alumni'?third:fourth;
  const matches=rows.map((r,index)=>({r,index})).filter(({r})=>m==='news'?(r.id||r.legacyId)===token:visualMemberToken(r)===token);
  if(matches.length!==1)return false;
  const index=matches[0].index;
  if(extraSelected?.index!==index||extraSelected?.category!==category)extraChoose({index,category});
  if(extraSelected?.index!==index||extraSelected?.category!==category)return false;
  destination=$('extraEditor');
 }else if(m==='seminars'&&parts[1]){
  const date=parts[1];if(!weeklyDraft.some(r=>r.date===date))return false;
  destination=Array.from($('weeklyRows').children).find(r=>r.dataset.previewEditTarget==='seminars:'+date);
  if(!destination){if($('weeklyRows').querySelector('[aria-invalid="true"]'))return false;$('weeklyTerm').value=termOf(date);renderWeekly();destination=Array.from($('weeklyRows').children).find(r=>r.dataset.previewEditTarget==='seminars:'+date)}
  if(!destination)return false;
 }else return null;
 if(!destination||destination.hidden)return false;
 return openVisualAdminNode(destination);
}
function navigateVisualAdmin(key){
 const m=String(key).split(':')[0],targetKey=m==='research'?key.replace(/:overview-list-body$/,':overview-list'):key.replace(/:list$/,'');
 if(!['home','introduction','research','facilities','professor','paper','archive','members','alumni','news','gallery','seminars','lectures','labels'].includes(m))return false;
 if(busy||batchRunning||$('adminBatchDialog').open){notify('현재 작업이 진행 중입니다. 완료 후 다시 선택하세요.','error');return false}
 if(m!==module){setModule(m);if(module!==m)return false}
 const recordResult=navigateVisualRecord(m,String(key).split(':'));
 if(recordResult!==null){if(!recordResult)notify('선택한 항목을 찾거나 열 수 없습니다. 최신 데이터와 미저장 작업을 확인하세요.','error');return recordResult}
 if(m==='paper'&&/^\d+$/.test(key.split(':')[1]||'')){
  const num=Number(key.split(':')[1]);
  if(!records?.publications.some(p=>p.num===num))return false;
  if(selected!==num)choose(num);
  if(selected!==num)return false;
  return openVisualAdminNode($('editor'));
 }
 if(changed()){
  const same=Array.from($('workspace').querySelectorAll('[data-visual-target]')).find(n=>n.dataset.visualTarget===targetKey&&!n.closest('[hidden]'));
  if(module===m&&same)return openVisualAdminNode(same);
  notify('저장되지 않은 변경사항이 있습니다. 저장하거나 변경을 취소한 후 다른 항목으로 이동하세요.','error');return false;
 }
 if(module!==m)return false;
 if(m==='archive'){const kind=key.split(':')[1];if(Object.hasOwn(archiveNames,kind)){archiveKind=kind;loadArchive(false)}}
 if(m==='members'){const cat=key.split(':')[1];if(['research-professor','postdoc','student','researcher'].includes(cat)){$('extraFilter').value=cat;renderExtraList()}}
 
 if(m==='facilities'){$('siteFacilityQuery').value='';$('siteFacilityCategory').value='';renderSitePage()}
 const target=Array.from($('workspace').querySelectorAll('[data-visual-target]')).find(n=>n.dataset.visualTarget===targetKey&&!n.closest('[hidden]'));
 if(target)return openVisualAdminNode(target);
 // Only explicit page-level targets may open a whole editor or record list.
 const pageTargets={home:'homeLayout',introduction:'sitePageLayout',research:'sitePageLayout',facilities:'sitePageLayout',professor:'piLayout',paper:'paperLayout',archive:'archiveLayout',members:'extraLayout',alumni:'extraLayout',news:'extraLayout',gallery:'boardLayout',seminars:'weeklyLayout',lectures:'lectureLayout',labels:'labelsLayout'};
 const isPage=key===m||m==='archive'&&key==='archive:'+archiveKind||m==='members'&&['research-professor','postdoc','student','researcher'].some(cat=>key==='members:'+cat);
 if(isPage)return openVisualAdminNode($(pageTargets[m]));
 notify('선택한 편집 위치를 찾지 못했습니다. 최신 데이터와 공개 페이지를 확인하세요.','error');return false;
}
function clearVisualAdminHighlight(){
 $('workspace').querySelectorAll('.admin-visual-highlight').forEach(n=>n.classList.remove('admin-visual-highlight'));
}
function openVisualAdminNode(node){
 if(!node?.isConnected||node.closest('[hidden]'))return false;
 for(let n=node;n;n=n.parentElement)if(n.tagName==='DETAILS')n.open=true;
 clearVisualAdminHighlight();
 node.classList.add('admin-visual-highlight');requestAnimationFrame(()=>scrollToAdminItem(node));scheduleResearchLocation();
 try{window.focus()}catch{}return true;
}
$('adminVisualOpen').addEventListener('click',()=>openVisualEditor(visualModuleTarget(),false));
$('workspace').addEventListener('input',scheduleVisualUpdate,true);
$('workspace').addEventListener('change',scheduleVisualUpdate,true);
window.addEventListener('message',event=>{
 if(event.origin!==visualSite||!sessionRole)return;
 const d=event.data;if(!d||typeof d!=='object')return;
 const isolatedSender=!!isolatedPreviewOrigin&&event.origin===isolatedPreviewOrigin;
 // These messages allow navigation only, never draft disclosure or authenticated API calls.
 if(d.type==='ANML_ADMIN_LINK_CHECK'&&isolatedSender&&event.source&&!$('workspace').hidden){
  try{event.source.postMessage({type:'ANML_ADMIN_LINK_READY'},event.origin)}catch{}return;
 }
 if(d.type==='ANML_ADMIN_DIRECT_EDIT'&&workerVersion>=13&&(event.origin===location.origin||isolatedSender)&&event.source&&!$('workspace').hidden&&typeof d.target==='string'&&d.target.length<200&&/^[A-Za-z0-9:_-]+$/.test(d.target)&&typeof d.request==='string'&&/^[a-f0-9-]{36}$/.test(d.request)){
  let ok=false;try{ok=navigateVisualAdmin(d.target)}catch(e){notify('편집 위치를 열지 못했습니다. '+e.message,'error')}
  try{event.source.postMessage({type:'ANML_ADMIN_DIRECT_RESULT',request:d.request,ok},event.origin)}catch{}return;
 }
 if(d.type==='ANML_VISUAL_RECONNECT'&&event.source===window.opener&&typeof d.target==='string'&&d.target.length<200){
  visualWindow=event.source;visualPreview=false;visualTarget=d.target;visualLastPayload='';
  const ok=navigateVisualAdmin(d.target);visualWindow.postMessage({type:'ANML_VISUAL_RESULT',ok},visualSite);return;
 }
 if(event.source!==visualWindow)return;
 if(d.type==='ANML_VISUAL_READY'){
  clearTimeout(visualReadyTimer);visualWindow.postMessage({type:'ANML_VISUAL_ENABLE',preview:visualPreview,target:visualTarget},visualSite);
  visualLastPayload='';sendVisualUpdate();
 }else if(d.type==='ANML_VISUAL_EDIT'&&typeof d.target==='string'&&d.target.length<200){
  const ok=navigateVisualAdmin(d.target);
  if(ok){visualPreview=false;visualLastPayload=''}
  visualWindow.postMessage({type:'ANML_VISUAL_RESULT',ok},visualSite);
 }else if(d.type==='ANML_VISUAL_DISABLE'){visualPreview=false;visualLastPayload=''}
});

window.ANMLAdminAuthStarting?.();
checkAdminSession();
