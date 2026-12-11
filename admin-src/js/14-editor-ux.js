const adminResetIds={paper:'reset',news:'extraReset',members:'extraReset',alumni:'extraReset',gallery:'boardReset',seminars:'weeklyReset',lectures:'lectureReset',professor:'piReset',labels:'labelsReset',home:'homeReset',introduction:'sitePageReset',research:'sitePageReset',facilities:'sitePageReset'};
const adminHelpText={paper:'새 논문은 DOI로 자동 입력한 뒤 저자, 출판 상태와 날짜를 확인하세요.',archive:'실적 분류를 먼저 선택하세요. 기존 항목은 검색으로 찾을 수 있습니다.',members:'신규 구성원을 추가하거나 기존 구성원을 선택해 졸업생으로 이동할 수 있습니다.',alumni:'졸업 이력과 현재 소속을 편집합니다. 이름과 이력의 중복을 확인하세요.',news:'주요 소식은 외부 기사·인터뷰, 연구실 소식은 일반 연구실 공지에 사용하세요.',gallery:'앨범을 선택하거나 새 앨범을 추가하고 사진을 올리세요. 첫 사진이 대표 이미지입니다.',seminars:'월요일 일정을 생성하고 구성원 이름을 검색해 발표자를 지정하세요. 휴회 설정은 이후 발표 순서를 자동 조정합니다.',lectures:'학위 과정과 학기를 펼쳐 강의를 추가·수정하세요.',professor:'상단 요약 구성에서 한영 제목과 표시 항목을 변경하세요. 기존 이력은 아래 분류에서 편집합니다.',labels:'메뉴와 제목의 한글·영문 표현을 변경합니다. 페이지 주소는 유지됩니다.',home:'홈페이지 첫 화면에 표시할 내용·사진·글자 크기를 설정합니다.',introduction:'소개 문단과 설명 카드, 사진을 수정합니다.',research:'연구 주제와 소주제, 관련 논문 및 대표 이미지를 수정합니다.',facilities:'장비 분류를 펼쳐 장비 정보와 사진을 수정합니다.',system:'총괄 관리자 전용입니다. 운영 상태 확인 및 AI 진단 복사를 이용하세요. 파일 점검 및 복원 전에 대상을 확인하세요.'};
const adminPublicViews={paper:'paper',news:'news',members:'student',alumni:'alumni',gallery:'gallery',seminars:'seminar',lectures:'lecture',professor:'professor',introduction:'introduction',research:'research',facilities:'facilities'};
function renderAdminDashboard(){
 const root=$('adminTaskGrid');root.replaceChildren();
 const tasks=[['paper','새 논문 등록','DOI로 논문 정보 입력','add'],['seminars','세미나 일정 관리','발표자 지정 및 휴회 설정'],['gallery','새 앨범 등록','사진 업로드 및 대표 이미지 선택','boardAdd'],['news','새 소식 등록','주요 뉴스 및 연구실 소식','extraAdd'],['members','구성원 관리','신규 등록 및 졸업 처리'],['archive','특허·학회·저서 관리','연구 실적 등록 및 수정']];
 if(sessionRole==='owner')tasks.push(['system','시스템 운영 현황 및 복원','운영 상태 확인 · 이전 데이터 복원']);
 for(const [key,title,desc,action] of tasks){const b=el('button','admin-task');b.type='button';b.append(el('strong','',title),el('small','',desc));b.addEventListener('click',()=>{if(busy)return;setModule(key);if(module===key&&action)$(action).click()});root.append(b)}
 $('stats').textContent='관리할 작업을 선택하세요.';
}
function selectedMemberPublicCategory(){
 const valid=['research-professor','postdoc','student','researcher','alumni'];
 const category=extraSelected?.index>=0?extraSelected.category:extraSelected?$('memberCategory').value:$('extraFilter').value;
 return valid.includes(category)?category:'student';
}
function actualPublicRoute(){
 const origin=adminPublicOrigin(),url=new URL(origin+'/');
 let view=adminPublicViews[module];
 if(module==='archive')view=({patent:'patent',international:'international-conference',local:'local-conference',book:'book'})[archiveKind];
 if(module==='members')view=selectedMemberPublicCategory();
 if(view){url.pathname='/section.html';url.searchParams.set('view',view)}
 if(module==='news'){const category=extraSelected?.index>=0?extraRecord()?.category:extraSelected?$('newsCategory').value:$('extraFilter').value;if(category==='lab')url.searchParams.set('category','lab')}
 if(module==='paper'&&typeof selected==='number')url.hash='paper-'+selected;
 if(module==='research'){
  const key=researchLocationTarget?.isConnected?researchLocationTarget.closest('[data-visual-target]')?.dataset.visualTarget:'';
  const parts=String(key||'').split(':');
  if(parts[0]==='research'){url.searchParams.set('tab',parts[1]==='leader'?'leader':'general');if(parts[2]==='topic'&&parts[3]&&parts[4]!=='list')url.searchParams.set('topic',parts[3])}
  else url.searchParams.set('tab','general');
 }
 return url.href;
}
function refreshPublicLink(){$('adminPublicLink').href=actualPublicRoute()}
function updateAdminContext(){
 $('adminVisualOpen').hidden=module==='system'||module==='dashboard';
 const link=$('adminPublicLink'),help=$('adminHelp');
 let view=adminPublicViews[module];
 if(module==='archive')view=({patent:'patent',international:'international-conference',local:'local-conference',book:'book'})[archiveKind];
 link.hidden=module==='system'||module==='dashboard';link.href=actualPublicRoute();

 help.hidden=!adminHelpText[module];help.textContent=adminHelpText[module]||'';
 $('storageStatus').hidden=module!=='system';
 $('adminSaveMessage').textContent='';
}
let adminUXFrame=0;
function scheduleAdminUX(){if(adminUXFrame)return;adminUXFrame=requestAnimationFrame(()=>{adminUXFrame=0;refreshAdminUX()})}
// The floating tools are view-only; never change another module or a draft.
const floatingModuleRoots={dashboard:'adminDashboard',home:'homeLayout',labels:'labelsLayout',introduction:'sitePageLayout',research:'sitePageLayout',facilities:'sitePageLayout',professor:'piLayout',paper:'paperLayout',archive:'archiveLayout',members:'extraLayout',alumni:'extraLayout',news:'extraLayout',gallery:'boardLayout',seminars:'weeklyLayout',lectures:'lectureLayout',system:'systemLayout'};
function floatingAccordions(){
 const root=$(floatingModuleRoots[module]);
 if(!root||root.closest('[hidden]'))return [];
 // Native closed details hide descendants visually, but do not set [hidden].
 // Include those nested accordions; exclude filtered/unselected/hidden controls.
 return [...root.querySelectorAll('details')].filter(n=>!n.closest('[hidden]'));
}
let floatingNavFrame=0;
function refreshFloatingNavigation(){
 const visible=!$('workspace').hidden;
 $('adminFloatingNav').hidden=!visible;document.body.classList.toggle('admin-floating-active',visible);
 if(!visible)return;
 const details=floatingAccordions();
 $('adminExpandAll').disabled=busy||!details.some(n=>!n.open);
 $('adminCollapseAll').disabled=busy||!details.some(n=>n.open);
 const save=$('adminSaveBar'),nav=$('adminFloatingNav');
 document.body.style.setProperty('--admin-float-nav-height',Math.ceil(nav.getBoundingClientRect().height)+'px');
 document.body.style.setProperty('--admin-float-save-height',(save.hidden?0:Math.ceil(save.getBoundingClientRect().height))+'px');
 const panel=$('adminSaveErrors');document.body.style.setProperty('--admin-error-panel-height',(panel.hidden?0:Math.ceil(panel.getBoundingClientRect().height))+'px');
}
function scheduleFloatingNavigation(){
 if(floatingNavFrame)return;
 floatingNavFrame=requestAnimationFrame(()=>{floatingNavFrame=0;refreshFloatingNavigation()});
}
function scrollAdminEdge(bottom){
 const root=document.scrollingElement||document.documentElement;
 window.scrollTo({top:bottom?Math.max(0,root.scrollHeight-innerHeight):0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
function setFloatingAccordions(open){
 if(busy||$('workspace').hidden)return;
 const nodes=floatingAccordions();
 // Open parents first and close children first, so every nested item follows.
 for(const node of open?nodes:nodes.slice().reverse())if(node.open!==open)node.open=open;
 if(!open){
  const root=$(floatingModuleRoots[module]);
  requestAnimationFrame(()=>{if(root?.isConnected&&!root.closest('[hidden]'))scrollToAdminItem(root)});
 }
 scheduleFloatingNavigation();scheduleResearchLocation();
}
$('adminScrollTop').addEventListener('click',()=>scrollAdminEdge(false));
$('adminScrollBottom').addEventListener('click',()=>scrollAdminEdge(true));
$('adminExpandAll').addEventListener('click',()=>setFloatingAccordions(true));
$('adminCollapseAll').addEventListener('click',()=>setFloatingAccordions(false));
$('workspace').addEventListener('toggle',scheduleFloatingNavigation,true);
window.addEventListener('resize',scheduleFloatingNavigation,{passive:true});
new MutationObserver(scheduleFloatingNavigation).observe($('workspace'),{attributes:true,attributeFilter:['hidden','open'],subtree:true,childList:true});
if(typeof ResizeObserver==='function'){const observer=new ResizeObserver(scheduleFloatingNavigation);observer.observe($('adminSaveBar'));observer.observe($('adminSaveErrors'));observer.observe($('adminFloatingNav'))}
function refreshAdminUX(){
 syncEditorLocation();refreshPublicLink();
 const bar=$('adminSaveBar'),save=$(adminSaveIds[module]);
 let dirty=false;try{dirty=!!save&&changed()}catch{}
 const count=parkedAdminDrafts.size+(dirty&&!parkedAdminDrafts.has(currentDraftKey())?1:0);
 const menus=new Set([...parkedAdminDrafts.values()].map(d=>d.module));if(dirty)menus.add(module);
 for(const n of $('workspace').querySelectorAll('[data-draft-key]'))n.classList.toggle('admin-has-draft',parkedAdminDrafts.has(n.dataset.draftKey)||(dirty&&n.dataset.draftKey===currentDraftKey()));
 const visible=!$('workspace').hidden&&count>0;
 for(const button of $('workspace').querySelectorAll('[data-module]'))button.classList.toggle('admin-has-draft',menus.has(button.dataset.module));
 $('adminBatchOpen').hidden=count<2&&!parkedAdminDrafts.size;
 $('adminBatchOpen').disabled=busy||batchRunning||!!batchRefresh;
 bar.hidden=!visible;document.body.classList.toggle('admin-saving-bar',visible);
 refreshFloatingNavigation();
 if(!visible){$('adminSaveMessage').textContent='';if(!batchRunning&&!busy&&(lastDraftJSON||queuedDraftJSON))clearActiveAdminDraft();return}
 scheduleAdminDraft();
 $('adminSaveState').textContent=batchRefresh?.uncertain?'저장 결과 확인 중':busy||batchRunning?'작업 진행 중…':menus.size+'개 메뉴 · '+count+'개 항목 · 저장되지 않은 변경사항';
 $('adminSaveContext').textContent=moduleNames[module]+(adminDraftStatus?' · '+adminDraftStatus:'');
 $('adminSaveNow').disabled=busy||batchRunning||!!batchRefresh||(!dirty&&!parkedAdminDrafts.size)||adminRecoveryAuthBlocked;$('adminSaveCancel').disabled=busy||batchRunning||!!batchRefresh||!dirty;$('adminReviewNow').disabled=busy||batchRunning||!!batchRefresh||!dirty;$('adminRenderPreview').disabled=$('adminRenderPreviewMobile').disabled=busy||batchRunning||!!batchRefresh||(!dirty&&!parkedAdminDrafts.size)||['dashboard','system'].includes(module)||adminRecoveryAuthBlocked;
}
function markAdminField(node,message){
 if(!node)return false;
 const visible=inlineEditors.get(node)?.editor||node;
 for(let p=visible.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
 visible.classList.add('admin-invalid');visible.setAttribute('aria-invalid','true');
 const error=el('p','admin-field-error',message);error.id='adminFieldError';visible.after(error);visible.setAttribute('aria-describedby',error.id);
 try{visible.focus({preventScroll:true})}catch{visible.focus()}
 notify(message,'error');
 requestAnimationFrame(()=>requestAnimationFrame(()=>scrollToReviewField(visible)));return true;
}
function clearAdminFieldError(){
 $('adminFieldError')?.remove();document.querySelectorAll('.admin-invalid').forEach(n=>{n.classList.remove('admin-invalid');n.removeAttribute('aria-invalid');if(n.getAttribute('aria-describedby')==='adminFieldError')n.removeAttribute('aria-describedby')});
}
// Collect issues without modifying draft data. Existing save validators remain authoritative.
function collectAdminReview(){
 const issues=[],seen=new Set(),byId=id=>$(id),str=v=>String(v??'').trim(),filled=v=>!!str(v),norm=v=>str(plainInline(str(v))).normalize('NFKC').replace(/\s+/g,' ').toLowerCase();
 const add=(level,node,message,context='')=>{
  if(typeof node==='string')node=$(node);
  const key=level+'|'+message+'|'+context+'|'+(node?.id||node?.getAttribute('aria-label')||'');
  if(seen.has(key))return;seen.add(key);issues.push({level,node:node||null,message,context});
 };
 const err=(node,msg,ctx)=>add('error',node,msg,ctx),warn=(node,msg,ctx)=>add('warning',node,msg,ctx);
 const need=(id,msg)=>{const n=$(id);if(n&&!filled(n.value??n.textContent))err(n,msg)};
 const validDate=(v,yearOnly=false)=>(yearOnly&&/^\d{4}$/.test(v))||validNewsDate(v);
 const validURL=v=>{try{const u=new URL(v);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password&&!/[\s…]/.test(v)}catch{return false}};
 const parse=s=>{try{return JSON.parse(s||'null')}catch{return null}};
 const changedFrom=(old,v,keys)=>!old||keys.some(k=>JSON.stringify(old[k])!==JSON.stringify(v[k]));
 const group=key=>[...$('workspace').querySelectorAll('[data-visual-target]')].find(n=>n.dataset.visualTarget===key&&!n.closest('[hidden]'))||null;
 const labelOf=n=>n?.labels?.[0]?.textContent?.trim()||n?.previousElementSibling?.tagName==='LABEL'&&n.previousElementSibling.textContent.trim()||n?.parentElement?.querySelector('label')?.textContent?.trim()||n?.getAttribute('aria-label')||'필수 문구';
 const fieldIn=(root,label)=>[...(root?.querySelectorAll('input,textarea,select')||[])].find(n=>labelOf(n).includes(label))||root;
 const contextOf=n=>{const path=[];for(let p=n?.parentElement;p;p=p.parentElement){if(p.tagName==='DETAILS')path.unshift(p.querySelector(':scope>summary>.admin-accordion-title')?.textContent||p.querySelector(':scope>summary')?.textContent||'분류');else if(p.classList.contains('pi-entry')||p.classList.contains('lecture-admin-row'))path.unshift(p.dataset.editorLocation||'항목')}return path.join(' / ')};
 const reviewVisible=n=>!(inlineEditors.get(n)?.editor||n).closest('[hidden]');
 const checkRequiredRoot=root=>{if(root)for(const n of root.querySelectorAll('input[data-admin-required],textarea[data-admin-required]'))if(reviewVisible(n)&&!filled(plainInline(str(n.value))))err(n,labelOf(n)+'을(를) 입력하세요.',contextOf(n))};
 const checkDuplicate=(rows,match)=>rows.some(match);
 const imageProblem=(node,path,valid,ctx)=>{if(path&&!valid(path))err(node,'이미지 경로 형식을 확인하세요.',ctx)};
 const validateFallback=(fn,node)=>{if(issues.some(x=>x.level==='error'))return;try{fn()}catch(e){err(node,e.message||'데이터 형식을 확인하세요.')}};
 if(module==='paper'){
  const v=values(),old=parse(baseline);
  if(!v.title)err('titleEditor','논문 제목을 입력하세요.');need('authors','저자를 입력하세요.');
  if(!/^\d{4}$/.test(v.year)||+v.year<1900||+v.year>2199)err('year','올바른 연도를 입력하세요.');
  if(v.doi&&!validDoi(v.doi))err('doi','DOI 형식을 확인하세요.');
  if(v.doi&&records.publications.some(p=>p.num!==selected&&normalizeDoi(p.doi)===v.doi))err('doi','이미 등록된 DOI입니다.');
  if(v.impact&&!/^\d+(?:\.\d+)?$/.test(v.impact))err('impact','IF는 숫자로 입력하세요.');
  if(v.date&&!validDate(v.date))err('date','실제 존재하는 출판일을 YYYY.MM 또는 YYYY.MM.DD로 입력하세요.');
  if(v.url&&!validURL(v.url))err('url','유효한 HTTP 또는 HTTPS 논문 주소를 입력하세요.');
  if(!['submitted','revised','accepted','in press','published'].includes(v.status))err('status','출판 상태를 확인하세요.');
  if(v.title&&changedFrom(old,v,['title','year'])&&checkDuplicate(records.publications,p=>p.num!==selected&&norm(p.title)===norm(v.title)&&String(p.year)===String(v.year)))warn('titleEditor','같은 제목과 연도의 논문이 이미 등록되어 있습니다.');
  if(['published','in press'].includes(v.status)&&changedFrom(old,v,['status','doi','url'])&&!v.doi&&!v.url)warn('url','출판 논문에 DOI와 원문 링크가 모두 없습니다.');
  if(v.date&&changedFrom(old,v,['date','year'])&&v.date.slice(0,4)!==v.year)warn('date','출판일의 연도와 논문 연도가 다릅니다.');
 }else if(module==='news'){
  const v=extraValues(),old=parse(extraBaseline);
  need('newsDate','날짜를 입력하세요.');need('newsEn','영문 소식을 입력하세요.');need('newsKo','한글 소식을 입력하세요.');
  if(v.date&&!validDate(v.date,true))err('newsDate','실제 존재하는 날짜를 입력하세요.');
  if(v.endDate&&(!validDate(v.endDate)||v.endDate<v.date))err('newsEndDate','유효한 종료일을 시작일 이후로 입력하세요.');
  if(v.url&&!validURL(v.url))err('newsUrl','유효한 HTTP 또는 HTTPS 기사 주소를 입력하세요.');
  if(!Object.hasOwn(newsCategoryLabels,v.category))err('newsCategory','소식 분류를 선택하세요.');
  if(v.ko&&changedFrom(old,v,['ko','title','date'])&&records.news.some((r,i)=>i!==extraSelected?.index&&r.date===v.date&&(norm(r.ko)===norm(v.ko)||(v.title&&norm(r.title)===norm(v.title)))))warn('newsKo','같은 날짜와 제목의 소식이 이미 등록되어 있습니다.');
 }else if(module==='members'||module==='alumni'){
  const v=extraValues(),old=parse(extraBaseline);
  need('memberKo','한글 이름을 입력하세요.');if(v.category!=='alumni')need('memberEn','영문 이름을 입력하세요.');
  if(!Object.hasOwn(memberLabels,v.category))err('memberCategory','구성원 분류를 선택하세요.');
  if(v.category==='student'&&!currentRoles.student.some(([role])=>role===v.role))err('memberRole','학위 과정을 선택하세요.');
  if(!Number.isInteger(Number(v.order))||Number(v.order)<1)err('memberOrder','표시 순서는 1 이상의 정수로 입력하세요.');
  if(v.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email))err('memberEmail','유효한 이메일 주소를 입력하세요.');
  if(v.category==='alumni'){
   const rows=[...$('alumniHistory').children];if(!rows.length)err('addHistory','졸업 이력을 한 건 이상 추가하세요.');
   rows.forEach((r,i)=>{const [date,role]=r.children;if(!/^\d{4}\.(0[1-9]|1[0-2])$/.test(date.value.trim()))err(date,'졸업 이력은 YYYY.MM 형식으로 입력하세요.','이력 '+(i+1));if(!Object.hasOwn(historyRoles,role.value))err(role,'학위 또는 직함을 선택하세요.','이력 '+(i+1))});
   if(v.ko&&!v.en&&changedFrom(old,v,['ko','en','category']))warn('memberEn','졸업생 영문 이름이 비어 있습니다.');
  }
  if(v.ko&&changedFrom(old,v,['ko','en','category'])&&Object.entries(records.members).some(([cat,rows])=>rows.some((r,i)=>!(extraSelected?.category===cat&&extraSelected.index===i)&&(norm(r.ko)===norm(v.ko)||(v.en&&norm(r.en)===norm(v.en))))))warn('memberKo','같은 이름의 구성원이 있습니다. 동명이인 또는 기존 등록 여부를 확인하세요.');
 }else if(module==='gallery'){
  const v=boardValues(),old=parse(boardBaseline);
  need('boardDate','날짜를 입력하세요.');if(v.date&&(!validDate(v.date)||v.date.length!==10))err('boardDate','실제 존재하는 날짜를 입력하세요.');
  if(!v.titleKo&&!v.titleEn)err('boardTitleKo','한글 또는 영문 앨범 제목을 입력하세요.');
  if(!boardPhotos.length)err('boardPhotos','사진을 한 장 이상 추가하세요.');
  if(boardPhotos.some(p=>!safeCover(p.path)&&!p.data))err('boardPhotos','연결된 사진 경로를 확인하세요.');
  if(new Set(boardPhotos.map(p=>p.path)).size!==boardPhotos.length)warn('boardPhotos','같은 사진 경로가 반복되어 있습니다.');
  if(changedFrom(old,v,['titleKo','titleEn'])&&!!v.titleKo!==!!v.titleEn)warn(v.titleKo?'boardTitleEn':'boardTitleKo','앨범 제목의 한글 또는 영문 버전이 비어 있습니다.');
  if(changedFrom(old,v,['date','titleKo','titleEn'])&&records.gallery.some(r=>r.id!==boardSelected&&r.date===v.date&&((v.titleKo&&norm(r.titleKo)===norm(v.titleKo))||(v.titleEn&&norm(r.titleEn)===norm(v.titleEn)))))warn('boardTitleKo','같은 날짜와 제목의 앨범이 이미 등록되어 있습니다.');
 }else if(module==='archive'&&archiveDraft){
  const d=archiveDraft,old=parse(archiveBaseline);
  if(!filled(d.title))err('arc-title','제목을 입력하세요.');need('arc-authors','저자 또는 발표자를 입력하세요.');
  for(const id of (archiveKind==='patent'?['arc-applicationNumber','arc-applicationDate','arc-filingCountry']:archiveKind==='book'?['arc-details']:['arc-conference']))need(id,'필수 정보를 입력하세요.');
  if(archiveKind==='patent'){
   for(const k of ['applicationDate','registrationDate'])if(d[k]&&(!validDate(d[k],true)||!/^(19|20)/.test(d[k])))err('arc-'+k,'날짜는 YYYY-MM-DD, YYYY-MM 또는 YYYY로 입력하세요.');
   if(d.registrationDate&&!d.registrationNumber)err('arc-registrationNumber','등록일자에 해당하는 등록번호를 입력하세요.');
   if(d.registrationDate&&d.applicationDate&&d.registrationDate.slice(0,Math.min(d.registrationDate.length,d.applicationDate.length))<d.applicationDate.slice(0,Math.min(d.registrationDate.length,d.applicationDate.length)))err('arc-registrationDate','등록일자는 출원일자보다 빠를 수 없습니다.');
   for(const k of ['applicationNumber','registrationNumber'])if(filled(d[k])&&changedFrom(old,d,[k,'filingCountry'])&&archiveRows().some(r=>r.id!==archiveId&&norm(r[k])===norm(d[k])&&norm(r.filingCountry)===norm(d.filingCountry)))warn('arc-'+k,'같은 출원국에서 동일한 번호가 등록되어 있습니다.');
  }else if(isConference()){
   const existing=archiveRows().find(r=>r.id===archiveId),keepLegacy=existing&&!existing.startDate&&!d.startDate&&!d.endDate&&existing.legacyDateLabel;
   if(!keepLegacy){if(!validDate(d.startDate)||d.startDate.length!==10||!/^(19|20)/.test(d.startDate))err('arc-startDate','유효한 시작일을 입력하세요.');if(d.endDate&&(!validDate(d.endDate)||d.endDate.length!==10||d.endDate<d.startDate||!/^(19|20)/.test(d.endDate)))err('arc-endDate','유효한 종료일을 시작일 이후로 입력하세요.');}
  }
  if(d.year&&!/^(?:19|20)\d{2}(?:~(?:(?:19|20)\d{2})?)?$/.test(d.year))err('arc-year','연도 형식을 확인하세요.');
  if(filled(d.title)&&changedFrom(old,d,['title','year'])&&archiveRows().some(r=>r.id!==archiveId&&norm(r.title)===norm(d.title)&&String(r.year)===String(d.year)))warn('arc-title','같은 제목과 연도의 실적이 이미 등록되어 있습니다.');
 }else if(module==='seminars'){
  const old=parse(weeklyBaseline)||[],dates=new Set();
  for(const r of weeklyDraft){
   const row=[...$('weeklyRows').children].find(n=>n.querySelector('.weekly-date')?.textContent===r.date),target=row?.querySelector('input')||$('weeklyTerm');
   if(!monday(r.date)||dates.has(r.date))err(target,'월요일 날짜 및 중복 여부를 확인하세요.',r.date);dates.add(r.date);
   if(duplicateWeeklyRow(r))err(target,'한 주에 동일한 발표자가 중복 지정되어 있습니다.',r.date);
   if(unregisteredWeeklySlot(r))err(target,'현재 구성원에 등록되지 않은 발표자가 있습니다.',r.date);
   if(r.status!=='off'&&r.date>=todaySeoul()&&weeklySlots.some(k=>!weeklyName(r[k]))&&!old.some(x=>JSON.stringify(x)===JSON.stringify(r)))warn(target,'발표자가 아직 지정되지 않은 자리가 있습니다.',r.date);
  }
  for(const n of $('weeklyRows').querySelectorAll('[aria-invalid="true"]'))err(n,'발표자 입력값을 확인하세요.');
 }else if(module==='lectures'){
  const old=parse(lectureBaseline)||[];
  for(const row of $('lectureGroups').querySelectorAll('.lecture-admin-row')){
   const inputs=row.querySelectorAll('input'),r=row.editorLocationRow,ctx=contextOf(row);
   if(!inputs[1]?.value.trim()&&!inputs[2]?.value.trim())err(inputs[1],'한글 또는 영문 강의명을 입력하세요.',ctx);
   else if(r&&!!filled(r.ko)!==!!filled(r.en)&&!old.some(x=>JSON.stringify(x)===JSON.stringify(r)))warn(filled(r.ko)?inputs[2]:inputs[1],'강의명의 한글 또는 영문 버전이 비어 있습니다.',ctx);
  }
  validateFallback(()=>validateLectures(lectureDraft),$('lectureGroups'));
 }else if(module==='professor'&&piDraft){
  checkRequiredRoot($('piSections'));
  const old=parse(piBaseline),summary=group('professor:summary'),profile=group('professor:profile');
  for(const [i,g] of (piDraft.piSummary||[]).entries()){
   const slot=$('piSections').querySelector('[data-pi-summary-slot="'+i+'"]'),ctx='상단 요약 구성 / 소주제 '+(i+1);
   for(const [key,label] of [['titleKo','소주제 제목 (한글)'],['titleEn','소주제 제목 (영문)']])if(!filled(g[key])||g[key].length>160)err(fieldIn(slot,label),'소주제 제목은 1~160자로 입력하세요.',ctx);
   if(!g.items.length&&changedFrom(old?.piSummary?.[i],g,['items']))warn(slot,'표시할 요약 항목이 없습니다.',ctx);
  }
  if(piDraft.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(piDraft.email))err(fieldIn(profile,'이메일'),'이메일 형식을 확인하세요.');
  if(piDraft.scholar&&!validPIHttps(piDraft.scholar))err(fieldIn(profile,'Google Scholar'),'Google Scholar 주소는 HTTPS URL이어야 합니다.');
  if(!piPhotoData&&!validPIPhoto(piDraft.photo))err(fieldIn(profile,'프로필 사진'),'사진은 HTTPS 주소 또는 covers/ 이미지 경로를 사용하세요.');
  if(!validCitationMetricsSettings(piDraft.citationMetrics))err(group('professor:stats'),'인용 지표 관리: 출처, 숫자 및 확인일을 확인하세요.');
  validateFallback(()=>validatePI(piDraft),summary||profile);
 }else if(module==='home'&&homeDraft){
  checkRequiredRoot($('homeFields'));const d=homeDraft,old=parse(homeBaseline);
  if(!validCitationMetricsSettings(d.citationMetrics))err(group('home:impact'),'인용 지표 관리: 출처, 숫자 및 확인일을 확인하세요.');
  for(const [key,label] of homeFontGroups)if(!Number.isFinite(d.fontSitePx[key])||d.fontSitePx[key]<8||d.fontSitePx[key]>100)err(fieldIn(group('home:font'),label),'글자 크기는 8~100px 범위로 입력하세요.',label);
  imageProblem(group('home:hero'),d.hero.image,safeCover,'메인 배너');
  if(!safeCover(d.hero.image))err(group('home:hero'),'배너 이미지를 확인하세요.');
  for(const [i,r] of (d.featured||[]).entries()){
   const node=group('home:featured')?.querySelector('[data-feature-slot="'+i+'"]'),ctx='대표 연구 성과 / '+(i+1);
   if(!homePapers().some(p=>p.num===r.num))err(node,'원본 논문을 다시 선택하세요.',ctx);
   if(!safeCover(r.image)||!r.image.startsWith('covers/research-admin-'))err(node,'메인 전용 연구 이미지를 업로드하세요.',ctx);
   for(const [k,l] of [['title','제목'],['note','성과 설명']])if(changedFrom(old?.featured?.find(x=>x.num===r.num),r,[k+'Ko',k+'En'])&&!!filled(r[k+'Ko'])!==!!filled(r[k+'En']))warn(node,'한글·영문 전용 '+l+' 중 한쪽만 입력되었습니다.',ctx);
  }
  for(const [key,source,id] of [['news',homeNews(),homeNewsKey],['recent',homePapers(),p=>p.num]]){
   const c=d[key],node=group('home:'+key);
   if(['manual','pinned'].includes(c.mode)&&c.ids.some(v=>!source.some(r=>String(id(r))===v)))err(node,'삭제되거나 상태가 변경된 원본을 제거하거나 다시 선택하세요.');
   if(c.mode==='pinned'&&c.ids.length>c.count)err(node,'고정 소식 수가 표시 개수보다 많습니다.');
   if(c.enabled&&c.mode==='manual'&&!c.ids.length&&changedFrom(old?.[key],c,['enabled','mode','ids']))warn(node,'직접 선택 방식이지만 표시할 항목이 없습니다.');
  }
  const gallery=group('home:gallery');if(d.gallery.photos.length>10||new Set(d.gallery.photos.map(r=>r.image)).size!==d.gallery.photos.length)err(gallery,'슬라이드 사진은 중복 없이 최대 10장 선택하세요.');
  for(const r of d.gallery.photos){const album=homeAlbums().find(a=>String(a.id)===String(r.albumId));if(!album||!safeCover(r.image)||!album.images.includes(r.image))err(gallery,'삭제된 갤러리 사진을 제거하거나 다시 선택하세요.',r.image)}
 }else if(isSitePage(module)&&sitePageDraft){
  checkRequiredRoot($('sitePageFields'));const d=sitePageDraft,old=parse(sitePageBaseline);
  if(module==='research'){
   for(const [tab,rows] of [['general',d.fields],['leader',d.leader?.fields||[]]])for(const [i,r] of rows.entries()){
    const key=researchTopicKey(tab,r,i),node=group(key),oldRows=tab==='leader'?old?.leader?.fields:old?.fields,prior=oldRows?.find(x=>x.topicId&&x.topicId===r.topicId)||oldRows?.[i],ctx=r.ko||r.en||key;
    imageProblem(node,r.img,siteImageOK,ctx);imageProblem(group(key+':list')||node,r.overviewImg,siteImageOK,ctx);
    for(const [j,item] of [r,...(r.detailSections||[])].entries()){
     const target=j?group(key+':sub:'+(j-1))||node:node,previous=j?prior?.detailSections?.[j-1]:prior;
     if(changedFrom(previous,item,['paperNums']))for(const num of item.paperNums||[])if(!records.publications.some(p=>p.num===num&&['published','in press'].includes(p.status)))warn(target,'연결된 논문 #'+num+'이 없거나 공개 출판 상태가 아닙니다.',ctx);
    }
   }
  }
  if(module==='facilities')for(const r of d.equipment){const node=group('facilities:item:'+r.id),prior=old?.equipment?.find(x=>x.id===r.id);imageProblem(node,r.img,siteImageOK,r.ko);if(!r.img&&changedFrom(prior,r,['img','ko','en']))warn(node,'장비 사진이 등록되어 있지 않습니다.',r.ko)}
  if(module==='introduction')imageProblem(group('introduction:banner'),d.banner?.img,siteImageOK,'소속 기관 사진 배너');
  validateFallback(()=>validateSitePages({...records.professor.sitePages,[module]:d}),$('sitePageFields'));
 }else if(module==='labels'){
  checkRequiredRoot($('labelsFields'));
 }
 // DOM validity catches changed malformed URL/email/number fields not covered by a module rule.
 // Do not use checkValidity(), which dispatches invalid events and may mutate native UI.
 const root=$(({paper:'editor',news:'extraEditor',members:'extraEditor',alumni:'extraEditor',archive:'archiveEditor',gallery:'boardEditor',professor:'piSections',home:'homeFields',labels:'labelsFields',lectures:'lectureGroups',introduction:'sitePageFields',research:'sitePageFields',facilities:'sitePageFields'})[module]);
 if(root)for(const n of root.querySelectorAll('input,textarea,select'))if(reviewVisible(n)&&n.value&&n.validity&&(n.validity.typeMismatch||n.validity.rangeOverflow||n.validity.rangeUnderflow||n.validity.badInput)&&!issues.some(x=>x.node===n&&x.level==='error'))err(n,labelOf(n)+'의 입력 형식 또는 범위를 확인하세요.',contextOf(n));
 return issues;
}
let reviewApproved=false;
// Position the input in the unobstructed space rather than at viewport center.
function scrollToReviewField(target){
 if(!target?.isConnected)return;
 refreshFloatingNavigation();
 const rect=target.getBoundingClientRect();
 let top=18,bottom=innerHeight-12;
 for(const id of ['adminFloatingNav','researchEditorLocation']){const n=$(id);if(!n.hidden){const r=n.getBoundingClientRect();if(r.height&&r.right>rect.left&&r.left<rect.right){const y=parseFloat(getComputedStyle(n).top);if(Number.isFinite(y)&&getComputedStyle(n).position==='sticky')top=Math.max(top,y+r.height+12);else if(r.top<=top)top=Math.max(top,r.bottom+12)}}}
 for(const id of ['adminSaveBar','adminSaveErrors']){const n=$(id);if(!n.hidden){const r=n.getBoundingClientRect();if(r.height&&r.right>rect.left&&r.left<rect.right)bottom=Math.min(bottom,r.top-12)}}
 const available=Math.max(0,bottom-top);const wanted=top+Math.max(0,(available-rect.height)/2);
 window.scrollTo({top:Math.max(0,scrollY+rect.top-wanted),behavior:'instant'});
}
function goToReviewIssue(issue){
 const dialog=$('adminReviewDialog');if(dialog.open)dialog.close();
 const node=issue.node;if(!node?.isConnected)return;
 const visible=inlineEditors.get(node)?.editor||node;
 for(let p=visible;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
 clearAdminFieldError();
 if(issue.level==='error'&&visible.matches('input,textarea,select,[contenteditable=true]')){markAdminField(node,issue.message);return}
 requestAnimationFrame(()=>{if(visible.matches('input,textarea,select,button,[contenteditable=true]'))try{visible.focus({preventScroll:true})}catch{};scrollToReviewField(visible)});
}
function renderAdminReview(issues){
 const dialog=$('adminReviewDialog'),errors=issues.filter(x=>x.level==='error'),warnings=issues.filter(x=>x.level==='warning');
 $('adminReviewTitle').textContent='저장 전 검수 · '+moduleNames[module];
 $('adminReviewSummary').textContent=errors.length?'수정 필수 '+errors.length+'건 · 확인 권장 '+warnings.length+'건. 오류를 수정한 후 저장하세요.':warnings.length?'필수 오류 없음 · 확인 권장 '+warnings.length+'건. 확인 후 저장할 수 있습니다.':'현재 검사에서 수정이 필요한 항목이 발견되지 않았습니다.';
 for(const [kind,rows,section,list] of [['error',errors,'adminReviewErrors','adminReviewErrorList'],['warning',warnings,'adminReviewWarnings','adminReviewWarningList']]){
  $(section).hidden=!rows.length;$(list).replaceChildren();
  for(const issue of rows){const li=el('li','review-item'),copy=el('div');li.dataset.level=kind;copy.append(el('strong','',issue.message));if(issue.context)copy.append(el('small','',issue.context));li.append(copy);
   if(issue.node?.isConnected){const b=el('button','','수정 위치 ↗');b.type='button';b.addEventListener('click',()=>goToReviewIssue(issue));li.append(b)}
   $(list).append(li);
  }
 }
 $('adminReviewContinue').hidden=!!errors.length;$('adminReviewContinue').disabled=busy||!!$(adminSaveIds[module])?.disabled||adminRecoveryAuthBlocked;
 if(!dialog.open)dialog.showModal();
}
// Keep blocking errors visible without a modal that prevents editing.
// Resolve the location again after a menu change because its form is rebuilt.
function describeSaveIssue(issue,owner=module){
 return {module:owner,key:currentDraftKey(),level:issue.level,message:issue.message,context:issue.context||'',fieldId:issue.node?.id||''};
}
function hideSaveErrors(){$('adminSaveErrors').hidden=true;$('adminSaveErrorsList').replaceChildren();scheduleFloatingNavigation()}
function jumpToSaveIssue(issue){
 if(busy||batchRunning)return;
 if(issue.key&&issue.key!==currentDraftKey()&&parkedAdminDrafts.has(issue.key)){if(!selectParkedRecord(issue.key))return}else if(issue.module&&issue.module!==module){setModule(issue.module);if(module!==issue.module)return}
 const same=collectAdminReview().find(x=>x.level==='error'&&x.message===issue.message&&(x.context||'')===issue.context);
 const node=same?.node||(issue.fieldId?$(issue.fieldId):null);
 if(node?.isConnected&&!((inlineEditors.get(node)?.editor||node).closest('[hidden]'))){goToReviewIssue({...issue,node});return}
 if(issue.module){$('moduleHeading').scrollIntoView({block:'start'});return}
}
function showSaveErrors(issues){
 const errors=issues.filter(x=>x.level==='error');
 if(!errors.length)return;
 if($('adminReviewDialog').open)$('adminReviewDialog').close();
 if($('adminBatchDialog').open)$('adminBatchDialog').close();
 const list=$('adminSaveErrorsList');list.replaceChildren();
 $('adminSaveErrorsTitle').textContent='저장 불가 · '+errors.length+'건';
 for(const issue of errors){
  const li=el('li'),b=el('button','',(issue.module?moduleNames[issue.module]+' · ':'')+(issue.key&&parkedAdminDrafts.has(issue.key)?draftTitle(parkedAdminDrafts.get(issue.key))+' · ':'')+issue.message+(issue.context?' · '+issue.context:''));
  b.type='button';b.addEventListener('click',()=>jumpToSaveIssue(issue));
  // Only recheck a known field in the current draft; leave other drafts and
  // batch-level errors untouched until the next full validation.
  li.adminSaveIssue=issue;li.append(b);list.append(li);
 }
 $('adminSaveErrors').hidden=false;refreshFloatingNavigation();
 const first=errors.find(x=>x.module);if(first)jumpToSaveIssue(first);
}
$('adminSaveErrorsClose').addEventListener('click',hideSaveErrors);
let saveErrorCheckFrame=0;
function recheckVisibleSaveErrors(){
 if($('adminSaveErrors').hidden||saveErrorCheckFrame)return;
 saveErrorCheckFrame=requestAnimationFrame(()=>{
  saveErrorCheckFrame=0;if($('adminSaveErrors').hidden||busy||batchRunning)return;
  const list=$('adminSaveErrorsList'),rows=[...list.children],key=currentDraftKey();
  if(!rows.some(li=>li.adminSaveIssue?.key===key&&li.adminSaveIssue?.fieldId))return;
  const issues=collectAdminReview().filter(x=>x.level==='error');
  for(const li of rows){const e=li.adminSaveIssue;if(e?.key===key&&e.module===module&&e.fieldId&&$(e.fieldId)&&!issues.some(x=>x.message===e.message&&(x.context||'')===e.context&&x.node?.id===e.fieldId))li.remove()}
  if(!list.children.length)hideSaveErrors();else $('adminSaveErrorsTitle').textContent='저장 불가 · '+list.children.length+'건';
 });
}
for(const event of ['input','change'])$('workspace').addEventListener(event,recheckVisibleSaveErrors,true);
function preflightAdmin(){
 clearAdminFieldError();
 const issues=collectAdminReview();
 if(issues.some(x=>x.level==='error')){showSaveErrors(issues.map(x=>describeSaveIssue(x)));return false}
 hideSaveErrors();
 if(!reviewApproved&&issues.some(x=>x.level==='warning')){renderAdminReview(issues);return false}
 return true;
}
$('adminReviewNow').addEventListener('click',()=>{if(!busy)renderAdminReview(collectAdminReview())});
$('adminReviewClose').addEventListener('click',()=>$('adminReviewDialog').close());
$('adminReviewRecheck').addEventListener('click',()=>renderAdminReview(collectAdminReview()));
$('adminReviewContinue').addEventListener('click',()=>{
 if(busy)return;const save=$(adminSaveIds[module]);if(!save||save.disabled||adminRecoveryAuthBlocked){$('adminReviewDialog').close();return}
 const issues=collectAdminReview();if(issues.some(x=>x.level==='error')){showSaveErrors(issues.map(x=>describeSaveIssue(x)));return}
 $('adminReviewDialog').close();reviewApproved=true;try{save.click()}finally{reviewApproved=false}
});
$('adminDashboardButton').addEventListener('click',()=>setModule('dashboard'));
$('archiveKind').addEventListener('change',updateAdminContext);
$('extraFilter').addEventListener('change',updateAdminContext);
$('adminSaveNow').addEventListener('click',()=>{const b=$(adminSaveIds[module]);if(busy||batchRunning||batchRefresh||adminRecoveryAuthBlocked)return;if(parkedAdminDrafts.size){openBatchDialog();return}if(!b)return;if(b.disabled){preflightAdmin();return}b.click()});
$('adminSaveCancel').addEventListener('click',()=>{if(busy||batchRefresh)return;const b=$(adminResetIds[module]);if(b)b.click();else if(module==='archive'&&discardOK())chooseArchive(archiveId);scheduleAdminUX()});
for(const id of new Set(Object.values(adminSaveIds)))$(id).addEventListener('click',e=>{if(adminRecoveryAuthBlocked){showAdminRecovery(adminRecoveryKind==='403'?'403':'401');e.preventDefault();e.stopImmediatePropagation()}else if(parkedAdminDrafts.size){e.preventDefault();e.stopImmediatePropagation();openBatchDialog()}else if(!preflightAdmin()){e.preventDefault();e.stopImmediatePropagation()}},true);
for(const event of ['input','change','click','toggle','focusin'])$('workspace').addEventListener(event,e=>{if((event==='input'||event==='change')&&e.target.classList?.contains('admin-invalid'))clearAdminFieldError();scheduleAdminUX()},true);
if(typeof MutationObserver==='function'){const observer=new MutationObserver(scheduleAdminUX);for(const id of new Set(Object.values(adminSaveIds)))observer.observe($(id),{attributes:true,attributeFilter:['disabled']});for(const n of $('workspace').querySelectorAll('small[id$="Dirty"],#dirty'))observer.observe(n,{childList:true,characterData:true,subtree:true})}


