/* ANML21 visual editor: authenticated same-origin activation or explicit related admin preview. */
(async function(){
 'use strict';
 const params=(window.ANMLRouteParams?window.ANMLRouteParams():new URLSearchParams(location.search));
 if(params.has('anml-draft-preview'))return;
 const admin='https://anml21-auth.mseanml21.workers.dev';
 const unified=location.origin===admin;
 const isolated=location.origin==='https://anml21-preview.mseanml21.workers.dev';
 const requestedEntry=(unified||isolated)&&params.get('anml-admin-entry')==='1';
 const linkedEntry=isolated&&params.get('anml-linked')==='1'&&!!window.opener;
 const related=!requestedEntry&&params.get('anml-edit')==='1'&&!!window.opener;
 const historyKey='anml21-admin-visited-v1',returnKey='anml21-admin-return-v1';
 const remembered=()=>{try{return localStorage.getItem(historyKey)==='1'}catch{return false}};
 const remember=()=>{try{localStorage.setItem(historyKey,'1');return true}catch{return false}};
 function publicRoute(){const u=new URL(location.href);if(document.documentElement.dataset.anmlRoute){u.pathname='/section.html';u.search=(window.ANMLRouteParams?window.ANMLRouteParams():new URLSearchParams(location.search)).toString()}for(const key of ['anml-admin-entry','anml-admin-remember','anml-edit','anml-focus','anml-linked'])u.searchParams.delete(key);return u.pathname+u.search+u.hash}
 function beginLogin(){try{sessionStorage.setItem(returnKey,publicRoute())}catch{}location.assign(admin+'/login')}
 function entryButton(label,action){const b=document.createElement('button');b.type='button';b.textContent=label;b.style.cssText='position:fixed;bottom:20px;left:18px;z-index:2147483000;background:#102946;color:white;border:1px solid #8fb2c6;border-radius:5px;padding:8px 12px;font:13px system-ui,sans-serif;cursor:pointer';b.addEventListener('click',action);document.body.append(b);return b}
 if(!unified&&!isolated){
  const nonce=params.get('anml-admin-remember');
  if(nonce&&window.opener&&/^[a-f0-9-]{36}$/i.test(nonce)){
   const source=window.opener;
   const confirm=e=>{if(e.origin!==admin||e.source!==source||e.data?.type!=='ANML_ADMIN_HISTORY_CONFIRMED'||e.data.nonce!==nonce)return;window.removeEventListener('message',confirm);const ok=remember();source.postMessage({type:'ANML_ADMIN_HISTORY_SAVED',nonce,ok},admin);location.replace(publicRoute())};
   window.addEventListener('message',confirm);source.postMessage({type:'ANML_ADMIN_HISTORY_REQUEST',nonce},admin);setTimeout(()=>{window.removeEventListener('message',confirm);if(new URLSearchParams(location.search).has('anml-admin-remember'))history.replaceState(history.state,'',publicRoute())},8000);
  }
  if(!related){if(remembered())entryButton('관리자 편집 시작',()=>{const u=new URL(publicRoute(),admin);u.searchParams.set('anml-admin-entry','1');location.assign(u.href)});return}
 }
 let authorized=false, checking=false, lastCheck=0, launch=null, channel=null, pendingRequest=null;
 async function verify(){
  // Isolated renderer only selects public locations; the bridge authenticates each actual edit.
  if(isolated){authorized=true;return true}
  if(!unified)return false;
  if(checking)return authorized;
  checking=true;
  try{const r=await fetch('/session',{cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(10000)});const u=r.ok?await r.json():null;authorized=!!u&&['owner','editor'].includes(u.role);}
  catch{authorized=false}finally{checking=false;lastCheck=Date.now()}
  if(authorized)remember();
  return authorized;
 }
 if(unified){
  const entry=requestedEntry;
  if(entry)history.replaceState(history.state,'',publicRoute());
  const ok=await verify();
  if(!ok){
   if(entry){beginLogin();return}
   let authButton=remembered()?entryButton('관리자 인증',beginLogin):null;
   const retry=async()=>{if(document.hidden||Date.now()-lastCheck<1200)return;if(await verify()){location.reload();return}if(!authButton&&remembered())authButton=entryButton('관리자 인증',beginLogin)};
   window.addEventListener('focus',retry);document.addEventListener('visibilitychange',retry);return;
  }
 }
 if(isolated&&(requestedEntry||linkedEntry)){remember();history.replaceState(history.state,'',publicRoute())}
 if(isolated&&!related&&!requestedEntry&&!remembered())return;
 if(isolated)authorized=true;
 let adminTab=related||linkedEntry?window.opener:null,pendingEdit='',pendingDirect=null,bridgeWindow=null,bridgeNonce='',bridgeTarget='',skipNamedLookup=false;
 const view=params.get('view')||'home',tab=params.get('tab')==='leader'?'leader':'general',topic=params.get('topic');
 let enabled=false,preview=false,current='',focused=false,payload=null,frame=0,readyTimer=0,hovered=null;
 const standalone=(unified||isolated)&&!related;
 const q=(sel,root=document)=>root.querySelector(sel);
 const all=(sel,root=document)=>Array.from(root.querySelectorAll(sel));
 const mark=(node,key)=>{if(node)node.dataset.visualTarget=key};
 function field(node,key){if(node)node.dataset.visualField=key}
 function bindFields(node,selectors){if(!node)return;for(const [key,selector] of Object.entries(selectors))for(const el of all(selector,node))field(el,key)}
 function markPage(){
  if(view==='home'){
   for(const [selector,key] of [['.brand-dual','logos'],['#home .hero-copy','hero'],['#research','research'],['#featured-research','featured'],['#news','news'],['#publications','recent'],['.home-impact','impact'],['.home-gallery-preview','gallery']])mark(q(selector),'home:'+key);
   const hero=q('#home .hero-copy');bindFields(hero,{eyebrow:'.hero-university .hero-lang-en,.hero-university .hero-lang-ko',title:'.hero-main-title .hero-lang-en,.hero-main-title .hero-lang-ko',body:'.hero-intro .hero-lang-en,.hero-intro .hero-lang-ko'});
   const research=q('#research');bindFields(research,{title:'.research-mission h2',kicker:'.institute-kicker',body:'.research-mission-lead'});
   all('#research .research-editorial-row').forEach((n,i)=>{field(q('h3',n),'area'+i+'title');field(q('p',n),'area'+i+'body')});
  }else if(view==='introduction'){
   for(const [sel,key] of [['.intro-editorial-lead','lead'],['.intro-campus-figure','banner'],['.leader-program-bilingual','program']])mark(q(sel),'introduction:'+key);
   bindFields(q('.intro-editorial-lead'),{title:'h2'});bindFields(q('.leader-program-bilingual'),{name:'.leader-program-heading h3',period:'.leader-program-period',title:'.leader-program-kicker',body:'.leader-program-topic'});
   all('.intro-editorial-chapter').forEach((n,i)=>{const key='introduction:section:'+i;mark(n,key);field(q('.intro-chapter-heading h3',n),'title');field(q('.intro-chapter-copy > p',n),'body');all('.intro-application',n).forEach((c,j)=>{mark(c,key+':card:'+j);bindFields(c,{title:'h4',body:'p'})})});
  }else if(view==='research'){
   if(topic){const key='research:'+tab+':topic:'+topic;mark(q('.research-topic-detail'),key);bindFields(q('.research-topic-description'),{body:'.research-topic-body'});field(q('.research-topic-detail > figure figcaption'),'credit');
    const title=q('#detail-title');if(title)field(title,'title');
    all('.research-topic-subsection').forEach((n,i)=>{mark(n,key+':sub:'+(n.dataset.visualSub??i));bindFields(n,{title:':scope > h2',body:'.research-topic-subsection-body'})});
   }else{
    mark(q('.research-leader-heading'),'research:leader:overview');mark(q('.research-general-heading'),'research:general:overview');
    const framework=q('.lab-framework');mark(framework,'research:general:framework');bindFields(framework,{kicker:'.defect-approach-kicker',title:':scope > h2',design:'.lab-framework-design .lab-framework-role',analysisRole:'.lab-framework-analysis .lab-framework-role',materials:'.lab-framework-design .lab-framework-name'});
    const names=all('.lab-framework-app .lab-framework-name',framework||document);['storage','photo','electro'].forEach((key,i)=>field(names[i],key));
    field(q('.lab-framework-analysis .lab-framework-name'),'analysis');
    for(const n of all('.research-leader-heading,.research-general-heading'))bindFields(n,{body:'.research-overview'});
    const panel=q('#research-panel-leader');if(panel){const overview=q('.research-leader-heading',panel),approach=Array.from(panel.children).find(n=>n.tagName==='SECTION'&&n!==overview&&!n.classList.contains('research-field-list'));if(approach)mark(approach,'research:leader:framework')}
    for(const tab of ['general','leader']){
     const panel=q('#research-panel-'+tab);if(!panel)continue;
     const heading=q('.research-topic-heading',panel),list=q('.research-field-list',panel);
     mark(heading,'research:'+tab+':overview-list');field(heading,'title');mark(list,'research:'+tab+':overview-list-body');
    }
    for(const n of all('.research-field-block[data-visual-target]'))bindFields(n,{title:'.research-field-heading h2 a',body:'.research-field-copy > p'});
   }
  }else if(view==='professor'){
   mark(q('.professor-profile'),'professor:profile');mark(q('.professor-summary-grid'),'professor:summary');all('.professor-summary-group').forEach((n,i)=>mark(n,'professor:summary:'+i));['education','career','awards','interests','stats','personal'].forEach((key,i)=>mark(q('#professor-section-'+(i+1)),'professor:'+key));
  }else if(view==='facilities'){all('.facility-section').forEach((n,i)=>mark(n,'facilities:category:'+i))}
  else if(view==='paper'||view==='leader-paper'){all('.paper-item[id^="paper-"]').forEach(n=>mark(n,'paper:'+n.id.slice(6)))}
  if(view!=='home'&&!all('#detail-content [data-visual-target]').length)mark(q('#detail-title'),pageTarget());
  else if(q('#detail-title')?.dataset.visualTarget===pageTarget())delete q('#detail-title').dataset.visualTarget;
 }
 function pageTarget(){
  if(view==='home')return 'home';
  if(['paper','leader-paper'].includes(view))return 'paper';
  if(['patent','leader-patent','international-conference','local-conference','book'].includes(view))return 'archive:'+({patent:'patent','leader-patent':'patent','international-conference':'international','local-conference':'local',book:'book'})[view];
  if(['research-professor','postdoc','student','researcher'].includes(view))return 'members:'+view;
  return ({lecture:'lectures',seminar:'seminars'})[view]||view;
 }
 const style=document.createElement('style');style.textContent=
 '.anml-visual-toolbar{position:fixed;z-index:2147483000;bottom:12px;left:12px;right:12px;display:flex;align-items:center;gap:8px;padding:10px 14px;border:1px solid #8fb2c6;background:#102946;color:#fff;border-radius:8px;box-shadow:0 3px 18px #0003;font:13px/1.4 system-ui,sans-serif;flex-wrap:wrap}.anml-visual-toolbar strong{font-size:14px}.anml-visual-toolbar span{flex:1;min-width:130px}.anml-visual-toolbar button{font:inherit;padding:8px 11px;border:1px solid #9db5c8;border-radius:5px;background:#fff;color:#102946;cursor:pointer;white-space:nowrap}.anml-visual-toolbar button[aria-pressed=true]{background:#d6edf1}.anml-visual-selected{outline:3px solid #2796ac!important;outline-offset:4px!important;scroll-margin-top:110px!important}.anml-visual-hover{outline:2px dashed #2796ac!important;outline-offset:2px!important}.anml-visual-toolbar .anml-visual-mode{font-size:11px;color:#c8dbe8}.anml-visual-edit-float{position:fixed;z-index:2147482999;background:#102946;color:white;border:1px solid #8fb2c6;border-radius:5px;padding:7px 10px;font:13px system-ui,sans-serif;cursor:pointer}.anml-visual-edit-float[hidden]{display:none!important}body.anml-visual-active{padding-bottom:100px}@media(max-width:600px){.anml-visual-toolbar{bottom:5px;left:5px;right:5px;padding:9px}.anml-visual-toolbar span{flex-basis:100%}body.anml-visual-active{padding-bottom:155px}}';
 style.textContent+='.anml-edit-confirmation{position:fixed;top:clamp(16px,12vh,96px);left:50%;transform:translateX(-50%);width:min(540px,calc(100% - 24px));box-sizing:border-box;z-index:2147483001;display:flex;align-items:flex-start;gap:12px;padding:16px 18px;background:#fff;color:#102946;border:2px solid #2796ac;border-left:6px solid #2796ac;border-radius:9px;box-shadow:0 8px 32px #10294640;font:14px/1.55 system-ui,sans-serif;text-align:left}.anml-edit-confirmation[hidden]{display:none!important}.anml-edit-confirmation-icon{display:grid;place-items:center;flex:0 0 30px;height:30px;border-radius:50%;background:#102946;color:#fff;font-size:20px;font-weight:700}.anml-edit-confirmation-copy{flex:1;min-width:0;overflow-wrap:anywhere}.anml-edit-confirmation-copy strong{display:block;font-size:17px;line-height:1.4;margin:0 0 5px}.anml-edit-confirmation-copy p{font:inherit;margin:0}.anml-edit-confirmation button{flex:none;background:#fff;border:1px solid #9db5c8;border-radius:5px;color:#102946;padding:6px 10px;cursor:pointer;font:inherit}.anml-edit-confirmation button:focus-visible{outline:2px solid #2796ac;outline-offset:3px}@media(max-width:600px){.anml-edit-confirmation{top:16px;padding:13px 11px;gap:8px}.anml-edit-confirmation-copy strong{font-size:15px}.anml-edit-confirmation-copy p{font-size:13px}.anml-edit-confirmation-icon{flex-basis:25px;height:25px;font-size:17px}}';
 document.head.append(style);
 const bar=document.createElement('div');bar.className='anml-visual-toolbar';bar.hidden=true;bar.style.display='none';
 const status=document.createElement('span'),title=document.createElement('strong'),note=document.createElement('div');note.className='anml-visual-mode';status.append(title,note);
 const select=document.createElement('button');select.type='button';select.textContent='영역 선택';select.setAttribute('aria-pressed','false');
 const edit=document.createElement('button');edit.type='button';edit.textContent='선택 영역 편집';
 const exit=document.createElement('button');exit.type='button';exit.textContent='편집 모드 종료';
 const openAdmin=document.createElement('button');openAdmin.type='button';openAdmin.textContent='새 관리자 탭 열기';openAdmin.hidden=true;openAdmin.style.display='none';
 function offerAdminTab(show){openAdmin.hidden=!show;openAdmin.style.display=show?'':'none'}
 function adminURL(target){const url=new URL(admin+'/admin.html');url.searchParams.set('edit',target);return url.href}
 openAdmin.addEventListener('click',()=>{if(!enabled||!authorized)return;hideConfirmation();const target=find(current)?current:pageTarget();const ref=window.open(adminURL(target),'_blank');if(ref){adminTab=ref;offerAdminTab(false);try{ref.focus()}catch{}note.textContent='별도 관리자 탭을 열었습니다. 기존 탭의 작업은 유지됩니다.'}else note.textContent='팝업 차단을 해제한 후 다시 시도하세요.'});
 bar.append(status,select,edit,openAdmin,exit);document.body.append(bar);
 // Success is acknowledged by the administrator, never inferred from focus or a popup.
 const confirmation=document.createElement('div');confirmation.className='anml-edit-confirmation';confirmation.hidden=true;
 const confirmationIcon=document.createElement('span');confirmationIcon.className='anml-edit-confirmation-icon';confirmationIcon.textContent='✓';confirmationIcon.setAttribute('aria-hidden','true');
 const confirmationCopy=document.createElement('div');confirmationCopy.className='anml-edit-confirmation-copy';confirmationCopy.setAttribute('role','status');confirmationCopy.setAttribute('aria-live','polite');confirmationCopy.setAttribute('aria-atomic','true');
 const confirmationClose=document.createElement('button');confirmationClose.type='button';confirmationClose.textContent='닫기';confirmationClose.setAttribute('aria-label','편집 위치 안내 닫기');
 confirmation.append(confirmationIcon,confirmationCopy,confirmationClose);document.body.append(confirmation);
 function hideConfirmation(){confirmation.hidden=true;confirmationCopy.replaceChildren()}
 function showConfirmation(){
  if(!enabled)return;
  const heading=document.createElement('strong'),body=document.createElement('p');
  heading.textContent='관리자 탭에 편집 위치를 표시했습니다.';
  body.textContent='브라우저 상단에서 관리자 탭으로 직접 전환하여 선택한 항목을 확인하세요.';
  confirmation.hidden=false;confirmationCopy.replaceChildren(heading,body);
 }
 confirmationClose.addEventListener('click',hideConfirmation);
 function activateStandalone(){if(!standalone||!authorized)return;enabled=true;launch.hidden=true;bar.hidden=false;bar.style.display='flex';document.body.classList.add('anml-visual-active');focused=false;schedule()}
 if(standalone){launch=document.createElement('button');launch.type='button';launch.className='anml-visual-edit-float';launch.style.cssText='bottom:20px;left:18px;z-index:2147483000';launch.textContent='관리자 편집 시작';launch.hidden=requestedEntry;document.body.append(launch);launch.addEventListener('click',async()=>{if(!await verify()){beginLogin();return}activateStandalone()});}
 const float=document.createElement('button');float.type='button';float.className='anml-visual-edit-float';float.hidden=true;float.textContent='이 영역 편집';document.body.append(float);
 let picking=false;
 const find=key=>{const matches=all('[data-visual-target]').filter(n=>n.dataset.visualTarget===key);return matches.find(visible)||matches[0]};
 function visible(n){return !!n&&n.getBoundingClientRect().height>0&&!n.closest('[hidden]')}
 function reveal(n){
  for(let p=n;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
  const detail=n.querySelector(':scope > details');if(detail)detail.open=true;
 }
 function name(n){const h=n?.matches('h1,h2,h3,h4')?n:n?.querySelector('h1,h2,h3,h4,th,td');return (h?.textContent||n?.dataset.visualTarget||'현재 페이지').trim().slice(0,80)}
 function placeFloat(){const n=find(current);if(!visible(n)||!enabled){float.hidden=true;return}const r=n.getBoundingClientRect();if(r.bottom<60||r.top>innerHeight-100){float.hidden=true;return}float.hidden=false;float.style.top=Math.max(65,Math.min(innerHeight-165,r.top+5))+'px';float.style.right=Math.max(8,innerWidth-r.right+5)+'px'}
 function choose(key,scroll=false){
  hideConfirmation();current=key||pageTarget();all('.anml-visual-selected').forEach(n=>n.classList.remove('anml-visual-selected'));
  const n=find(current);if(n){if(scroll)reveal(n);n.classList.add('anml-visual-selected');if(scroll)requestAnimationFrame(()=>n.scrollIntoView({block:'center',behavior:'auto'}))}
  title.textContent=n?name(n):'현재 페이지';note.textContent=preview&&current===params.get('anml-focus')?'저장 전 텍스트 미리보기 · 실제 홈페이지에는 반영되지 않습니다.':'영역 선택을 누르고 수정할 부분을 클릭하세요.';edit.textContent=n?'선택 영역 편집':'이 페이지 편집';placeFloat();return !!n;
 }
 function applyPreview(){
  if(!payload||!preview)return;const node=find(payload.target);if(!node)return;
  const lang=document.documentElement.lang==='ko'?'ko':'en';
  const nodes=all('[data-visual-field]',node).filter(n=>n.closest('[data-visual-target]')===node);
  if(node.dataset.visualField)nodes.push(node);
  if(view==='research'&&topic&&payload.target==='research:'+tab+':topic:'+topic){const t=q('#detail-title');if(t)nodes.push(t)}
  for(const n of nodes){const v=payload.fields[n.dataset.visualField];if(!v||typeof v.en!=='string'||typeof v.ko!=='string')continue;
   const l=n.classList.contains('hero-lang-ko')||n.closest('.leader-program-panel[lang="ko"]')?'ko':n.classList.contains('hero-lang-en')||n.closest('.leader-program-panel[lang="en"]')?'en':lang;
   const text=v[l];if(n.textContent!==text)n.textContent=text;
  }
 }
 function refresh(){
  frame=0;if(!enabled)return;markPage();
  if(!focused){const wanted=params.get('anml-focus')||pageTarget();const n=find(wanted);if(n){focused=choose(wanted,params.has('anml-focus'))}else if(!current)choose(wanted)}
  else if(current&&!find(current))choose(pageTarget());
  applyPreview();placeFloat();
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(refresh)}
 function directIsolatedEdit(ref,target){
  adminTab=ref;const request=crypto.randomUUID();pendingDirect={request,target};
  try{
   // Focus is requested during the original user gesture, not after a bridge round trip.
   ref.focus();ref.postMessage({type:'ANML_ADMIN_DIRECT_EDIT',request,target},admin);
   note.textContent='관리자 탭에서 편집 위치를 여는 중입니다.';
   setTimeout(()=>{if(pendingDirect?.request!==request)return;pendingDirect=null;adminTab=null;skipNamedLookup=true;note.textContent='관리자 탭 연결을 확인하지 못했습니다. 선택 영역 편집을 다시 누르면 연결 창을 사용합니다.';offerAdminTab(true)},2200);
   return true;
  }catch{pendingDirect=null;adminTab=null;return false}
 }
 function sendIsolatedEdit(target){
  if(bridgeWindow&&!bridgeWindow.closed){try{bridgeWindow.focus()}catch{}note.textContent='열린 관리자 연결 창을 확인해 주세요.';return}
  if(adminTab&&!adminTab.closed&&directIsolatedEdit(adminTab,target))return;
  bridgeNonce=crypto.randomUUID();bridgeTarget=target;
  const u=new URL(admin+'/edit-bridge');u.searchParams.set('nonce',bridgeNonce);
  // A named lookup can return a familiar cross-origin WindowProxy. Never navigate
  // an existing named window; only a newly created blank window becomes a bridge.
  if(!skipNamedLookup){
   let ref=null;try{ref=window.open('','anml21Admin')}catch{}
   if(ref){
    let href;try{href=ref.location.href}catch{}
    if(href===undefined){if(directIsolatedEdit(ref,target))return}
    else if(href==='about:blank'){
     try{ref.name='anml21Bridge-'+bridgeNonce;ref.location.replace(u.href);bridgeWindow=ref;ref.focus();note.textContent='관리자 탭 연결 중입니다.';return}catch{}
    }
    // Do not overwrite an unrelated same-origin page.
    skipNamedLookup=true;note.textContent='선택 영역 편집을 다시 눌러 관리자 연결 창을 열어 주세요.';return;
   }
  }
  skipNamedLookup=false;
  bridgeWindow=window.open(u.href,'_blank','popup,width=460,height=260');
  note.textContent=bridgeWindow?'관리자 탭 연결 중입니다.':'팝업을 허용한 뒤 다시 시도하세요.';
 }
 window.addEventListener('message',e=>{
  if(!isolated||e.origin!==admin||e.source!==bridgeWindow||!bridgeNonce||e.data?.nonce!==bridgeNonce)return;
  const d=e.data;
  if(d.type==='ANML_EDIT_BRIDGE_READY'){bridgeWindow.postMessage({type:'ANML_EDIT_BRIDGE_REQUEST',nonce:bridgeNonce,target:bridgeTarget},admin);return}
  if(d.type!=='ANML_EDIT_BRIDGE_RESULT')return;
  if(d.state==='reused'){note.textContent='기존 관리자 탭에 편집 위치를 전달했습니다. 자동 전환되지 않으면 해당 탭을 선택하세요.';showConfirmation();bridgeWindow=null;bridgeNonce=''}
  else if(d.state==='busy'){note.textContent='기존 관리자 탭의 작업 상태를 확인하거나 연결 창에서 새 탭을 열어 주세요.'}
  else if(d.state==='login'||d.state==='opening'){adminTab=bridgeWindow;note.textContent='관리자 탭을 열었습니다. 필요한 경우 로그인하세요.';bridgeWindow=null;bridgeNonce=''}
 });
 function sendEdit(){
  if(!enabled||unified&&!authorized)return;
  hideConfirmation();const target=find(current)?current:pageTarget();pendingEdit=target;offerAdminTab(false);
  if(isolated&&standalone){sendIsolatedEdit(target);return}
  if(!standalone&&adminTab&&!adminTab.closed){
   // A related tab can be focused directly inside the user's click.
   try{adminTab.focus()}catch{}
   try{adminTab.postMessage({type:'ANML_VISUAL_EDIT',target},admin);note.textContent='관리자 탭에서 편집 위치를 여는 중입니다.';return}catch{}
  }
  const url=adminURL(target);
  const tabs=[...knownTabs.values()].filter(x=>Date.now()-x.time<15000).sort((a,b)=>Number(b.active)-Number(a.active)||b.time-a.time);
  if(standalone){
   // Reuse an accessible admin WindowProxy without navigating or reloading its draft.
   let ref=adminTab&&!adminTab.closed?adminTab:null;
   if(!ref)try{ref=window.open('','anml21Admin')}catch{}
   let href='';try{href=ref?.location.href||''}catch{}
   if(ref&&href&&new URL(href,location.origin).origin===location.origin&&new URL(href).pathname==='/admin.html'){
    adminTab=ref;const request=crypto.randomUUID();pendingDirect={request,target};
    try{ref.focus();ref.postMessage({type:'ANML_ADMIN_DIRECT_EDIT',request,target},admin);note.textContent='관리자 탭에서 편집 위치를 여는 중입니다.';
     setTimeout(()=>{if(pendingDirect?.request===request){pendingDirect=null;note.textContent='관리자 탭의 응답을 확인하지 못했습니다. 관리자 탭을 확인하거나 새 탭을 여세요.';offerAdminTab(true)}},2200);return
    }catch{pendingDirect=null}
   }
   // An unrelated browsing context cannot be focused by a cross-tab message.
   // Keep its draft intact rather than navigating its URL.
   if(ref&&href==='about:blank'){
    if(tabs.length){try{ref.close()}catch{}}
    else{adminTab=ref;try{ref.location.replace(url);ref.focus();note.textContent='관리자 탭을 열었습니다.';return}catch{}}
   }
   if(channel&&tabs.length){const request=crypto.randomUUID();pendingRequest=request;channel.postMessage({type:'edit',id:tabs[0].id,request,target});note.textContent='기존 관리자 탭으로 편집 위치를 전달했습니다.';setTimeout(()=>{if(pendingRequest===request){pendingRequest=null;knownTabs.delete(tabs[0].id);note.textContent='기존 관리자 탭의 응답이 없습니다. 새 관리자 탭을 열 수 있습니다.';offerAdminTab(true)}},1800);return;}
  }
  adminTab=window.open(url,unified?'anml21Admin':'_blank');
  if(!adminTab){note.textContent='새 탭이 차단되었습니다. 팝업 허용 후 다시 누르세요.';return}
  try{adminTab.focus()}catch{}note.textContent='관리자 탭을 열었습니다. 필요하면 로그인하세요.';
 }
 edit.addEventListener('click',sendEdit);float.addEventListener('click',sendEdit);
 select.addEventListener('click',()=>{hideConfirmation();picking=!picking;select.setAttribute('aria-pressed',String(picking));note.textContent=picking?'수정하려는 영역을 클릭하세요. 링크 이동은 영역 선택을 해제한 뒤 가능합니다.':'영역 선택이 해제되었습니다.';if(hovered)hovered.classList.remove('anml-visual-hover')});
 document.addEventListener('pointerover',e=>{if(!enabled||!picking)return;const n=e.target.closest?.('[data-visual-target]');if(hovered!==n){hovered?.classList.remove('anml-visual-hover');hovered=n;hovered?.classList.add('anml-visual-hover')}},true);
 document.addEventListener('click',e=>{
  if(!enabled||bar.contains(e.target)||float.contains(e.target)||confirmation.contains(e.target))return;
  const n=e.target.closest?.('[data-visual-target]');
  if(picking&&n){e.preventDefault();e.stopImmediatePropagation();picking=false;select.setAttribute('aria-pressed','false');hovered?.classList.remove('anml-visual-hover');choose(n.dataset.visualTarget);return}
  const link=e.target.closest?.('a[href]');if(link&&!link.target&&!link.getAttribute('href').startsWith('#')&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){
   const u=new URL(link.href);if(u.origin===location.origin&&(u.pathname==='/'||u.pathname.endsWith('/index.html')||u.pathname.endsWith('/section.html'))){u.searchParams.set(standalone?'anml-admin-entry':'anml-edit','1');u.searchParams.delete(standalone?'anml-edit':'anml-admin-entry');u.searchParams.delete('anml-focus');link.href=u.href}
  }
 },true);
 function stop(){hideConfirmation();enabled=false;bar.style.display='none';float.hidden=true;document.body.classList.remove('anml-visual-active');all('.anml-visual-selected,.anml-visual-hover').forEach(n=>n.classList.remove('anml-visual-selected','anml-visual-hover'))}
 const knownTabs=new Map();
 function discover(){if(channel)channel.postMessage({type:'discover',request:crypto.randomUUID()})}
 if(unified&&typeof BroadcastChannel==='function'){
  try{channel=new BroadcastChannel('anml21-admin-navigation-v1');channel.onmessage=event=>{const d=event.data;if(!d||typeof d!=='object')return;
   if(d.type==='present'&&typeof d.id==='string'){knownTabs.set(d.id,{id:d.id,time:Date.now(),active:!!d.active});return}
   if(d.type==='result'&&d.request===pendingRequest){pendingRequest=null;note.textContent=d.ok?'기존 관리자 탭의 편집 위치를 열었습니다. 브라우저가 자동 전환을 차단하면 해당 탭을 선택하거나 새 탭을 여세요.':'관리자 탭의 미저장 변경사항 또는 작업 상태를 확인하세요.';if(d.ok)showConfirmation();else hideConfirmation();offerAdminTab(!!d.ok&&document.hasFocus())}
   if(d.type==='logout'){knownTabs.delete(d.id);authorized=false;stop();if(launch){launch.textContent='관리자 인증';launch.hidden=!remembered();}}
  };discover();if(standalone){window.addEventListener('focus',discover);setInterval(()=>{if(!document.hidden&&authorized)discover()},10000)}}catch{}
 }
 if(unified){
  const refreshAuth=async()=>{if(document.hidden||Date.now()-lastCheck<1200)return;const ok=await verify();if(!ok){stop();if(launch){launch.textContent='관리자 인증';launch.hidden=!remembered();}}else if(launch&&!enabled){launch.textContent='관리자 편집 시작';launch.hidden=false;}};
  window.addEventListener('focus',refreshAuth);document.addEventListener('visibilitychange',refreshAuth);
 }
 exit.addEventListener('click',()=>{if(standalone){stop();if(launch){launch.textContent=authorized?'관리자 편집 시작':'관리자 인증';launch.hidden=!authorized&&!remembered()}return}adminTab?.postMessage({type:'ANML_VISUAL_DISABLE'},admin);const u=new URL(location.href);u.searchParams.delete('anml-edit');u.searchParams.delete('anml-focus');location.replace(u.href)});
 window.addEventListener('message',e=>{
  if(e.origin!==admin||!e.data)return;
  if(isolated&&standalone&&e.source===window.opener&&e.data.type==='ANML_ADMIN_LINK_READY'){adminTab=e.source;return}
  if(e.source!==adminTab)return;
  const d=e.data;
  if(standalone){
   if(d.type==='ANML_ADMIN_DIRECT_RESULT'&&d.request===pendingDirect?.request){pendingDirect=null;pendingEdit='';note.textContent=d.ok?'관리자 탭의 편집 위치를 열었습니다.':'관리자 탭의 미저장 변경사항 또는 작업 상태를 확인하세요.';if(d.ok)showConfirmation();else hideConfirmation();offerAdminTab(!!d.ok&&document.hasFocus())}
   else if(d.type==='ANML_ADMIN_READY'&&pendingDirect)adminTab.postMessage({type:'ANML_ADMIN_DIRECT_EDIT',...pendingDirect},admin);
   return;
  }
  if(d.type==='ANML_ADMIN_READY'&&enabled&&pendingEdit){adminTab.postMessage({type:'ANML_VISUAL_RECONNECT',target:pendingEdit},admin);return}
  if(d.type==='ANML_VISUAL_ENABLE'){remember();enabled=true;clearInterval(readyTimer);preview=!!d.preview&&params.has('anml-focus')&&d.target===params.get('anml-focus');bar.hidden=false;bar.style.display='flex';document.body.classList.add('anml-visual-active');schedule()}
  else if(d.type==='ANML_VISUAL_PREVIEW'&&enabled&&preview&&d.target===params.get('anml-focus')&&d.fields&&typeof d.fields==='object'){payload=d;schedule()}
  else if(d.type==='ANML_VISUAL_RESULT'&&enabled){pendingEdit='';note.textContent=d.ok?'편집 위치를 열었습니다. 자동 전환되지 않으면 관리자 탭을 선택하세요.':'관리자 탭의 미저장 변경사항을 확인하세요.';if(d.ok)showConfirmation();else hideConfirmation()}
  else if(d.type==='ANML_VISUAL_END'){stop();const u=new URL(location.href);u.searchParams.delete('anml-edit');u.searchParams.delete('anml-focus');location.replace(u.href)}
 });
 window.addEventListener('scroll',placeFloat,{passive:true});window.addEventListener('resize',schedule,{passive:true});
 window.addEventListener('research-tab-change',()=>{focused=true;choose(pageTarget());schedule()});
 if(typeof MutationObserver==='function'){new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','lang']});new MutationObserver(schedule).observe(document.documentElement,{attributes:true,attributeFilter:['lang']})}
 function ready(){try{adminTab?.postMessage({type:'ANML_VISUAL_READY'},admin)}catch{}}
 if(isolated&&standalone&&window.opener&&!linkedEntry)try{window.opener.postMessage({type:'ANML_ADMIN_LINK_CHECK'},admin)}catch{}
 if(requestedEntry&&standalone)activateStandalone();
 if(related){ready();let attempts=0;readyTimer=setInterval(()=>{if(++attempts>15)clearInterval(readyTimer);else ready()},1000);}Promise.resolve(window.ANMLContentReady).then(schedule,schedule);window.addEventListener('load',schedule,{once:true});
})();
