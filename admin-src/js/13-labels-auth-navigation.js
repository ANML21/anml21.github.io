const siteLabelCatalog=[["메인 메뉴","introduction","Introduction","연구실 소개"],["메인 메뉴","research","Research Fields","연구 분야"],["메인 메뉴","members","Members","구성원"],["메인 메뉴","facilities","Facilities","연구 시설"],["메인 메뉴","publication","Publication","연구 실적"],["메인 메뉴","lecture","Teaching","강의"],["메인 메뉴","board","Board","게시판"],["구성원","professor","Professor","교수"],["구성원","research-professor","Research Professor","연구교수"],["구성원","postdoc","Postdoc","박사후연구원"],["구성원","student","Student","학생"],["구성원","researcher","Researcher","연구원"],["구성원","alumni","Alumni","졸업생"],["연구 실적","paper","Paper","논문"],["연구 실적","patent","Patent","특허"],["연구 실적","international-conference","International Conference","국제 학회"],["연구 실적","local-conference","Local Conference","국내 학회"],["연구 실적","book","Book","저서"],["연구 실적","outcomes","Leader Project Outcomes","리더과제성과"],["리더과제성과","leader-paper","Paper","논문"],["리더과제성과","leader-patent","Patent","특허"],["연구 실적","under-review","Under Review","심사 중"],["게시판","news","News","공지 및 소식"],["게시판","gallery","Gallery","갤러리"],["게시판","seminar","Seminar Schedule","세미나 일정"],["게시판","news.highlight","Highlights","주요 소식"],["게시판","news.lab","Lab News","연구실 소식"],["게시판","seminar.next","NEXT SEMINAR","다음 세미나"],["게시판","seminar.research","Research Presentations","연구발표"],["게시판","seminar.journal","Journal Review","논문소개 발표"],["게시판","seminar.upcoming","Upcoming Schedule","예정된 일정"],["게시판","seminar.past","Past Seminars · Last 4 Months","지난 일정 · 최근 4개월"],["연구 분야","research.leader","Leader Research Program","리더연구과제"],["연구 분야","research.general","Laboratory Research","연구실 연구 분야"],["연구 분야","research.framework","Research Framework","연구 체계"],["연구 분야","research.frameworkTitle","Materials Design, Applications & Mechanistic Understanding","소재 설계·응용·메커니즘 규명"],["연구 분야","research.leaderThemes","Research Themes","주요 연구 주제"],["연구 분야","research.areas","Research Areas","주요 연구 분야"],["연구 분야","research.overview","Research Overview","연구 소개"],["연구 분야","research.related","Related Publications","관련 논문"],["연구 분야","research.selected","Selected Publications","대표 논문"],["연구 분야","research.other","Other Research Areas","다른 연구 분야"],["교수 상세","pi.education","Education","학력"],["교수 상세","pi.career","Professional and Academic Careers","주요 경력"],["교수 상세","pi.awards","Honors and Awards","수상 및 영예"],["교수 상세","pi.interests","Research Interests","연구 관심 분야"],["교수 상세","pi.publications","Publications","연구 실적"],["교수 상세","pi.personal","Nonacademic Topics of Interest","기타 관심사"],["강의","lecture.undergraduate","Undergraduate Courses","학부 강의"],["강의","lecture.graduate","Graduate Courses","대학원 강의"],["강의","lecture.spring","Spring Semester","1학기"],["강의","lecture.fall","Fall Semester","2학기"],["메인 페이지","home.researchKicker","01 / RESEARCH","01 / 연구단 및 연구 분야"],["메인 페이지","home.research","Research Areas","연구 분야"],["메인 페이지","home.featureKicker","02 / SELECTED RESEARCH","02 / 대표 연구"],["메인 페이지","home.feature","Research Highlights","대표 연구 성과"],["메인 페이지","home.newsKicker","03 / UPDATES","03 / 소식"],["메인 페이지","home.news","Latest News","연구실 소식"],["메인 페이지","home.paperKicker","04 / PUBLICATIONS","04 / 논문"],["메인 페이지","home.paper","Recent Publications","최근 논문"],["메인 페이지","home.impactKicker","RESEARCH IMPACT","연구 실적"],["메인 페이지","home.impact","Research in Numbers","연구 실적"],["메인 페이지","home.peopleKicker","05 / OUR PEOPLE","05 / 구성원"],["메인 페이지","home.people","Our People","연구실 구성원"],["메인 페이지","home.programLink","Explore the research program →","리더연구과제 소개 →"],["공통","footer.contact","Contact","연락처"],["공통","footer.related","Related Links","관련 사이트"]];
let labelsDraft=null,labelsBaseline='';
const labelNavFallback={main:['introduction','research','members','facilities','publication','lecture','board'],children:['research.general','research.leader','professor','research-professor','postdoc','student','researcher','alumni','paper','patent','international-conference','local-conference','book','outcomes','leader-paper','leader-patent','news','gallery','seminar']};
let labelNavOrder=labelNavFallback;
function labelNavigationKey(a){const q=new URL(a.getAttribute('href')||'',location.origin).searchParams,view=q.get('view');return view==='research'&&q.has('tab')&&!q.has('topic')?'research.'+q.get('tab'):view}
function labelNavigationFromHTML(html){
 const doc=new DOMParser().parseFromString(html,'text/html'),nav=doc.querySelector('#nav-links');if(!nav)return null;
 const parentKeys={'submenu-research':'research','submenu-2':'members','submenu-4':'publication','submenu-6':'board'},main=[],children=[];
 for(const node of nav.children){
  if(node.matches('a')){const key=labelNavigationKey(node);if(key)main.push(key);continue}
  const button=node.querySelector(':scope > button[aria-controls]'),parent=parentKeys[button?.getAttribute('aria-controls')];if(!parent)continue;main.push(parent);
  for(const entry of node.querySelectorAll('.submenu a,.submenu .publication-outcomes-label')){if(entry.matches('.publication-outcomes-label')){children.push('outcomes');continue}const q=new URL(entry.getAttribute('href')||'',location.origin).searchParams;if(q.has('topic'))continue;const key=labelNavigationKey(entry);if(key)children.push(key)}
 }
 return main.length>=7?{main:[...new Set(main)],children:[...new Set(children)]}:null;
}
async function refreshLabelNavigation(draft){
 try{const res=await fetch(isolatedPreviewOrigin?'/admin-navigation-source':'/index.html',{credentials:'same-origin',cache:'no-store'});if(!res.ok)return;const next=labelNavigationFromHTML(await res.text());if(!next||module!=='labels'||labelsDraft!==draft)return;const before=JSON.stringify(labelNavOrder);labelNavOrder=next;if(before!==JSON.stringify(next)&&!labelsChanged()&&!$('labelsFields').contains(document.activeElement))renderLabels()}catch{}
}
function orderedLabelCatalog(){
 const order=(list,key)=>{const i=list.indexOf(key);return i<0?1000:i};
 return siteLabelCatalog.map((v,i)=>({v,i})).sort((a,b)=>a.v[0]===b.v[0]?(order(a.v[0]==='메인 메뉴'?labelNavOrder.main:labelNavOrder.children,a.v[1])-order(b.v[0]==='메인 메뉴'?labelNavOrder.main:labelNavOrder.children,b.v[1])||a.i-b.i):0).map(x=>x.v)
}
function orderedLabelGroups(groups){
 const researchTabs=labelNavOrder.children.filter(k=>k==='research.general'||k==='research.leader');
 const researchGroups=researchTabs.flatMap(k=>k==='research.general'?['일반 연구 분야 세부 주제','일반 연구 분야 세부 주제 — 상세 본문 소제목']:['리더연구과제 연구 체계','리더연구과제 세부 주제','리더연구과제 세부 주제 — 상세 본문 소제목']);
 const byNav={introduction:['연구실 소개'],research:['연구 분야',...researchGroups],members:['구성원','교수 상세'],facilities:['연구 시설 장비 분류'],publication:['연구 실적','리더과제성과'],lecture:['강의'],board:['게시판']};
 const order=['메인 메뉴',...labelNavOrder.main.flatMap(k=>byNav[k]||[]),'공통'];
 return new Map([...order.filter(k=>groups.has(k)).map(k=>[k,groups.get(k)]),...[...groups].filter(([k])=>!order.includes(k))]);
}
function clearLabels(){labelsDraft=null;labelsBaseline='';$('labelsFields').replaceChildren()}
function labelsChanged(){return !!labelsDraft&&JSON.stringify(labelsDraft)!==labelsBaseline}
function labelsStatus(){$('labelsDirty').textContent=labelsChanged()?'저장되지 않은 변경사항':'';$('labelsSave').disabled=busy||!labelsChanged()}
function loadLabels(){lastPreviewEdit=null;
 if(!records?.professor)return;
 labelsDraft=JSON.parse(JSON.stringify(records.professor));labelsDraft.siteLabels=labelsDraft.siteLabels||{};
 for(const [group,key,en,ko] of siteLabelCatalog){if(group==='메인 페이지'||researchContentLabelCatalog.some(([k])=>k===key))continue;const v=labelsDraft.siteLabels[key];labelsDraft.siteLabels[key]={en:typeof v?.en==='string'&&v.en.trim()?v.en:en,ko:typeof v?.ko==='string'&&v.ko.trim()?v.ko:ko}}
 labelsBaseline=JSON.stringify(labelsDraft);$('labelsFields').replaceChildren();renderLabels();refreshLabelNavigation(labelsDraft);
}
function labelRows(){
 const groups=new Map();function add(group,name,obj,enKey='en',koKey='ko',fallback=null,previewKey=''){if(!obj)return;if(!groups.has(group))groups.set(group,[]);const nameFn=typeof name==='function'?name:()=>name;groups.get(group).push({name:nameFn(),nameFn,obj,enKey,koKey,fallback,previewKey})}
 const named=(prefix,obj)=>()=>prefix+' · '+(plainInline(obj.ko||obj.en||'').trim()||'제목 미입력');
 for(const [group,key,en,ko] of orderedLabelCatalog())if(group!=='메인 페이지'&&!researchContentLabelCatalog.some(([k])=>k===key)){const obj=labelsDraft.siteLabels[key];if(obj)add(group,()=>[plainInline(obj.ko||'').trim()||'한글 제목 미입력',plainInline(obj.en||'').trim()||'영문 제목 미입력'].join(' / '),obj,'en','ko',{en,ko},key)}
 const pages=labelsDraft.sitePages||{},research=pages.research||{};
 if(pages.introduction?.lead)add('연구실 소개',named('대표 소개 제목',pages.introduction.lead),pages.introduction.lead,'en','ko',null,'introduction:lead');
 for(const [i,r] of (pages.introduction?.sections||[]).entries()){add('연구실 소개',named(i+1,r),r,'en','ko',null,'introduction:section:'+i);for(const [j,v] of (r.cards||[]).entries())add('연구실 소개',named((i+1)+'-'+(j+1),v),v,'en','ko',null,'introduction:section:'+i+':card:'+j)}
 for(const [i,c] of (pages.facilities?.categories||[]).entries())add('연구 시설 장비 분류',named(i+1,c),c,'en','ko',null,'facilities:category:'+i);
 return orderedLabelGroups(groups);
}
function renderLabels(){
 const root=$('labelsFields'),opened=captureAccordionState(root);root.replaceChildren();const groups=labelRows();$('stats').textContent=[...groups.values()].reduce((n,rows)=>n+rows.length,0)+'개 제목·분류';
 for(const [group,rows] of groups){
  const section=siteDetails(root,group+' ('+rows.length+'개)');
  for(const row of rows){
   const box=el('div','pi-entry'),heading=el('strong','',row.name),g=el('div','site-page-field-grid');
   const updateHeading=()=>{const name=row.nameFn();heading.textContent=name;box.dataset.editorLocation=name;scheduleResearchLocation()};
   box.dataset.editorLocation=row.name;box.dataset.previewEditTarget='labels:'+row.previewKey;box.editorLocationRow=row.obj;box.append(heading,g);
   for(const [key,label] of [[row.koKey,'한글 제목'],[row.enKey,'영문 제목']]){const wrap=el('div'),lab=el('label','',label),input=el('input');input.value=row.obj[key]||'';input.dataset.adminRequired='1';input.maxLength=240;lab.append(input);wrap.append(lab);g.append(wrap);input.addEventListener('input',()=>{row.obj[key]=input.value;updateHeading();labelsStatus()});attachInlineEditor(input,false)}
   if(row.fallback)box.append(siteButton('기본값 복원',()=>{row.obj[row.enKey]=row.fallback.en;row.obj[row.koKey]=row.fallback.ko;renderLabels()}));section.inner.append(box)
  }
 }
 restoreAccordionState(root,opened);labelsStatus();syncEditorLocation();
}
async function saveLabels(preparation=null){const {prep,report}=savePreparationContext(preparation);
 if(busy||module!=='labels'||!labelsChanged())return;
 try{for(const rows of labelRows().values())for(const row of rows)for(const key of [row.enKey,row.koKey]){const v=String(row.obj[key]||'').trim();if(!plainInline(v).trim()||plainInline(v).length>240)throw Error(row.name+'의 한영 제목을 확인하세요. (1~240자)');row.obj[key]=v}validateSitePages(labelsDraft.sitePages)}catch(e){report(e.message,'error');return}
 if(!prep&&!confirm('메뉴와 페이지 제목을 공개 홈페이지에 반영할까요?'))return;
 const draft=JSON.parse(JSON.stringify(labelsDraft));let commit='';if(!prep){publishBegin();publishJob.writing=true;setBusy(true);}report('GitHub에 저장 중…');
 try{const latest=prep?prep.latest:await readLatest();assertAdminWriteScope(latest);draft.homepage=latest.data.professor.homepage;draft.siteLabels={...draft.siteLabels};for(const [group,key] of siteLabelCatalog)if(group==='메인 페이지'){const v=latest.data.professor.siteLabels?.[key];if(v===undefined)delete draft.siteLabels[key];else draft.siteLabels[key]=v}draft.sitePages={...draft.sitePages,research:latest.data.professor.sitePages.research};for(const [key] of researchContentLabelCatalog){const v=latest.data.professor.siteLabels?.[key];if(v===undefined)delete draft.siteLabels[key];else draft.siteLabels[key]=v}latest.data.professor=draft;if(recordPreparedSave(prep,latest.data))return;commit=await commitData(latest.data,latest,'Update bilingual navigation and page headings',null);install(await readLatest());setBusy(false);loadLabels();report('제목 저장 완료. GitHub Pages 배포 후 반영됩니다.','success',commit)}catch(e){report(commit?'커밋은 생성됐지만 재조회하지 못했습니다. '+e.message:e.message,'error',commit)}finally{if(!prep)setBusy(false);labelsStatus()}
}
$('labelsReset').addEventListener('click',()=>{if(!busy&&discardOK())loadLabels()});
$('labelsSave').addEventListener('click',saveLabels);

document.querySelectorAll('[data-module]').forEach(b=>b.addEventListener('click',()=>setModule(b.dataset.module)));
attachInlineEditor($('newsEn'),true);attachInlineEditor($('newsKo'),true);
$('extraQuery').addEventListener('input',renderExtraList);$('extraFilter').addEventListener('change',renderExtraList);$('extraAdd').addEventListener('click',()=>extraChoose({index:-1,category:module==='members'?($('extraFilter').value||'student'):module==='alumni'?'alumni':''}));$('extraReset').addEventListener('click',()=>{if(discardOK())extraChoose(extraSelected,true)});$('extraSave').addEventListener('click',()=>saveExtra());$('extraDelete').addEventListener('click',()=>saveExtra(true));$('newsPhoto').addEventListener('change',async()=>{const file=$('newsPhoto').files[0];if(!file||busy||module!=='news'||$('newsCategory').value!=='highlight')return;setBusy(true);try{extraImageData=await optimizeUpload(file,'cover');extraRemoved=false;notify('WebP 이미지 준비 완료 · '+Math.ceil(imageByteLength(extraImageData)/1000)+'KB','success')}catch(e){notify(e.message,'error');$('newsPhoto').value=''}finally{setBusy(false);updateExtraPreview()}});$('newsPhotoRemove').addEventListener('click',()=>{extraImageData='';extraRemoved=!!extraRecord()?.img;$('newsPhoto').value='';updateExtraPreview()});$('extraPhoto').addEventListener('change',readMemberPhoto);$('extraPhotoRemove').addEventListener('click',()=>{extraImageData='';extraRemoved=!!extraRecord()?.img;$('extraPhoto').value='';updateExtraPreview()});for(const id of extraInputs)if(id!=='memberCategory')$(id).addEventListener('input',updateExtraPreview);$('memberRole').addEventListener('change',updateExtraPreview);

$('reload').addEventListener('click',reload);$('logout').addEventListener('click',logout);$('query').addEventListener('input',renderList);$('filter').addEventListener('change',renderList);$('paperLeaderOnly').addEventListener('change',renderList);$('paperLeaderProject').addEventListener('change',updatePreview);$('add').addEventListener('click',()=>choose('new'));$('reset').addEventListener('click',()=>{if(discardOK())choose(selected,true)});$('save').addEventListener('click',()=>save());$('delete').addEventListener('click',()=>save(true));$('lookup').addEventListener('click',()=>lookup(true));$('coverFile').addEventListener('change',readCover);$('removeCover').addEventListener('click',()=>{resetCover();coverRemoved=!!current()?.cover;updatePreview()});for(const k of fieldNames)$(k).addEventListener('input',()=>markDoiManual(k));$('citation').addEventListener('change',()=>{$('citation').value=formatPaperCitation($('citation').value.trim())});
$('doi').addEventListener('input',event=>{
 const doi=normalizeDoi($('doi').value);
 clearTimeout(doiLookupTimer);
 if(pendingDoiLookup&&pendingDoiLookup.doi!==doi)cancelDoiLookup();
 if(doi!==lastDoiLookup)lastDoiLookup='';
 updatePreview();
 if(event.inputType==='insertFromPaste')lookup();
 else if(validDoi(doi)&&!lastDoiLookup)doiLookupTimer=setTimeout(lookup,750);
});
$('doi').addEventListener('change',()=>lookup());
$('doi').addEventListener('keydown',event=>{
 if(event.key!=='Enter'||event.isComposing)return;
 event.preventDefault();
 lookup(true);
});
$('equalContribution').addEventListener('click',()=>{
 const authors=$('authors');
 const position=authors.selectionEnd;
 authors.focus();
 authors.setRangeText('†',position,position,'end');
 markDoiManual('authors');
});$('doiAuto').addEventListener('change',updatePreview);for(const k of doiSyncFields)$('doi-lock-'+k).addEventListener('change',updatePreview);window.addEventListener('beforeunload',e=>{if(!$('workspace').hidden&&(changed()||parkedAdminDrafts.size||busyProtect||batchRunning)){e.preventDefault();e.returnValue=''}});
function showAuthState(state,detail=''){
 const progress=$('authProgress'),loginActions=$('authLoginActions');
 const labels={
  checking:['관리자 인증 확인','GitHub 계정 확인 중…','로그인 상태와 관리자 권한을 확인하고 있습니다.'],
  loading:['관리자 인증 완료','관리 데이터를 불러오는 중…','GitHub 저장소에서 논문, 구성원 및 홈페이지 설정을 불러오고 있습니다.'],
  login:['관리자 로그인','',''],
  denied:['관리자 로그인','관리자 권한을 확인할 수 없습니다.','권한이 있는 다른 GitHub 계정으로 로그인하거나 저장소 관리자에게 문의하세요.'],
  redirecting:['GitHub 로그인','GitHub 로그인 페이지로 이동 중…','GitHub에서 계정 인증을 완료하세요.'],
  error:['관리자 연결 오류','관리자 페이지를 불러오지 못했습니다.','네트워크 연결을 확인한 뒤 다시 시도하세요.']
 };
 const [heading,title,message]=labels[state];$('authHeading').textContent=heading;
 progress.hidden=state==='login';progress.dataset.state=['error','denied'].includes(state)?'error':state;
 $('authStatusTitle').textContent=title;$('authStatusText').textContent=message;
 $('authDetails').textContent=detail;$('authDetails').hidden=!detail;
 loginActions.hidden=!['login','denied'].includes(state);
 $('authRetry').hidden=!['error','denied'].includes(state);$('authRecovery').hidden=!['error','denied'].includes(state);
 $('authLoginText').textContent=state==='denied'?'권한이 있는 GitHub 계정으로 다시 로그인하세요.':'등록된 홈페이지 관리자 또는 저장소 관리자 계정으로 로그인하세요.';
}
let authChecking=false;
async function withAuthTimeout(ms,task){
 const controller=new AbortController();let timer;
 const deadline=new Promise((resolve,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('서버 응답 시간이 초과되었습니다.'))},ms)});
 try{return await Promise.race([Promise.resolve().then(()=>task(controller.signal)),deadline])}catch(error){if(controller.signal.aborted)throw Error('서버 응답 시간이 초과되었습니다.');throw error}finally{clearTimeout(timer)}
}
async function checkAdminSession(){
 if(authChecking||!$('workspace').hidden)return;
 authChecking=true;sessionRole='';
 try{
  setBusy(true,false);notify('');showAuthState('checking');
  const result=await withAuthTimeout(15000,async signal=>{
   const response=await fetch('/session',{cache:'no-store',signal});
   if(response.status===401||response.status===403)return {status:response.status};
   if(!response.ok)throw Error('인증 서버 응답 오류 (HTTP '+response.status+')');
   return {status:response.status,user:await response.json()}
  });
  if(result.status===401){showAuthState('login');return}
  if(result.status===403){showAuthState('denied');return}
  const user=result.user;
  if(!user?.login||!['owner','editor'].includes(user.role)){showAuthState('denied');return}
  sessionRole=user.role;adminRecoveryAuthBlocked=false;adminDraftAccount=String(user.id||user.login);
  try{localStorage.setItem('anml21-admin-visited-v1','1')}catch{}
  if(returnToPublicAfterAuth())return;
  showAuthState('loading',user.login+' · '+(sessionRole==='owner'?'저장소 관리자':'콘텐츠 관리자'));
  const latest=await withAuthTimeout(45000,signal=>readLatest(signal));
  install(latest);
  enableUnifiedAdmin();
  $('systemGroup').hidden=sessionRole!=='owner'||workerVersion<9;
  $('repoAccessLink').hidden=sessionRole!=='owner';
  $('orgMembersLink').hidden=sessionRole!=='owner';
  setModule('dashboard',true);
  await loadAdminDraftOffer();$('login').hidden=true;$('workspace').hidden=false;
  notify('GitHub 로그인 완료: '+user.login+(sessionRole==='owner'?' · 저장소 관리자':' · 콘텐츠 관리자'),'success');
  if(batchRefresh?.uncertain)showUncertainBatch();else resumeDeploymentCheck();
 }catch(error){
  sessionRole='';$('workspace').hidden=true;$('login').hidden=false;showAuthState('error',error.message);
 }finally{
  authChecking=false;setBusy(false);
  if(sessionRole&&!$('workspace').hidden&&!batchRefresh?.uncertain)handleVisualAdminEntry();
 }
}
$('authRetry').addEventListener('click',checkAdminSession);
$('githubLogin').addEventListener('click',()=>showAuthState('redirecting'));
window.addEventListener('pageshow',event=>{if(event.persisted&&!$('login').hidden&&!authChecking)checkAdminSession()});
let adminRecoveryAuthBlocked=false,adminRecoveryKind='';
function showAdminRecovery(status,committed=false){
 if($('workspace').hidden)return;
 adminRecoveryKind=status;
 if(status==='401'||status==='403')adminRecoveryAuthBlocked=true;
 const auth=status==='401'||status==='403';
 $('adminRecoveryActions').hidden=false;$('adminRecoveryTitle').textContent=status==='401'?'로그인 만료':status==='403'?'관리자 권한 확인 필요':'다른 변경사항과 저장 충돌';
 $('adminRecoveryDetail').textContent=committed?'커밋이 생성되었습니다. 다시 저장하지 말고 최신 데이터를 확인하세요.':auth?'현재 입력은 유지됩니다. 새 탭에서 기존 GitHub 계정으로 로그인한 후 이 탭에서 로그인 상태를 확인하세요.':'현재 입력은 유지됩니다. 최신 데이터와 비교하거나 작성 백업을 저장하세요. 자동 덮어쓰기는 하지 않습니다.';
 $('adminRelogin').hidden=!auth;$('adminRecheckSession').hidden=!auth;$('adminCompareLatest').hidden=auth;$('adminConflictDiff').hidden=true;
 $('adminRecoveryBackup').hidden=!captureAdminDraft();
 if(changed())persistAdminDraft();
 scheduleAdminUX();
}
$('adminRelogin').addEventListener('click',()=>{persistAdminDraft()});
$('adminRecheckSession').addEventListener('click',async()=>{
 if(busy)return;const b=$('adminRecheckSession');b.disabled=true;
 try{
  const response=await withAuthTimeout(15000,signal=>fetch('/session',{cache:'no-store',signal}));
  if(!response.ok)throw Error('아직 로그인 또는 관리자 권한이 확인되지 않았습니다.');
  const user=await response.json();
  if(String(user.id||user.login)!==adminDraftAccount||user.role!==sessionRole)throw Error('기존 계정 또는 권한과 다릅니다. 기존 계정으로 다시 로그인하세요. 권한이 변경된 경우 작성 백업 후 페이지를 다시 열어야 합니다.');
  adminRecoveryAuthBlocked=false;$('adminRecoveryActions').hidden=true;notify('로그인 상태 확인 완료. 작성 내용을 확인한 후 다시 저장하세요.','success');
 }catch(e){$('adminRecoveryDetail').textContent=e.message}finally{b.disabled=false;scheduleAdminUX()}
});
$('adminCompareLatest').addEventListener('click',async()=>{
 if(busy)return;const b=$('adminCompareLatest');b.disabled=true;
 try{
  const latest=await withAuthTimeout(45000,signal=>readLatest(signal));
  const keys=adminScope();const changedKeys=keys.filter(k=>!adminScopeMatches(sourceSha,latest.sha,[k]));
  $('adminRecoveryDetail').textContent=changedKeys.length?'편집 관련 변경 파일: '+changedKeys.map(k=>dataFiles[k]||k).join(', ')+' · GitHub 변경 내역을 확인하세요. 작성 내용은 그대로 유지됩니다.':'현재 편집 관련 파일은 변경되지 않았습니다. 저장을 다시 시도할 수 있습니다.';
  const link=$('adminConflictDiff');link.hidden=!(isCommitSHA(installedHead)&&isCommitSHA(latest.head)&&installedHead!==latest.head);if(!link.hidden)link.href='https://github.com/'+repo+'/compare/'+installedHead+'...'+latest.head;
 }catch(e){$('adminRecoveryDetail').textContent=e.message;const status=String(e.message).match(/GitHub (401|403):/)?.[1];if(status)showAdminRecovery(status)}finally{b.disabled=false}
});
$('adminRecoveryBackup').addEventListener('click',()=>downloadAdminDraft(captureAdminDraft()));
$('adminRecoveryDismiss').addEventListener('click',()=>{$('adminRecoveryActions').hidden=true});
const adminSaveIds={paper:'save',news:'extraSave',members:'extraSave',alumni:'extraSave',archive:'archiveSave',gallery:'boardSave',seminars:'weeklySave',lectures:'lectureSave',professor:'piSave',labels:'labelsSave',home:'homeSave',introduction:'sitePageSave',research:'sitePageSave',facilities:'sitePageSave'};
