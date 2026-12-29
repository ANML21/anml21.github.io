
(()=>{'use strict';
if(location.origin!=='https://anml21-auth.mseanml21.workers.dev')return;
const $=id=>document.getElementById(id);
const repo='ANML21/anml21.github.io',branch='main';
const fieldNames=['title','authors','journal','impact','status','year','date','citation','publisher','url','note'];
const doiSyncFields=fieldNames.filter(k=>k!=='note');
const paperStatusRank={submitted:0,revised:1,accepted:2,'in press':3,published:4};
let pendingDoiLookup=null,lastDoiLookup='',doiLookupTimer;
function normalizeDoi(input){
 const value=String(input??'').trim().replace(/^doi:\s*/i,'');
 if(!/^https?:\/\/(?:dx\.)?doi\.org\//i.test(value))return value.toLowerCase();
 try{return decodeURIComponent(new URL(value).pathname.slice(1)).toLowerCase()}catch{return ''}
}
const validDoi=s=>/^10\.\d{4,9}\/[^\s<>]+$/.test(s);
const doiLocked=k=>$('doi-lock-'+k).checked;
function updateDoiHint(){
 const doi=normalizeDoi($('doi').value),locked=doiSyncFields.filter(doiLocked).length;
 $('doiSyncHint').textContent=!doi?'DOI를 입력하면 연동할 수 있습니다.':!$('doiAuto').checked?'매일 자동 갱신 중지':'자동 갱신 허용 '+(doiSyncFields.length-locked)+'개 · 잠금 '+locked+'개';
}
function markDoiManual(k){
 if(busy)return;
 if(doiSyncFields.includes(k))$('doi-lock-'+k).checked=true;
 updatePreview();
}
function cancelDoiLookup(){
 clearTimeout(doiLookupTimer);
 const running=pendingDoiLookup;
 pendingDoiLookup=null;
 running?.controller.abort();
 $('lookup').disabled=false;
}
let records=null,sourceSha='',installedHead='',selected=null,baseline=null,coverData='',coverRemoved=false,busy=false,busyProtect=false;
let workerVersion=0,sessionRole='',maintenanceResult=null,figureDraft=[];
const ISOLATED_PREVIEW_ORIGIN='https://anml21-preview.mseanml21.workers.dev';
let isolatedPreviewOrigin='';
let module='paper',extraSelected=null,extraBaseline=null,extraImageData='',extraRemoved=false;
const dataFiles={"publications":"data/papers.json","patent":"data/patents.json","international":"data/international-conferences.json","local":"data/local-conferences.json","book":"data/books.json","members":"data/members.json","professor":"data/professor.json","news":"data/news.json","gallery":"data/gallery.json","seminars":"data/seminars.json"};
// All manual reorder controls share one card-level drag interaction. The draft is
// only mutated on a valid drop; native controls and accordion clicks still work.
const adminReorderCards=new WeakMap(),adminReorderZones=new WeakMap();
const adminReorderControl='button,input,select,textarea,label,a,[contenteditable]:not([contenteditable=false]),[role=button],[role=combobox],[role=textbox],[role=checkbox],[data-no-reorder]';
const adminReorderMarks=['admin-reorder-before','admin-reorder-after','admin-reorder-left','admin-reorder-right','admin-reorder-append'];
let adminReorderArmed=null,adminReorderActive=null,adminReorderTarget=null;
function bindAdminReorder(card,arr,index,redraw,options={}){
 const d={card,arr,index,redraw,family:options.family||arr,grid:!!options.grid};
 adminReorderCards.set(card,d);card.dataset.reorderCard='';card.draggable=false;
 // Keep image dragging from taking priority over dragging the enclosing card.
 for(const image of card.querySelectorAll('img'))image.draggable=false;
 if(!card.hasAttribute('title'))card.title='버튼·입력란 외의 영역을 끌어 순서를 변경하세요.';
 return d;
}
function bindAdminReorderZone(zone,arr,redraw,family){adminReorderZones.set(zone,{card:zone,arr,redraw,family,index:arr.length,zone:true})}
function clearAdminReorderTarget(){if(adminReorderTarget)adminReorderTarget.card.classList.remove(...adminReorderMarks);adminReorderTarget=null}
function clearAdminReorder(){
 clearAdminReorderTarget();if(adminReorderActive)adminReorderActive.card.classList.remove('admin-reorder-source');
 if(adminReorderArmed)adminReorderArmed.card.draggable=false;
 adminReorderArmed=null;adminReorderActive=null;document.body.classList.remove('admin-reordering');
}
function adminReorderSlot(source,target,boundary){
 if(!source||!target||source.family!==target.family)return null;
 if(source.arr!==target.arr&&target.arr.includes(source.arr[source.index]))return null;
 const insertion=source.arr===target.arr?boundary-(boundary>source.index?1:0):boundary;
 if(source.arr===target.arr&&insertion===source.index)return null;
 return Math.max(0,Math.min(insertion,target.arr.length-(source.arr===target.arr?1:0)));
}
function locateAdminReorderTarget(e){
 const source=adminReorderActive;if(!source)return null;
 for(let n=e.target;n&&n!==document.body;n=n.parentElement){
  const target=adminReorderCards.get(n)||adminReorderZones.get(n);
  if(!target||target.family!==source.family)continue;
  if(target.zone)return { ...target, boundary:target.arr.length,mark:'admin-reorder-append'};
  const rect=n.getBoundingClientRect();
  const horizontal=target.grid&&[...n.parentElement.children].some(other=>other!==n&&adminReorderCards.get(other)?.family===target.family&&Math.abs(other.getBoundingClientRect().top-rect.top)<5&&Math.abs(other.getBoundingClientRect().left-rect.left)>5);
  const after=horizontal?e.clientX>=rect.left+rect.width/2:e.clientY>=rect.top+rect.height/2;
  return {...target,boundary:target.index+(after?1:0),mark:horizontal?(after?'admin-reorder-right':'admin-reorder-left'):(after?'admin-reorder-after':'admin-reorder-before')};
 }
 return null;
}
document.addEventListener('pointerdown',e=>{
 if(adminReorderActive||e.button!==0)return;
 if(adminReorderArmed){adminReorderArmed.card.draggable=false;adminReorderArmed=null}
 const card=e.target.closest?.('[data-reorder-card]');
 if(!card||busy||e.target.closest(adminReorderControl))return;
 const d=adminReorderCards.get(card);if(!d)return;
 adminReorderArmed=d;card.draggable=true;
},true);
document.addEventListener('pointerup',()=>{if(!adminReorderActive&&adminReorderArmed){adminReorderArmed.card.draggable=false;adminReorderArmed=null}},true);
document.addEventListener('dragstart',e=>{
 const d=adminReorderArmed;
 if(!d||busy||e.target!==d.card){if(e.target.closest?.('[data-reorder-card]'))e.preventDefault();return}
 adminReorderActive=d;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('application/x-anml21-reorder','card');e.dataTransfer.setData('text/plain','ANML21 card reorder');
 const rect=d.card.getBoundingClientRect();e.dataTransfer.setDragImage(d.card,Math.min(Math.max(e.clientX-rect.left,0),rect.width),Math.min(Math.max(e.clientY-rect.top,0),rect.height));
 requestAnimationFrame(()=>{if(adminReorderActive===d){d.card.classList.add('admin-reorder-source');document.body.classList.add('admin-reordering')}});
},true);
document.addEventListener('dragover',e=>{
 if(!adminReorderActive)return;
 e.preventDefault();e.stopPropagation();
 const target=locateAdminReorderTarget(e);
 const index=target&&adminReorderSlot(adminReorderActive,target,target.boundary);
 clearAdminReorderTarget();e.dataTransfer.dropEffect=index===null?'none':'move';
 if(index!==null){adminReorderTarget=target;target.card.classList.add(target.mark)}
},true);
document.addEventListener('drop',e=>{
 const source=adminReorderActive;if(!source)return;
 e.preventDefault();e.stopPropagation();
 const target=locateAdminReorderTarget(e),index=target&&adminReorderSlot(source,target,target.boundary);
 clearAdminReorder();
 if(busy||index===null||!target||!source.card.isConnected||!target.card.isConnected)return;
 const [value]=source.arr.splice(source.index,1);target.arr.splice(index,0,value);target.redraw();
},true);
document.addEventListener('dragend',clearAdminReorder,true);
window.addEventListener('blur',clearAdminReorder);
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(tag==='button'&&(text==='↑'||text==='↓')){n.classList.add('reorder-chevron',text==='↑'?'chevron-up':'chevron-down');n.setAttribute('aria-label',text==='↑'?'위로 이동':'아래로 이동');n.title=text==='↑'?'위로 이동':'아래로 이동'}else if(text!==undefined)n.textContent=text;return n}
const titleScriptChars=new Map();
for(const [tag,chars,plain] of [['sub','₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₒₓₔₕₖₗₘₙₚₛₜᵢⱼᵣᵤᵥ','0123456789+-=()aeoxəhklmnpstijruv'],['sup','⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁱⁿ','0123456789+-=()in']]){Array.from(chars).forEach((ch,i)=>titleScriptChars.set(ch,{tag,text:Array.from(plain)[i]}))}
function normalizedTitleRuns(p){
 const plain=String(p.title||''),runs=p.titleRuns,source=Array.isArray(runs)&&runs.every(r=>r&&typeof r.text==='string'&&Array.isArray(r.tags))&&runs.map(r=>r.text).join('')===plain?runs:[{text:plain,tags:[]}],out=[];
 for(const r of source)for(const ch of r.text){const mapped=titleScriptChars.get(ch),vert=r.tags.includes('sub')?'sub':r.tags.includes('sup')?'sup':mapped?.tag;const tags=[...(vert?[vert]:[]),...(r.tags.includes('i')?['i']:[])],last=out.at(-1),text=mapped?.text||ch;if(last&&last.tags.join(',')===tags.join(','))last.text+=text;else out.push({text,tags})}return out
}

function inlineTokens(value){
 const src=String(value??''),out=[],stack=[];let pos=0;
 const re=/<\/?(?:sub|sup|i)>/g;let m;
 const add=t=>{if(t)out.push({text:t.replace(/&(?:amp|lt|gt);/g,v=>({'&amp;':'&','&lt;':'<','&gt;':'>'}[v])),tags:[...new Set(stack)]})};
 while((m=re.exec(src))){add(src.slice(pos,m.index));const tag=m[0].replace(/[<>/]/g,'');if(m[0][1]==='/'){const k=stack.lastIndexOf(tag);if(k>=0)stack.splice(k,1);else add(m[0])}else stack.push(tag);pos=re.lastIndex}add(src.slice(pos));return out
}
function renderInline(target,value){if(!target)return;const src=String(value??'');if(!/<\/?(?:sub|sup|i)>|&(?:amp|lt|gt);/.test(src)){target.textContent=src;return}target.replaceChildren();for(const r of inlineTokens(src)){let parent=target;for(const tag of ['sub','sup','i'])if(r.tags.includes(tag)){const e=document.createElement(tag);parent.append(e);parent=e}parent.append(document.createTextNode(r.text))}}
function plainInline(value){return inlineTokens(value).map(r=>r.text).join('')}

const inlineEditors=new WeakMap();
function attachInlineEditor(input,multiline=false){
 const toolbar=el('div','format-toolbar'),editor=el('div','title-editor inline-rich-editor');toolbar.setAttribute('role','group');toolbar.setAttribute('aria-label','텍스트 서식');
 editor.contentEditable=String(!busy);editor.setAttribute('role','textbox');editor.setAttribute('aria-multiline',String(multiline));editor.setAttribute('aria-label',input.getAttribute('aria-label')||input.labels?.[0]?.textContent||'서식 편집');editor.tabIndex=0;editor.classList.toggle('inline-single',!multiline);if(multiline)editor.style.minHeight=Math.max(68,(input.rows||3)*22)+'px';
 // Keep formatting buttons outside their field label: otherwise the browser
 // treats the first button as the label's implicit control.
 const wrappingLabel=input.closest('label'),fieldLabel=wrappingLabel||input.labels?.[0];
 if(wrappingLabel)wrappingLabel.after(input);
 input.hidden=true;input.style.display='none';input.before(toolbar,editor);
 if(fieldLabel){
  fieldLabel.removeAttribute('for');
  fieldLabel.addEventListener('click',()=>{if(!busy)editor.focus()});
 }
 const render=()=>renderInline(editor,input.value);render();
 let selection=null;
 function remember(){const s=window.getSelection();if(s?.rangeCount&&editor.contains(s.anchorNode)&&editor.contains(s.focusNode))selection=s.getRangeAt(0).cloneRange()}
 function runs(){
  const out=[];const add=(text,tags)=>{if(!text)return;const t=multiline?text.replace(/\r\n?/g,'\n'):text.replace(/[\r\n\t]+/g,' ');const last=out.at(-1);if(last&&last.tags.join()===tags.join())last.text+=t;else out.push({text:t,tags:[...tags]})};
  function walk(n,active){if(n.nodeType===3){add(n.nodeValue,active);return}if(n.nodeType!==1)return;const tag=n.tagName.toLowerCase();if(tag==='br'){add('\n',active);return}let tags=[...active];const va=n.style.verticalAlign;if(tag==='sub'||va==='sub'){tags=tags.filter(t=>t!=='sup');tags.push('sub')}else if(tag==='sup'||va==='super'){tags=tags.filter(t=>t!=='sub');tags.push('sup')}else if(va==='baseline')tags=tags.filter(t=>t!=='sub'&&t!=='sup');if(tag==='i'||tag==='em'||n.style.fontStyle==='italic')tags.push('i');if(n.style.fontStyle==='normal')tags=tags.filter(t=>t!=='i');tags=['sub','sup','i'].filter(t=>tags.includes(t));if((tag==='div'||tag==='p')&&out.length&&!out.at(-1).text.endsWith('\n'))add('\n',active);for(const c of n.childNodes)walk(c,tags)}
  for(const child of editor.childNodes)walk(child,[]);return out
 }
 const escape=t=>t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 function serialize(){return runs().map(r=>r.text.split('\n').map(t=>{if(!t)return '';let v=escape(t);for(const tag of [...r.tags].reverse())v='<'+tag+'>'+v+'</'+tag+'>';return v}).join('\n')).join('')}
 function sync(){const next=serialize();if(next!==input.value){input.value=next;input.dispatchEvent(new Event('input',{bubbles:true}))}}
 for(const [command,label,tag] of [['subscript','아래첨자','sub'],['superscript','위첨자','sup'],['italic','기울임','i'],['removeFormat','Normal','']]){
  const b=el('button');b.type='button';b.title=label;if(tag==='i')b.append(el('i','','I'),document.createTextNode(' '+label));else if(tag)b.append(document.createTextNode('x'),el(tag,'','2'),document.createTextNode(' '+label));else b.textContent=label;
  b.addEventListener('mousedown',e=>{remember();e.preventDefault()});b.addEventListener('click',()=>{if(busy)return;remember();if(!selection||selection.collapsed||!editor.contains(selection.commonAncestorContainer)){notify('먼저 서식을 적용할 글자를 선택하세요.');return}editor.focus();const s=window.getSelection();s.removeAllRanges();s.addRange(selection);document.execCommand('styleWithCSS',false,false);document.execCommand(command,false,null);remember();sync()});toolbar.append(b)
 }
 editor.addEventListener('input',sync);editor.addEventListener('mouseup',remember);editor.addEventListener('keyup',remember);editor.addEventListener('keydown',e=>{if(busy||!multiline&&e.key==='Enter')e.preventDefault();else if(e.key==='Enter'){e.preventDefault();document.execCommand('insertText',false,'\n');sync()}});editor.addEventListener('beforeinput',e=>{if(busy)e.preventDefault()});editor.addEventListener('paste',e=>{e.preventDefault();if(busy)return;let t=e.clipboardData?.getData('text/plain')||'';if(!multiline)t=t.replace(/[\r\n\t]+/g,' ');document.execCommand('insertText',false,t);sync()});editor.addEventListener('drop',e=>e.preventDefault());
 inlineEditors.set(input,{editor,render});return editor
}
function refreshInlineEditor(input){inlineEditors.get(input)?.render()}

const titleEditorSources=new WeakMap();
function renderTitle(target,p){if(target.classList.contains('title-editor'))titleEditorSources.set(target,{title:String(p.title||''),titleRuns:Array.isArray(p.titleRuns)?p.titleRuns:[],normalized:JSON.stringify(normalizedTitleRuns(p))});target.replaceChildren();for(const r of normalizedTitleRuns(p)){let parent=target;for(const tag of ['sub','sup','i'])if(r.tags.includes(tag)){const n=document.createElement(tag);parent.append(n);parent=n}parent.append(document.createTextNode(r.text))}}
const titleEditor=$('titleEditor');
let titleSelection=null;
function collectTitle(editor=titleEditor){const runs=[];function add(text,tags){text=text.replace(/[\r\n\t]+/g,' ');if(!text)return;const key=tags.join(',');const last=runs[runs.length-1];if(last&&last.tags.join(',')===key)last.text+=text;else runs.push({text,tags})}function walk(n,active){if(n.nodeType===3){add(n.nodeValue,active);return}if(n.nodeType!==1)return;const t=n.tagName.toLowerCase();if(t==='br'){add(' ',active);return}let tags=[...active];const va=n.style.verticalAlign;const vert=t==='sub'||va==='sub'?'sub':t==='sup'||va==='super'?'sup':'';if(vert){tags=tags.filter(x=>x!=='sub'&&x!=='sup');tags.push(vert)}if(t==='i'||t==='em'||n.style.fontStyle==='italic')tags.push('i');tags=['sub','sup','i'].filter(x=>tags.includes(x));if((t==='div'||t==='p')&&runs.length)add(' ',tags);for(const child of n.childNodes)walk(child,tags)}for(const child of editor.childNodes)walk(child,[]);while(runs.length){runs[0].text=runs[0].text.trimStart();if(runs[0].text)break;runs.shift()}while(runs.length){runs[runs.length-1].text=runs[runs.length-1].text.trimEnd();if(runs[runs.length-1].text)break;runs.pop()}const title=runs.map(r=>r.text).join('');const original=titleEditorSources.get(editor);if(original&&JSON.stringify(normalizedTitleRuns({title,titleRuns:runs}))===original.normalized)return {title:original.title,titleRuns:original.titleRuns};return {title,titleRuns:runs.some(r=>r.tags.length)?runs:[]}}
function setTitle(p){renderTitle(titleEditor,p);titleSelection=null;$('title').value=p.title||''}
function rememberTitleSelection(){const sel=window.getSelection();if(sel&&sel.rangeCount&&titleEditor.contains(sel.anchorNode)&&titleEditor.contains(sel.focusNode))titleSelection=sel.getRangeAt(0).cloneRange()}
document.addEventListener('selectionchange',rememberTitleSelection);
for(const button of document.querySelectorAll('[data-format]')){button.addEventListener('mousedown',e=>e.preventDefault());button.addEventListener('click',()=>{if(busy)return;rememberTitleSelection();if(!titleSelection||titleSelection.collapsed||!titleEditor.contains(titleSelection.commonAncestorContainer)){notify('먼저 제목에서 서식을 적용할 글자를 선택하세요.');return}titleEditor.focus();const sel=window.getSelection();sel.removeAllRanges();sel.addRange(titleSelection);document.execCommand('styleWithCSS',false,false);document.execCommand(button.dataset.format,false,null);rememberTitleSelection();markDoiManual('title')})}
titleEditor.addEventListener('input',()=>markDoiManual('title'));
titleEditor.addEventListener('keydown',e=>{if(e.key==='Enter')e.preventDefault()});
titleEditor.addEventListener('paste',e=>{e.preventDefault();if(busy)return;document.execCommand('insertText',false,(e.clipboardData?.getData('text/plain')||'').replace(/[\r\n\t]+/g,' '));markDoiManual('title')});
titleEditor.addEventListener('drop',e=>e.preventDefault());


let deployWatch=null,deployTimer=null,deployRequest=null;
const deployStorageKey='anml21-pages-pending-v1';
let publishJob=null,publishCollapseTimer=null;
function isCommitSHA(value){return typeof value==='string'&&/^[a-f0-9]{40}$/i.test(value)}
function publishRoute(){try{const u=new URL(actualPublicRoute());return new URL(u.pathname+u.search+u.hash,'https://anml21.github.io').href}catch{return 'https://anml21.github.io/'}}
function publishSubject(){try{return (moduleNames[module]||'홈페이지').replace(/ 관리$/,'')+' 수정'}catch{return '홈페이지 수정'}}
function publishCollapse(value){$('deployProgress').dataset.minimized=String(value);$('publishBody').hidden=value;$('publishMinimize').textContent=value?'+':'−';$('publishMinimize').setAttribute('aria-expanded',String(!value));$('publishMinimize').setAttribute('aria-label',value?'진행 상황 펼치기':'진행 상황 최소화')}
function publishRender(phase,message,technical=''){
 const panel=$('deployProgress'),job=publishJob;if(!job)return;
 const old=panel.dataset.phase;
 panel.hidden=false;panel.dataset.phase=phase;
 panel.dataset.state=phase==='done'?'done':['save-error','deploy-warning'].includes(phase)?'error':'running';
 const labels={checking:'변경사항을 확인하고 있습니다',saving:'변경사항을 저장하고 있습니다',saved:'저장 완료 · 최신 정보 확인 중',deploy:'홈페이지에 반영하고 있습니다',done:'홈페이지 반영 완료',verifying:'저장 결과 확인 중','save-error':'저장 결과 확인 필요','deploy-warning':'홈페이지 반영 확인 필요'};
 $('deployTitle').textContent=labels[phase];$('publishSubject').textContent=job.subject;
 $('publishIcon').textContent=phase==='done'?'✓':panel.dataset.state==='error'?'!':'';
 const active=phase==='checking'?0:phase==='saving'||phase==='verifying'?1:phase==='saved'?2:phase==='deploy'?2:phase==='done'?3:phase==='save-error'?job.failedStage:2;
 const states=[...panel.querySelectorAll('.publish-steps li')];
 const warning=panel.dataset.state==='error';
 states.forEach((li,i)=>{const state=i<active?'done':i===active?(warning?'error':phase==='saved'?'pending':'active'):'pending';li.dataset.stepState=state;li.firstElementChild.textContent=state==='done'?'✓':state==='error'?'!':'';li.lastElementChild.textContent=({done:'완료',active:'진행 중',error:'확인 필요',pending:'대기'})[state]});
 $('publishBar').value=phase==='done'?3:Math.max(0,active);
 $('publishImages').hidden=!job.imageTotal;$('publishImages').textContent='이미지 '+(job.imageDone||0)+' / '+(job.imageTotal||0)+'개 전송 완료';
 $('deployMessage').textContent=message;$('publishTechnical').textContent=technical;
 $('deployRefresh').hidden=!['deploy','deploy-warning'].includes(phase);
 $('publishOpen').hidden=phase!=='done';$('publishOpen').href=job.route;
 $('publishRecovery').hidden=!['save-error','verifying'].includes(phase);$('publishRecovery').textContent=phase==='verifying'?'저장 결과 다시 확인':'오류 대응 방법 보기';
 $('deployDismiss').hidden=['checking','saving','saved'].includes(phase);
 $('deployActions').hidden=!job.sha;$('publishCommit').hidden=!job.sha;
 if(job.sha)$('publishCommit').href='https://github.com/'+repo+'/commit/'+job.sha;
 $('deployMeta').textContent=(job.sha?'저장 기록 '+job.sha.slice(0,8)+' · ':'')+'최근 확인 '+new Date().toLocaleTimeString('ko-KR');
 if(old!==phase){clearTimeout(publishCollapseTimer);if(warning)publishCollapse(false);if(phase==='done')publishCollapseTimer=setTimeout(()=>{if(panel.dataset.phase==='done'&&!panel.hidden&&!panel.matches(':focus-within'))publishCollapse(true)},6500)}
}
function publishBegin(){
 clearTimeout(publishCollapseTimer);stopDeployWatch();deployWatch=null;
 publishJob={subject:publishSubject(),route:publishRoute(),imageTotal:0,imageDone:0,failedStage:0,sha:'',writing:false};
 $('publishDetails').open=false;publishCollapse(false);
 publishRender('checking','최신 정보와 변경사항을 확인하고 있습니다. 저장이 끝날 때까지 페이지를 닫지 마세요.');
}
function publishSaveProgress(stage,n,total){
 const job=publishJob;if(!job?.writing)return;
 job.failedStage=1;job.imageTotal=total;job.imageDone=n;
 publishRender('saving',stage==='commit'?'변경사항을 최종 저장하고 있습니다. 페이지를 닫지 마세요.':total?'이미지 파일을 전송하고 있습니다. 저장이 끝날 때까지 페이지를 닫지 마세요.':'변경사항을 저장하고 있습니다. 페이지를 닫지 마세요.');
}
function publishSaved(sha){
 if(!publishJob?.writing||!isCommitSHA(sha))return;
 publishJob.sha=sha;publishJob.imageDone=publishJob.imageTotal;
 publishRender('saved','변경사항 저장이 완료되었습니다. 관리자 화면을 최신 정보로 갱신하고 있습니다.');
}
function publishFinish(message,type,sha){
 if(publishJob?.writing){
  publishJob.writing=false;
  if(type==='error'&&!isCommitSHA(sha)&&!publishJob.sha){
   publishRender('save-error','저장 완료를 확인하지 못했습니다. 아래 오류 안내를 확인한 뒤 다시 진행하세요. 작성 내용을 바로 삭제하거나 중복 저장하지 마세요.',message);
   return;
  }
  if(type==='error'&&(isCommitSHA(sha)||publishJob.sha))publishJob.reloadWarning=message;
 }
}
function deployRemember(){try{if(deployWatch)sessionStorage.setItem(deployStorageKey,JSON.stringify({sha:deployWatch.sha,started:deployWatch.started,route:publishJob?.route,subject:publishJob?.subject}));else sessionStorage.removeItem(deployStorageKey)}catch{}}
function stopDeployWatch(){clearTimeout(deployTimer);deployTimer=null;deployRequest?.abort();deployRequest=null}
function deployShow(title,message,state='running',url=''){
 if(!deployWatch||publishJob?.writing)return;
 const warning=state==='error'||/자동 확인 종료|조회 대기|확인 준비 필요|확인 불가/.test(title);
 const phase=state==='done'?'done':warning?'deploy-warning':'deploy';
 let friendly=phase==='done'?'수정한 내용이 공개 홈페이지에 반영되었습니다. 이전 화면이 보이면 새로고침해 주세요.':warning?'변경사항은 저장되었습니다. 홈페이지 반영 여부를 아직 확인하지 못했습니다. 다시 저장할 필요는 없습니다.':'저장이 완료되었습니다. 홈페이지 반영을 확인하고 있습니다. 다른 항목을 편집하셔도 됩니다.';
 if(state==='combined')friendly='저장한 내용이 최신 버전에 포함되어 있습니다. 다시 저장할 필요 없이 다른 항목을 편집하셔도 됩니다.';
 if(state==='error'&&title==='GitHub Pages 배포 확인 필요')friendly='원본은 저장됐지만 공개 배포가 완료되지 않았습니다. 작업 결과를 확인하세요. 같은 내용을 다시 저장하지 마세요.';
 if(publishJob?.reloadWarning)friendly+=' 관리자 화면은 최신 데이터를 다시 불러와 주세요.';
 publishRender(phase,friendly,title+' · '+message+(publishJob?.reloadWarning?' · '+publishJob.reloadWarning:''));
 if(state==='combined')$('deployTitle').textContent=title;
 $('deployActions').href=typeof url==='string'&&/^https:\/\/github\.com\/ANML21\/anml21\.github\.io\/actions\/runs\/\d+$/.test(url)?url:'https://github.com/'+repo+'/actions';
}
function trackDeploy(sha,started=Date.now(),context=null){
 if(!isCommitSHA(sha))return;
 if(deployWatch?.sha===sha)return;
 stopDeployWatch();
 if(!publishJob||publishJob.sha!==sha){publishJob={subject:context?.subject||publishSubject(),route:context?.route&&context.route.startsWith('https://anml21.github.io/')?context.route:publishRoute(),imageTotal:0,imageDone:0,sha,writing:false};publishCollapse(false)}
 publishJob.sha=sha;publishJob.writing=false;
 deployWatch={sha,started,attempts:0,failures:0,comparisons:new Map()};deployRemember();
 deployShow('GitHub 저장 완료 · 배포 확인 중','저장된 커밋의 GitHub Pages 배포를 확인합니다.');
 checkDeploy();
}
let deployCooldownUntil=0,deployCooldownTimer=null;
const deployRateKey='anml21-deploy-rate-until-v12';
function deployRateUntil(){try{return Math.max(deployCooldownUntil,Number(localStorage.getItem(deployRateKey))||0)}catch{return deployCooldownUntil}}
function updateDeployRefresh(){
 clearTimeout(deployCooldownTimer);
 const until=deployRateUntil(),wait=until-Date.now();
 const b=$('deployRefresh');b.disabled=!!deployRequest||wait>0;
 b.textContent=wait>0?'반영 상태 확인 대기 중':'반영 상태 다시 확인';
 if(wait>0)deployCooldownTimer=setTimeout(updateDeployRefresh,Math.min(wait+100,60000));
}
function pauseDeployRate(until){deployCooldownUntil=Math.max(deployCooldownUntil,until);try{localStorage.setItem(deployRateKey,String(until))}catch{}updateDeployRefresh()}
async function checkDeploy(manual=false){
 const watch=deployWatch;if(!watch||deployRequest)return;
 if(!manual&&document.hidden){clearTimeout(deployTimer);deployTimer=null;return}
 if(manual&&Date.now()-(watch.lastManual||0)<10000)return;
 if(deployRateUntil()>Date.now()){
  const when=new Date(deployRateUntil()).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'});
  deployShow('GitHub 저장 완료 · API 조회 대기',when+' 이후 다시 조회할 수 있습니다. 저장에는 영향이 없습니다.');updateDeployRefresh();return
 }
 if(manual)watch.lastManual=Date.now();
 clearTimeout(deployTimer);deployTimer=null;
 if(manual){watch.attempts=0;watch.failures=0;watch.started=Date.now();deployRemember()}
 const controller=new AbortController();deployRequest=controller;updateDeployRefresh();
 const timeout=setTimeout(()=>controller.abort(),15000);let nextDelay=watch.attempts<=8?10000:30000,terminal=false;
 async function api(path){
  const res=await fetch('/api'+path,{headers:{Accept:'application/vnd.github+json'},cache:'no-store',credentials:'same-origin',signal:controller.signal});
  let data;try{data=await res.json()}catch{data={}}
  if(!res.ok){
   const remaining=res.headers.get('X-RateLimit-Remaining'),retry=res.headers.get('Retry-After'),reset=Number(res.headers.get('X-RateLimit-Reset'))*1000;
   const msg=String(data.message||'');
   if(res.status===429||(res.status===403&&(remaining==='0'||retry!==null||/rate.limit|secondary rate|abuse detection/i.test(msg)))){
    const seconds=retry!==null&&/^\d+$/.test(retry)?Number(retry):0;
    const until=Math.max(Date.now()+60000,seconds?Date.now()+seconds*1000:0,remaining==='0'?reset:0);
    pauseDeployRate(until);const e=Error('GitHub API 조회 한도에 도달했습니다. '+new Date(until).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'})+' 이후 재조회하세요.');e.stopDeploy=true;throw e
   }
   if(res.status===401){const e=Error('GitHub 로그인이 만료되었거나 관리자 권한이 변경되었습니다. 다시 로그인하세요.');e.stopDeploy=true;throw e}
   if(res.status===403){const e=Error('배포 조회 권한이 없습니다. GitHub App의 Actions: Read-only 권한 승인 및 설치 상태를 확인한 뒤 다시 로그인하세요.');e.stopDeploy=true;throw e}
   throw Error('GitHub 배포 조회 HTTP '+res.status)
  }
  return data
 }
 async function includesCommit(sha){
  if(!isCommitSHA(sha))return false;if(sha===watch.sha)return true;
  if(watch.comparisons.has(sha))return watch.comparisons.get(sha);
  const data=await api('/compare/'+watch.sha+'...'+sha);
  const included=data.status==='ahead'||data.status==='identical';
  watch.comparisons.set(sha,included);return included
 }
 try{
  watch.attempts++;
  const data=await api('/actions/runs?branch=main&per_page=20');
  if(!Array.isArray(data.workflow_runs))throw Error('배포 이력 응답을 확인할 수 없음');
  const runs=data.workflow_runs.filter(r=>String(r.name||'').toLowerCase()==='pages build and deployment'||/(?:^|\/)pages-build-deployment(?:\.ya?ml)?$/i.test(String(r.path||''))).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
  if(deployWatch!==watch)return;
  const exact=runs.find(r=>r.head_sha===watch.sha);
  let chosen=exact;
  // Pages can coalesce multiple pushes. Check a later successful deployment's actual ancestry.
  const successful=runs.find(r=>r.status==='completed'&&r.conclusion==='success');
  if(successful&&successful.head_sha!==watch.sha&&(!exact||exact.status!=='completed'||exact.conclusion!=='success')&&(!exact||String(successful.created_at)>=String(exact.created_at))){
   if(await includesCommit(successful.head_sha))chosen=successful;
  }
  if(!chosen||chosen.conclusion!=='success'){
   const newest=runs[0];
   if(newest&&newest!==successful&&newest!==exact&&await includesCommit(newest.head_sha))chosen=newest;
  }
  if(deployWatch!==watch)return;
  watch.failures=0;
  if(chosen?.status==='completed'&&chosen.conclusion==='success'){
   terminal=true;deployShow('GitHub Pages 배포 완료','저장한 커밋이 포함된 Pages 배포가 성공했습니다. 공개 페이지에서 캐시 때문에 이전 화면이 잠시 보일 수 있습니다.','done',chosen.html_url);
  }else if(chosen?.status==='completed'&&chosen.conclusion==='cancelled'){
   deployShow('GitHub 저장 완료 · 후속 배포 확인 중','이 커밋의 개별 배포가 취소되었습니다. 후속 커밋에 포함되어 배포되는지 확인합니다.','running',chosen.html_url);
  }else if(chosen?.status==='completed'){
   terminal=true;deployShow('GitHub Pages 배포 확인 필요','저장은 완료되었으나 배포 결과가 '+String(chosen.conclusion||'unknown')+'입니다. 배포 이력을 확인하거나 상태를 다시 조회하세요.','error',chosen.html_url);
  }else if(chosen&&chosen.head_sha!==watch.sha){
   deployShow('최신 변경사항과 함께 반영 예정','이 저장을 포함하는 후속 배포를 확인하고 있습니다.','combined',chosen.html_url);
  }else if(chosen){
   deployShow(chosen.status==='in_progress'?'GitHub Pages 배포 진행 중':'GitHub Pages 배포 대기 중','GitHub 저장 완료 · 배포 성공 여부를 자동 확인하고 있습니다.','running',chosen.html_url);
  }else{
   deployShow('GitHub 저장 완료 · 배포 대기 중','이 커밋을 포함하는 Pages 실행 기록이 아직 확인되지 않았습니다. 배포가 시작되면 상태를 갱신합니다.');
  }
 }catch(e){
  if(deployWatch!==watch)return;
  nextDelay=60000;watch.failures++;
  const reason=controller.signal.aborted?'조회 시간이 초과되었습니다.':e instanceof TypeError?'네트워크 또는 브라우저 보안 정책으로 배포 상태를 조회할 수 없습니다.':String(e.message);
  if(e.stopDeploy||watch.failures>=3){terminal=true;deployShow('GitHub 저장 완료 · 자동 확인 종료',reason+' 저장은 정상입니다. 배포 이력을 확인하거나 상태 새로고침을 누르세요.','running')}else{deployShow('GitHub 저장 완료 · 배포 상태 확인 불가',reason+' · 자동으로 다시 조회합니다.','running')}
 }finally{
  clearTimeout(timeout);
  if(deployRequest===controller)deployRequest=null;updateDeployRefresh();
  if(deployWatch===watch){
   if(terminal){try{sessionStorage.removeItem(deployStorageKey)}catch{}}
   else if(watch.attempts<30&&Date.now()-watch.started<15*60*1000){deployTimer=setTimeout(checkDeploy,nextDelay)}
   else{try{sessionStorage.removeItem(deployStorageKey)}catch{}deployShow('GitHub 저장 완료 · 자동 확인 종료','배포 완료 여부를 아직 확인하지 못했습니다. 상태 새로고침 또는 GitHub 배포 이력을 이용하세요.','running')}
  }
 }
}
$('deployRefresh').addEventListener('click',()=>checkDeploy(true));
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&deployWatch&&!deployRequest&&deployWatch.attempts<30&&Date.now()-deployWatch.started<15*60*1000){try{if(sessionStorage.getItem(deployStorageKey))checkDeploy()}catch{}}});
window.addEventListener('storage',event=>{if(event.key===deployRateKey)updateDeployRefresh()});
$('publishMinimize').addEventListener('click',()=>{clearTimeout(publishCollapseTimer);publishCollapse($('deployProgress').dataset.minimized!=='true')});
$('publishRecovery').addEventListener('click',()=>{if(batchRefresh?.uncertain){const job=batchRefresh;if(job.journal.prepared){if(job.direct)resolveDirectWrite(job,true);else resolveUncertainBatch(job,true)}else reload();return}const target=$('adminRecoveryActions').hidden?$('notice'):$('adminRecoveryActions');target.scrollIntoView({block:'center',behavior:'smooth'});publishCollapse(true)});
$('deployDismiss').addEventListener('click',()=>{clearTimeout(publishCollapseTimer);stopDeployWatch();deployWatch=null;deployRemember();publishJob=null;$('deployProgress').hidden=true});
function resumeDeploymentCheck(){try{const item=JSON.parse(sessionStorage.getItem(deployStorageKey)||'null');if(item&&isCommitSHA(item.sha)&&Number.isFinite(Number(item.started))&&Date.now()-Number(item.started)<15*60*1000)trackDeploy(item.sha,Number(item.started),item);else sessionStorage.removeItem(deployStorageKey)}catch{}}

function notify(message,type='',commit=''){
 if(batchRefresh?.direct&&type==='error'){showUncertainBatch(batchRefresh.journal.commit?'저장은 확인되었습니다. 최신 데이터를 다시 불러오세요.':'저장 결과를 아직 확정할 수 없습니다. 최신 데이터를 다시 불러오세요.');return}
 if(directWrite?.journal.commit&&type==='error'){
  batchRefresh={...directWrite,direct:true,uncertain:true};
  showUncertainBatch('저장은 확인되었습니다. 최신 데이터 확인 후 편집을 계속하세요.');return
 }
 if(directWrite?.journal.commit&&type==='success'&&commit===directWrite.journal.commit){if(directWrite.recovery)rememberBatchReceipt(directWrite.journal,commit);clearDirectWrite();draftTransaction=''}
 if(type==='error'||commit)publishFinish(message,type,commit);if(type==='error'){ $('adminSaveMessage').textContent=message;const status=String(message).match(/GitHub (401|403|409):/)?.[1]||(/같은 데이터 또는 관련 데이터가 다른 관리자/.test(message)?'409':'');if(status)showAdminRecovery(status,!!commit); }else $('adminSaveMessage').textContent='';if(commit&&type==='success'){hideSaveErrors();clearActiveAdminDraft();$('adminRecoveryActions').hidden=true;}scheduleAdminUX();const n=$('notice');n.hidden=!message;n.className='notice'+(type?' '+type:'');n.textContent=message;if(commit){const a=el('a','','변경 이력 확인 ↗');a.href='https://github.com/'+repo+'/commit/'+commit;a.target='_blank';a.rel='noopener noreferrer';n.append(a);trackDeploy(commit)}}
function setBusy(value,protect=true){busy=value;busyProtect=value&&protect;const uncertain=!!batchRefresh?.uncertain;value=value||uncertain;$('boardPhotoDrop').setAttribute('aria-disabled',String(value));if(value)$('boardPhotoDrop').classList.remove('drag-active');for(const id of ['adminDashboardButton','adminVisualOpen','reload','logout','add','query','filter','paperLeaderOnly','tabPaper','tabNews','tabMembers','tabAlumni','tabPI','tabArchive','tabGallery','tabSeminars','tabLectures','tabHome','tabLabels','tabIntro','tabResearch','tabFacilities','tabSystem','boardSearch','boardAdd','extraAdd','extraQuery','extraFilter'])$(id).disabled=value;$('editor').disabled=value;$('extraEditor').disabled=value;$('piLayout').disabled=value;$('archiveLayout').disabled=value;$('boardLayout').disabled=value;$('weeklyLayout').disabled=value;$('lectureLayout').disabled=value;$('sitePageLayout').disabled=value;$('homeLayout').disabled=value;$('labelsLayout').disabled=value;$('systemLayout').disabled=value;titleEditor.contentEditable=String(!value);document.querySelectorAll('.inline-rich-editor').forEach(e=>e.contentEditable=String(!value));if($('arc-title'))$('arc-title').contentEditable=String(!value);for(const id of ['list','extraList'])$(id).style.pointerEvents=value?'none':'';if(uncertain&&!busy)$('reload').disabled=false;scheduleAdminUX();}
async function gh(path,method='GET',body,signal){if(method!=='GET'&&batchRefresh?.uncertain&&!(method==='POST'&&path==='/write/commit'&&body?.ticket&&body.ticket===batchRefresh.journal.prepared?.ticket))throw Error('저장 결과를 확인한 뒤 다시 진행하세요.');if(method!=='GET'&&adminRecoveryAuthBlocked)throw Error('GitHub 401: 기존 관리자 계정의 로그인 상태를 먼저 확인하세요.');const res=await fetch('/api'+path,{method,signal,headers:{Accept:'application/vnd.github+json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',redirect:'error'});let data;try{data=await res.json()}catch{data={}}if(!res.ok){throw Error('GitHub '+res.status+': '+(data.message||res.statusText))}return data}
function decode(b64){return new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(b64.replace(/\s/g,'')),c=>c.charCodeAt(0)))}
/* BEGIN GENERATED ANML DATA CONTRACT */
// Manual metrics are editable professor data, independent of the automated snapshot.
function validManualCitationMetrics(m){
 if(!m||typeof m!=='object'||Array.isArray(m)||!['OpenAlex','Google Scholar','Scopus','Web of Science'].includes(m.source))return false;
 if(!Number.isSafeInteger(m.citations)||m.citations<0||!Number.isSafeInteger(m.h_index)||m.h_index<0||m.h_index>Math.sqrt(m.citations))return false;
 if(m.i10_index!==null&&(!Number.isSafeInteger(m.i10_index)||(m.h_index>=10?m.i10_index<m.h_index:m.i10_index>m.h_index)||m.i10_index<0||m.i10_index>Math.floor(m.citations/10)))return false;
 if(typeof m.updated_at!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(m.updated_at))return false;
 const d=new Date(m.updated_at+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===m.updated_at;
}
function validCitationMetricsSettings(v){
 return v===undefined||!!v&&typeof v==='object'&&!Array.isArray(v)&&['auto','manual'].includes(v.mode)&&(v.mode==='manual'?validManualCitationMetrics(v.manual):v.manual===undefined||validManualCitationMetrics(v.manual));
}
function validateANMLData(path,content){
 const DATA_PATHS=new Set(["data/papers.json","data/patents.json","data/international-conferences.json","data/local-conferences.json","data/books.json","data/members.json","data/professor.json","data/news.json","data/gallery.json","data/seminars.json"]);
 const requireOK=(test,message)=>{if(!test)throw Error(path+' · '+message)};
 const plain=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
 const safeUrl=s=>typeof s==='string'&&(!s||(/^https?:\/\/[^/\s?#@]+(?:[/?#]|$)/i.test(s)&&!/[\x00-\x20\x7f\\]/.test(s)));
 const safeImage=(s,external=false)=>typeof s==='string'&&(!s||/^(?:covers\/)?[A-Za-z0-9_.-]+\.(?:jpe?g|png|webp)$/i.test(s)||(external&&safeUrl(s)&&s.startsWith('https://')));
 const enc=new TextEncoder();
 requireOK(DATA_PATHS.has(path),'허용되지 않은 데이터 파일입니다.');
 requireOK(typeof content==='string'&&enc.encode(content).length<990000,'데이터 파일 용량 또는 형식 오류');
 let d;try{d=JSON.parse(content)}catch{throw Error(path+' · 유효한 JSON 파일만 저장할 수 있습니다.')}
 const rows=(r)=>Array.isArray(r)&&r.every(plain);
 if(path==='data/members.json')requireOK(plain(d)&&['research-professor','postdoc','student','researcher','alumni'].every(k=>rows(d[k])),'구성원 데이터 형식 오류');
 else if(path==='data/professor.json'){
  requireOK(plain(d)&&['name','position','affiliation'].every(k=>plain(d[k])&&typeof d[k].en==='string'&&typeof d[k].ko==='string')&&plain(d.cv)&&['education','career','awards'].every(k=>rows(d.cv[k]))&&rows(d.personal)&&rows(d.lectures)&&plain(d.sitePages),'교수·연구실 데이터 형식 오류');
  const p=d.sitePages,f=p.facilities;requireOK(plain(p.introduction?.lead)&&rows(p.introduction?.sections)&&plain(p.research?.overview)&&rows(p.research?.fields)&&rows(f?.equipment)&&rows(f?.categories)&&f.categories.length===5,'연구실 페이지 데이터 형식 오류');
  const ids=f.equipment.map(r=>r.id);requireOK(ids.every(x=>Number.isSafeInteger(x)&&x>0)&&new Set(ids).size===ids.length&&f.categories.every(c=>Array.isArray(c.ids)),'장비 번호·분류 오류');
  const ordered=f.categories.flatMap(c=>c.ids);requireOK(ordered.length===ids.length&&new Set(ordered).size===ordered.length&&ordered.every(x=>ids.includes(x)),'장비 분류 중복 또는 누락');
 }else requireOK(rows(d),'목록 데이터 형식 오류');
 if(path==='data/papers.json')requireOK(d.every(r=>Number.isSafeInteger(r.num)&&typeof r.title==='string'&&typeof r.authors==='string')&&new Set(d.map(r=>r.num)).size===d.length,'논문 번호 또는 필수 항목 오류');
 if(path==='data/gallery.json')requireOK(d.every(r=>typeof r.id==='string'&&typeof r.date==='string'&&Array.isArray(r.images)&&r.images.length>0&&r.images.every(s=>typeof s==='string'&&s.startsWith('covers/')&&safeImage(s))),'갤러리 데이터 형식 오류');
 if(path==='data/seminars.json')requireOK(d.every(r=>typeof r.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)),'세미나 날짜 오류');
 const check=(test,r,msg)=>requireOK(test,'항목 '+(r.id||r.legacyId||r.num||r.date||'?')+' · '+msg);
 const nonempty=v=>typeof v==='string'&&!!v.trim();
 const unique=(rows,key,optional=false,normalize=v=>v)=>{
  const seen=new Set();for(const r of rows){const v=r[key];if(optional&&(v===undefined||v===''))continue;const k=normalize(v);check(!seen.has(k),r,key+' 중복');seen.add(k)}
 };
 const date=(v,full=false)=>{
  if(typeof v!=='string'||!/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(v)||full&&v.length!==10)return false;
  if(v.length===4)return true;const t=v.length===7?v+'-01':v,d=new Date(t+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===t;
 };
 const optional=(r,k,full=false)=>check(r[k]===undefined||r[k]===''||date(r[k],full),r,k+' 날짜 오류');
 const range=(r,a,b)=>check(!r[a]||!r[b]||r[a]<=r[b],r,'종료일이 시작일보다 빠릅니다.');
 const doiKey=v=>String(v).trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i,'').toLowerCase();
 if(path==='data/papers.json'){
  unique(d,'num');unique(d,'doi',true,doiKey);
  for(const r of d){check(r.num>0&&nonempty(r.title)&&nonempty(r.authors)&&Number.isSafeInteger(r.year)&&r.year>=1900&&r.year<=2199,r,'논문 필수 정보 오류');check(['submitted','revised','accepted','in press','published'].includes(r.status),r,'출판 상태 오류');optional(r,'date');if(r.doi)check(typeof r.doi==='string'&&/^10\.\d{4,9}\/\S+$/i.test(doiKey(r.doi)),r,'DOI 형식 오류');if(r.leaderProject!==undefined)check(typeof r.leaderProject==='boolean',r,'리더과제 분류 오류')}
 }
 if(['data/patents.json','data/international-conferences.json','data/local-conferences.json','data/books.json'].includes(path)){
  unique(d,'id');unique(d,'num');
  for(const r of d){check(nonempty(r.id)&&Number.isSafeInteger(r.num)&&r.num>0&&nonempty(r.title)&&nonempty(r.authors),r,'실적 필수 정보 오류');if(path==='data/patents.json'){optional(r,'applicationDate');optional(r,'registrationDate');if(r.leaderProject!==undefined)check(typeof r.leaderProject==='boolean',r,'리더과제 분류 오류')}if(path.includes('-conferences')){optional(r,'startDate',true);optional(r,'endDate',true);optional(r,'partialDate');range(r,'startDate','endDate');check(['unspecified','oral','poster','invited','keynote','plenary'].includes(r.type)&&typeof r.invited==='boolean',r,'발표 분류 오류')}}
 }
 if(path==='data/news.json'){unique(d,'id',true);for(const r of d){check(date(r.date)&&['highlight','lab'].includes(r.category)&&typeof r.title==='string'&&typeof r.ko==='string',r,'공지 날짜·분류·한영 제목 오류');optional(r,'endDate');range(r,'date','endDate')}}
 if(path==='data/gallery.json'){unique(d,'id');for(const r of d)check(nonempty(r.id)&&date(r.date,true)&&(nonempty(r.titleKo)||nonempty(r.titleEn)),r,'앨범 식별자·날짜·제목 오류')}
 if(path==='data/seminars.json'){unique(d,'date');unique(d,'id',true);for(const r of d)check(date(r.date,true)&&new Date(r.date+'T00:00:00Z').getUTCDay()===1&&['scheduled','off'].includes(r.status),r,'세미나 날짜 또는 상태 오류')}
 if(path==='data/professor.json')for(const r of d.lectures)check(['undergraduate','graduate'].includes(r.level)&&[1,2].includes(r.semester)&&['ko','en','code'].every(k=>typeof r[k]==='string')&&(nonempty(r.ko)||nonempty(r.en)),r,'강의 분류 또는 명칭 오류');

 function piSummaryCatalog(p){
  const rows=[];
  for(const kind of ['education','career','awards','personal']){
   const source=kind==='personal'?p.personal:p.cv?.[kind];
   (source||[]).forEach((row,i)=>rows.push({kind,id:row.piId||kind+'-'+(i+1),row}));
  }
  if(p.interests)rows.push({kind:'interests',id:'interests',row:p.interests});
  return rows;
 }
 function piSummaryDefault(p){
  const c=piSummaryCatalog(p),kind=k=>c.filter(x=>x.kind===k),career=kind('career'),awards=kind('awards');
  const main=career.filter(x=>/Post-doc\. Fellow, Department of Chemistry, Michigan State University|^Assistant Professor, Department of Applied Chemistry, Konkuk University|^Assistant, Associate, and Full Professor, Ewha|^Full Professor, Yonsei University/i.test(x.row.en||''));
  const honors=awards.filter(x=>/Underwood Distinguished Professor|Man Jung Han Academic Award|Minister for Science and ICT Award/i.test(x.row.en||''));
  return [
   {titleKo:'학력',titleEn:'Education',items:kind('education').slice().reverse().map(x=>x.id),showDate:true,showThesis:false},
   {titleKo:'주요 대학 경력',titleEn:'Academic Career',items:(main.length?main:career.slice(-4)).slice().reverse().map(x=>x.id),showDate:true,showThesis:false},
   {titleKo:'연구 관심 분야',titleEn:'Research Interests',items:kind('interests').map(x=>x.id),showDate:false,showThesis:false},
   {titleKo:'주요 수상 및 영예',titleEn:'Selected Honors & Awards',items:(honors.length?honors:awards.slice(-3)).slice().reverse().map(x=>x.id),showDate:true,showThesis:false}
  ];
 }
 function validatePISummary(p){
  const ids=piSummaryCatalog(p).map(x=>x.id);
  if(!ids.every(x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x))||new Set(ids).size!==ids.length)throw Error('PI 원본 항목 식별자 오류');
  if(p.piSummary===undefined)return;
  if(!Array.isArray(p.piSummary)||p.piSummary.length!==4)throw Error('PI 요약 영역은 4개여야 합니다.');
  for(const g of p.piSummary)if(!g||!['titleKo','titleEn'].every(k=>typeof g[k]==='string'&&g[k].trim()&&g[k].length<=160)||!Array.isArray(g.items)||new Set(g.items).size!==g.items.length||!g.items.every(id=>ids.includes(id))||typeof g.showDate!=='boolean'||typeof g.showThesis!=='boolean')throw Error('PI 요약 제목 또는 표시 항목을 확인하세요.');
 }
 function siteImageOK(s){return typeof s==='string'&&(!s||/^(?:covers\/)?[A-Za-z0-9_.-]+\.(?:png|jpe?g|webp)$/i.test(s))}
 function validateSitePages(p){
  const validText=(o,keys)=>o&&keys.every(k=>typeof o[k]==='string'&&o[k].trim().length>0),validIntro=o=>validText(o,['en','ko','bodyEn','bodyKo']);
  if(!p||!validText(p.introduction?.lead,['en','ko'])||!Array.isArray(p.introduction.sections)||p.introduction.sections.some(r=>!validIntro(r)||(r.cards!==undefined&&(!Array.isArray(r.cards)||r.cards.some(c=>!validIntro(c))))))throw Error('연구실 소개의 한영 제목 및 본문을 확인하세요.');
  if(!validText(p.research?.overview,['en','ko'])||!Array.isArray(p.research.fields)||p.research.fields.some(r=>!validText(r,['en','ko','enText','koText'])||!siteImageOK(r.img)))throw Error('연구 분야의 한영 제목, 설명 및 이미지 경로를 확인하세요.');
  if(p.introduction.banner!==undefined&&(!siteImageOK(p.introduction.banner.img)||!['creditEn','creditKo'].every(k=>typeof (p.introduction.banner[k]??'')==='string')))throw Error('연구실 소개 배너의 이미지 및 출처를 확인하세요.');
  if(p.introduction.program!==undefined&&!validText(p.introduction.program,['name','period','en','ko','bodyEn','bodyKo']))throw Error('리더연구단 소개의 필수 문구를 확인하세요.');
  const leader=p.research.leader;if(leader!==undefined&&(!validText(leader.overview,['en','ko'])||!Array.isArray(leader.fields)||leader.fields.some(r=>!validText(r,['en','ko','enText','koText'])||!siteImageOK(r.img))))throw Error('리더연구과제의 한영 제목, 설명 및 이미지 경로를 확인하세요.');
  for(const row of [...p.research.fields,...(leader?.fields||[])]){if(row.overviewImg!==undefined&&!siteImageOK(row.overviewImg))throw Error('개요 전용 이미지 경로를 확인하세요.');if(row.detailSections!==undefined&&(!Array.isArray(row.detailSections)||row.detailSections.some(v=>!validIntro(v)||!Array.isArray(v.paperNums)||v.paperNums.some(n=>!Number.isSafeInteger(n)||n<1)||new Set(v.paperNums).size!==v.paperNums.length)))throw Error('연구 상세 소주제의 한영 제목·본문 및 논문 번호를 확인하세요.');}
  const ap=p.research.approach;if(ap!==undefined&&(!validText(ap,['en','ko'])||!['foundation','outcome','analysis'].every(k=>validText(ap[k],['en','ko']))||!Array.isArray(ap.strategies)||ap.strategies.length!==4||ap.strategies.some(x=>!validText(x,['en','ko']))||!Array.isArray(ap.applications)||ap.applications.length!==2||ap.applications.some(x=>!validText(x,['en','ko']))))throw Error('연구 체계의 한영 문구를 확인하세요.');
  const f=p.facilities;
  if(!f||!Array.isArray(f.equipment)||!Array.isArray(f.categories)||f.categories.length!==5||f.categories.some(c=>!validText(c,['en','ko'])||!Array.isArray(c.ids))||f.equipment.some(r=>!validText(r,['en','ko'])||!Number.isSafeInteger(r.id)||r.id<1||!Array.isArray(r.spec)||r.spec.some(x=>typeof x!=='string')||!siteImageOK(r.img)))throw Error('연구 시설의 장비명, 분류 및 사진 정보를 확인하세요.');
  const ids=f.equipment.map(r=>r.id),ordered=f.categories.flatMap(c=>c.ids);
  if(new Set(ids).size!==ids.length||ordered.length!==ids.length||new Set(ordered).size!==ordered.length||ordered.some(id=>!ids.includes(id)))throw Error('장비 분류 또는 번호가 중복되거나 누락되었습니다.');
  return p;
 }

 // Keep the browser's PI-summary and page structure checks authoritative here.
 if(path==='data/professor.json'){
  requireOK(validCitationMetricsSettings(d.citationMetrics),'인용 지표 수동 입력값 또는 갱신 방식 오류');
  const profileText=(o,keys)=>plain(o)&&keys.every(k=>nonempty(o[k]));
  requireOK(['name','position','affiliation'].every(k=>profileText(d[k],['en','ko'])),'PI 이름·직함·소속의 한영 내용 오류');
  requireOK(!d.email||(typeof d.email==='string'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)),'PI 이메일 형식 오류');
  requireOK(!d.scholar||(safeUrl(d.scholar)&&d.scholar.startsWith('https://')),'PI Google Scholar 주소 오류');
  requireOK(!d.photo||(safeImage(d.photo,true)&&(d.photo.startsWith('covers/')||d.photo.startsWith('https://'))),'PI 사진 경로 오류');
  for(const k of ['education','career','awards'])for(const r of d.cv[k])requireOK(profileText(r,['date','en','ko'])&&(r.thesis===undefined||typeof r.thesis==='string'),'PI 학력·경력·수상 원본 항목 오류');
  for(const r of d.personal)requireOK(profileText(r,['en','ko']),'PI 기타 관심사 한영 내용 오류');
  if(d.interests!==undefined)requireOK(plain(d.interests)&&['en','ko'].every(k=>typeof d.interests[k]==='string'),'PI 연구 관심 분야 형식 오류');
  validatePISummary(d);
  validateSitePages(d.sitePages);
  for(const r of d.lectures)requireOK(r.ko.length<=300&&r.en.length<=300&&r.code.length<=60,'강의명 또는 과목코드 길이 오류');
  const ids=values=>Array.isArray(values)&&values.every(v=>Number.isSafeInteger(v)&&v>0)&&new Set(values).size===values.length;
  const home=d.homepage;
  if(home!==undefined){
   requireOK(plain(home),'메인 페이지 형식 오류');
   if(home.featured!=null)requireOK(rows(home.featured)&&ids(home.featured.map(r=>r.num))&&home.featured.every(r=>safeImage(r.image)&&nonempty(r.image)),'대표 연구 성과 형식 오류');
   for(const k of ['recent','news'])if(home[k]!==undefined){const c=home[k];requireOK(plain(c)&&['auto','manual','pinned'].includes(c.mode)&&Array.isArray(c.ids)&&c.ids.every(v=>typeof v==='string'||Number.isSafeInteger(v))&&new Set(c.ids.map(String)).size===c.ids.length,'메인 페이지 '+k+' 연결 형식 오류')}
   if(home.gallery!==undefined){const g=home.gallery;requireOK(plain(g)&&rows(g.photos)&&g.photos.length<=10&&g.photos.every(r=>nonempty(r.albumId)&&safeImage(r.image)&&nonempty(r.image))&&new Set(g.photos.map(r=>r.image)).size===g.photos.length,'메인 갤러리 연결 형식 오류')}
  }
  for(const r of [...d.sitePages.research.fields,...(d.sitePages.research.leader?.fields||[])])if(r.paperNums!==undefined)requireOK(ids(r.paperNums),'연구 분야 관련 논문 번호 오류');
 }
 if(path==='data/seminars.json'){
  const names=v=>[...(typeof v==='string'?[v]:[v?.ko,v?.en])].filter(x=>typeof x==='string').map(x=>x.normalize('NFKC').toLowerCase().replace(/[\s.\-‐‑–—·'’]+/g,'')).filter(Boolean);
  for(const r of d){
   const slots=['research1','research2','journal'],valid=v=>v===undefined||typeof v==='string'||plain(v)&&['en','ko'].every(k=>typeof v[k]==='string');
   check(slots.every(k=>valid(r[k])),r,'발표자 형식 오류');
   if(r.status!=='off'){const seen=new Set();for(const k of slots){const keys=new Set(names(r[k]));check(![...keys].some(x=>seen.has(x)),r,'동일 발표자 중복 지정');keys.forEach(x=>seen.add(x))}}
  }
 }
 let count=0;
 function walk(v,depth=0){
  requireOK(++count<200000&&depth<24,'데이터 구조가 너무 큽니다.');
  if(Array.isArray(v)){for(const x of v)walk(x,depth+1);return}
  if(!plain(v))return;
  for(const [k,x] of Object.entries(v)){
   requireOK(!['__proto__','constructor','prototype'].includes(k),'허용되지 않은 필드');
   if(['url','scholar'].includes(k))requireOK(safeUrl(x),'허용되지 않은 링크 주소');
   if(['img','overviewImg','cover','thumbnail','photo'].includes(k))requireOK(safeImage(x,k==='photo'),'허용되지 않은 이미지 주소');
   walk(x,depth+1)
  }
 }
 walk(d);return d;
}
/* END GENERATED ANML DATA CONTRACT */
function validateData(d){if(d.professor)validatePISummary(d.professor);if(d.professor?.sitePages!==undefined)validateSitePages(d.professor.sitePages);if(d.professor?.lectures!==undefined)validateLectures(d.professor.lectures);if(!Array.isArray(d.gallery)||!Array.isArray(d.seminars))throw Error('갤러리·세미나 데이터 구조를 확인해 주세요.');if(!['patent','international','local','book'].every(k=>Array.isArray(d[k]))||!Array.isArray(d.publications)||!Array.isArray(d.news)||!d.professor||!d.professor.cv||!['education','career','awards'].every(k=>Array.isArray(d.professor.cv[k]))||!d.members||!['research-professor','postdoc','student','researcher','alumni'].every(k=>Array.isArray(d.members[k]))||d.publications.some(p=>!Number.isInteger(p.num))||new Set(d.publications.map(p=>p.num)).size!==d.publications.length)throw Error('논문 데이터 구조를 확인해 주세요.');if([...d.publications,...d.patent].some(p=>p.leaderProject!==undefined&&typeof p.leaderProject!=='boolean'))throw Error('리더과제성과 분류값을 확인하세요.');return d}
function encodeData(v){return Array.isArray(v)?'[\n'+v.map(r=>JSON.stringify(r)).join(',\n')+'\n]\n':JSON.stringify(v,null,2)+'\n'}
/* Cache immutable JSON source by Git blob SHA only; never cache a mutable draft. */
const adminReadCache=new Map();
let adminReadCacheAccount='',adminPreparedWrites=false;
async function readLatest(signal){
 const versionResponse=await fetch('/version',{cache:'no-store',signal});
 if(!versionResponse.ok)throw Error('Worker 버전을 확인할 수 없습니다.');
 const versionInfo=await versionResponse.json();
 isolatedPreviewOrigin=versionInfo.previewOrigin===ISOLATED_PREVIEW_ORIGIN?ISOLATED_PREVIEW_ORIGIN:'';
 workerVersion=Number(String(versionInfo.version||'').match(/^anml-auth-v(\d+)(?:-[a-z0-9]+)*$/i)?.[1]);
 if(adminReadCacheAccount!==adminDraftAccount){adminReadCache.clear();adminReadCacheAccount=adminDraftAccount}
 if(!Number.isSafeInteger(workerVersion)||workerVersion<25)throw Error('Cloudflare Worker v25 이상을 배포한 뒤 다시 접속하세요.');
 const manifestResponse=await gh('/data-manifest','GET',undefined,signal);
 const head=manifestResponse.head,manifest=manifestResponse.files;
 if(!isCommitSHA(head)||!manifest||!['content.js',...Object.values(dataFiles)].every(p=>isCommitSHA(manifest[p]?.sha)))throw Error('데이터 목록 검증 실패');
 const read=async path=>{
  const expected=manifest?.[path]?.sha,cached=adminReadCache.get(path);
  if(expected&&cached?.sha===expected)return cached;
  const file=await gh('/contents/'+path+'?ref='+encodeURIComponent(head),'GET',undefined,signal);
  if(file.encoding!=='base64'||!file.content||!isCommitSHA(file.sha)||(expected&&expected!==file.sha))throw Error(path+'을 읽을 수 없습니다.');
  const value={sha:file.sha,text:decode(file.content)};
  if(manifest)adminReadCache.set(path,value);return value;
 };
 const marker=await read('content.js');
 if(!marker.text.includes('ANML_SPLIT_ACTIVE_V2'))throw Error('분리 데이터 저장소가 아닙니다. 정상 백업과 저장소 상태를 확인하세요.');
 const parts=await Promise.all(Object.entries(dataFiles).map(async ([k,path])=>[k,await read(path)]));
 const data=validateData(Object.fromEntries(parts.map(([k,f])=>[k,JSON.parse(f.text)])));
 return {head,preparedWrites:manifestResponse.writeProtocol==='prepared-v1',sha:[marker.sha,...parts.map(([,f])=>f.sha)].join(':'),data,snapshot:JSON.stringify(data)};
}
function install(latest){adminListCaches.clear();records=latest.data;sourceSha=latest.sha;installedHead=latest.head;adminPreparedWrites=latest.preparedWrites===true;$('storageStatus').textContent='분리 데이터 모드 · 변경된 파일만 저장'}
function normalize(s){return String(s||'').normalize('NFKC').toLowerCase().replace(/\s+/g,' ').replace(/\.\s*-/g,'.-').trim()}
const adminListCaches=new Map(),adminSearchCache=new WeakMap();
function adminSearchText(record,build){
 let value=adminSearchCache.get(record);if(value===undefined){value=normalize(build());adminSearchCache.set(record,value)}return value;
}
function adminListRows(id){
 const root=$(id),old=adminListCaches.get(id)||new Map(),next=new Map(),nodes=[];
 return {
  row(key,record,selected,build){
   const previous=old.get(key),node=previous?.record===record?previous.node:build();
   node.classList.toggle('selected',!!selected);next.set(key,{record,node});nodes.push(node);
  },
  append(node){nodes.push(node)},
  finish(){
   const desired=new Set(nodes);
   for(const child of [...root.children])if(!desired.has(child))child.remove();
   let cursor=root.firstChild;
   for(const node of nodes){if(node===cursor)cursor=cursor.nextSibling;else root.insertBefore(node,cursor)}
   adminListCaches.set(id,next);
  }
 };
}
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
 const images=[],uploads=Array.isArray(img)?img:img?[img]:[];
 for(const image of uploads){onProgress?.('upload',images.length,uploads.length);const upload=await gh('/upload','POST',{path:image.path,data:image.data});images.push(upload.receipt);onProgress?.('uploaded',images.length,uploads.length)}
 if(!tree.length&&!images.length)throw Error('저장할 변경사항이 없습니다.');
 onProgress?.('commit',images.length,uploads.length);
 const body={head:latest.head,message,files:tree.map(({path,content})=>({path,content})),images};
 const saved=batchAttempt
  ?await sendTrackedWrite('/save',body,batchAttempt.journal,draftReceiptKey())
  :await trackedDirectWrite('/save',body,{draft:! /^(Generate|Convert) /.test(message)});
 publishSaved(saved.sha);return saved.sha;
}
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
async function reload(){if(busy||batchRunning)return;if(batchRefresh)return refreshCommittedBatch();if(parkedAdminDrafts.size){notify('다른 메뉴에 보관된 변경사항을 먼저 저장하거나 취소하세요.','error');return}if(!discardOK())return;cancelDoiLookup();if(module==='paper'&&selected!==null)updatePreview();setBusy(true,false);notify('최신 데이터 확인 중…');try{const latest=await readLatest();install(latest);baseline=null;resetCover();setBusy(false);if(module==='dashboard')renderAdminDashboard();else if(module==='paper')choose(typeof selected==='number'?selected:null,true);else if(module==='labels')loadLabels();else if(module==='home')loadHome();else if(module==='professor')loadPI();else if(module==='archive')loadArchive(false);else if(module==='lectures')loadLectures();else if(isSitePage(module))loadSitePage();else if(module==='system'){resetFileHistory();figureDraft=[];maintenanceResult=null;renderMaintenance();$('systemStatus').textContent='필요할 때만 이미지 참조 검사를 실행하세요.'}else if(module==='seminars')loadWeekly($('weeklyTerm').value);else if(isBoard(module))boardChoose(null,true);else extraChoose(null,true);notify('최신 데이터 로드 완료.','success')}catch(e){notify(e.message,'error')}finally{setBusy(false)}}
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
 parkedAdminDrafts.clear();records=null;sourceSha='';installedHead='';adminReadCache.clear();baseline=null;selected=null;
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

let piBaseline=null,piPhotoData='',piDraft=null;
const piLabels={education:'학력',career:'주요 경력',awards:'수상 및 영예'};
/* BEGIN PI SUMMARY MODEL */
function piSummaryCatalog(p){
 const rows=[];
 for(const kind of ['education','career','awards','personal']){
  const source=kind==='personal'?p.personal:p.cv?.[kind];
  (source||[]).forEach((row,i)=>rows.push({kind,id:row.piId||kind+'-'+(i+1),row}));
 }
 if(p.interests)rows.push({kind:'interests',id:'interests',row:p.interests});
 return rows;
}
function piSummaryDefault(p){
 const c=piSummaryCatalog(p),kind=k=>c.filter(x=>x.kind===k),career=kind('career'),awards=kind('awards');
 const main=career.filter(x=>/Post-doc\. Fellow, Department of Chemistry, Michigan State University|^Assistant Professor, Department of Applied Chemistry, Konkuk University|^Assistant, Associate, and Full Professor, Ewha|^Full Professor, Yonsei University/i.test(x.row.en||''));
 const honors=awards.filter(x=>/Underwood Distinguished Professor|Man Jung Han Academic Award|Minister for Science and ICT Award/i.test(x.row.en||''));
 return [
  {titleKo:'학력',titleEn:'Education',items:kind('education').slice().reverse().map(x=>x.id),showDate:true,showThesis:false},
  {titleKo:'주요 대학 경력',titleEn:'Academic Career',items:(main.length?main:career.slice(-4)).slice().reverse().map(x=>x.id),showDate:true,showThesis:false},
  {titleKo:'연구 관심 분야',titleEn:'Research Interests',items:kind('interests').map(x=>x.id),showDate:false,showThesis:false},
  {titleKo:'주요 수상 및 영예',titleEn:'Selected Honors & Awards',items:(honors.length?honors:awards.slice(-3)).slice().reverse().map(x=>x.id),showDate:true,showThesis:false}
 ];
}
function validatePISummary(p){
 const ids=piSummaryCatalog(p).map(x=>x.id);
 if(!ids.every(x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x))||new Set(ids).size!==ids.length)throw Error('PI 원본 항목 식별자 오류');
 if(p.piSummary===undefined)return;
 if(!Array.isArray(p.piSummary)||p.piSummary.length!==4)throw Error('PI 요약 영역은 4개여야 합니다.');
 for(const g of p.piSummary)if(!g||!['titleKo','titleEn'].every(k=>typeof g[k]==='string'&&g[k].trim()&&g[k].length<=160)||!Array.isArray(g.items)||new Set(g.items).size!==g.items.length||!g.items.every(id=>ids.includes(id))||typeof g.showDate!=='boolean'||typeof g.showThesis!=='boolean')throw Error('PI 요약 제목 또는 표시 항목을 확인하세요.');
}
function piSummaryGroups(p){try{validatePISummary(p);if(p.piSummary)return p.piSummary}catch{}return piSummaryDefault(p)}
/* END PI SUMMARY MODEL */
const piGet=(o,path)=>path.split('.').reduce((v,k)=>v?.[k],o);
function piSet(o,path,value){const parts=path.split('.');const last=parts.pop();for(const k of parts)o=o[k];o[last]=value}
function piChanged(){return !!piDraft&&(JSON.stringify(piDraft)!==piBaseline||!!piPhotoData)}
function piStatus(){if(module!=='professor')return;piSummaryPreview?.();$('piDirty').textContent=piChanged()?'저장되지 않은 변경사항':'';$('piSave').disabled=!piChanged()||busy}
function piField(container,label,value,callback,opts={}){const wrap=el('div',opts.full?'full':'');const id='piField-'+(++piFieldNumber);const lab=el('label','',label);lab.htmlFor=id;const input=el(opts.area?'textarea':'input');input.id=id;if(opts.area)input.rows=opts.rows||3;else input.type=opts.type||'text';input.value=value??'';if(/^(이름|직함|소속 및 주소|기간 \/ 연도|영문 내용|한글 내용)/.test(label))input.dataset.adminRequired='1';if(opts.placeholder)input.placeholder=opts.placeholder;input.addEventListener('input',()=>{callback(input.value);piStatus()});wrap.append(lab,input);container.append(wrap);return input}
let piFieldNumber=0,piSummaryPreview=null,piSummaryRedraw=null;
function piSection(title,open=false){const details=el('details');details.open=open;details.append(adminAccordionSummary(title));const inner=el('div','pi-inner');details.append(inner);$('piSections').append(details);const key=Object.entries({'summary':'상단 요약 구성','profile':'기본 프로필 및 연락처','education':'학력','career':'주요 경력','awards':'수상 및 영예','interests':'연구 관심 분야','stats':'연구 실적','personal':'기타 관심사'}).find(([k,v])=>title===v||title.startsWith(v+' ('))?.[0];if(key)bindVisualTarget(details,'professor:'+key);return inner}
function piFields(parent){const div=el('div','fields');if(parent.classList.contains('pi-inner'))div.dataset.adminRole='edit';parent.append(div);return div}
function piBind(parent,label,path,opts={}){return piField(parent,label,piGet(piDraft,path),v=>piSet(piDraft,path,v),opts)}
function piBilingual(parent,label,path,area=false){piBind(parent,label+' (영문)',path+'.en',{area});piBind(parent,label+' (한글)',path+'.ko',{area})}
function piEntries(parent,arr,fields,makeNew){const list=el('div');parent.append(list);function draw(){list.replaceChildren();arr.forEach((row,index)=>{const box=el('div','pi-entry');box.dataset.editorLocation=String(index+1)+' · '+(row.date||row.ko||row.en||'신규 항목');box.editorLocationRow=row;const header=el('div','pi-entry-header');header.append(el('strong','','#'+(index+1)+' '+(row.date||row.en?.slice(0,36)||'신규 항목')));for(const [title,delta] of [['↑',-1],['↓',1]]){const btn=el('button','',title);btn.type='button';btn.disabled=index+delta<0||index+delta>=arr.length;btn.setAttribute('aria-label',delta<0?'위로 이동':'아래로 이동');btn.addEventListener('click',()=>{[arr[index],arr[index+delta]]=[arr[index+delta],arr[index]];draw();piStatus()});header.append(btn)}const remove=el('button','danger','삭제');remove.type='button';remove.addEventListener('click',()=>{if(confirm('이 항목을 삭제할까요?')){const id=row.piId;arr.splice(index,1);if(id)for(const g of piDraft.piSummary||[])g.items=g.items.filter(x=>x!==id);draw();piSummaryRedraw?.();piStatus()}});header.append(remove);box.append(header);const grid=piFields(box);for(const f of fields)piField(grid,f.label,row[f.key]||'',v=>{if(f.key==='thesis'&&!v)delete row.thesis;else row[f.key]=v},f);bindAdminReorder(box,arr,index,()=>{draw();piStatus()});list.append(box)})}const add=el('button','','+ 항목 추가');add.type='button';add.addEventListener('click',()=>{arr.push({...makeNew(),piId:'pi-'+crypto.randomUUID()});draw();piSummaryRedraw?.();piStatus();list.lastElementChild?.scrollIntoView({block:'nearest'})});parent.append(add);draw()}
// Use the same topic-pair rules as the public PI renderer.
function adminPIInterestContent(row,language='ko'){
 const parse=value=>String(value||'').split(/\r?\n|;/).map(s=>s.trim()).filter(Boolean).map(s=>{const i=s.indexOf(':');return i>0?[s.slice(0,i).trim(),s.slice(i+1).trim()]:null});
 const en=parse(row.en),ko=parse(row.ko);
 if(!en.length||en.length!==ko.length||[...en,...ko].some(pair=>!pair||!pair[0]||!pair[1]))return el('div','pi-interest-fallback',row[language]||row.ko||row.en||'미입력 항목');
 const list=el('dl','pi-interest-list');
 for(const [title,body] of (language==='en'?en:ko)){const group=el('div','pi-interest-topic');group.append(el('dt','',title),el('dd','',body));list.append(group)}
 return list;
}
function renderPISummary(parent){
 parent.append(el('p','hint','공개 PI 페이지의 2×2 요약 영역입니다. 한영 제목과 기존 원본 항목을 자유롭게 조합하세요. 요약에서 제외해도 원본은 삭제되지 않습니다.'));
 const slots=el('div','pi-summary-config'),controls=el('div','row'),preview=el('div','pi-summary-preview');
 const select=(label,opts)=>{const s=el('select');s.setAttribute('aria-label',label);for(const [v,t] of opts){const o=el('option','',t);o.value=v;s.append(o)}return s};
 const lang=select('요약 미리보기 언어',[['ko','한글'],['en','English']]),layout=select('요약 미리보기 화면',[['desktop','PC 2열'],['mobile','모바일 1열']]);
 controls.append(lang,layout);parent.append(slots);const previewPanel=adminRolePanel(parent,'preview','배치 미리보기');previewPanel.append(controls,preview);
 const groups=piDraft.piSummary,labels={education:'학력',career:'경력',awards:'수상',interests:'연구 관심 분야',personal:'기타 관심사'},positions=['좌측 상단','우측 상단','좌측 하단','우측 하단'];
 const catalog=()=>new Map(piSummaryCatalog(piDraft).map(x=>[x.id,x]));
 function btn(t,fn,label=t){const b=el('button','',t);b.type='button';b.setAttribute('aria-label',label);b.addEventListener('click',fn);return b}
 function update(){draw();piStatus()}
 function move(from,j,to,k=null,copy=false){
  const id=groups[from].items[j];if(!id)return;
  if(from===to){if(copy||k===null)return;groups[from].items.splice(j,1);groups[to].items.splice(Math.min(k-(k>j?1:0),groups[to].items.length),0,id)}
  else{if(groups[to].items.includes(id)){if(!copy)return;return}if(!copy)groups[from].items.splice(j,1);groups[to].items.splice(k===null?groups[to].items.length:k,0,id)}
  update();
 }
 function drawPreview(){
  const sources=catalog();preview.classList.toggle('pi-summary-mobile',layout.value==='mobile');
  const interests=sources.get('interests');
  if(interests)for(const node of slots.querySelectorAll('[data-pi-summary-id="interests"] .pi-summary-row-text'))node.replaceChildren(adminPIInterestContent(interests.row));
  preview.replaceChildren(...groups.map(g=>{const col=el('div','pi-summary-preview-group');col.append(el('strong','',lang.value==='ko'?g.titleKo:g.titleEn));for(const id of g.items){const x=sources.get(id);if(!x)continue;const r=x.row,entry=el('div','pi-summary-preview-item');if(g.showDate&&r.date)entry.append(el('small','',lang.value==='ko'?r.date.replace('Present','현재'):r.date));if(x.kind==='interests')entry.append(adminPIInterestContent(r,lang.value));else entry.append(el('div','',r[lang.value]||r.ko||r.en||'미입력 항목'));if(g.showThesis&&r.thesis)entry.append(el('small','',(lang.value==='ko'?'학위논문: ':'Thesis: ')+r.thesis));col.append(entry)}return col}));
 }
 function draw(){
  const sources=catalog();slots.replaceChildren();
  groups.forEach((g,i)=>{
   const box=el('section','pi-summary-slot');box.dataset.piSummarySlot=String(i);box.dataset.editorLocation='소주제 '+(i+1);box.editorLocationRow=g;box.dataset.visualTarget='professor:summary:'+i;
   const head=el('div','pi-summary-slot-head');head.append(el('strong','',positions[i]));
   for(const [t,delta] of [['←',-1],['→',1]]){const b=btn(t,()=>{[groups[i],groups[i+delta]]=[groups[i+delta],groups[i]];update()},'소주제 '+(delta<0?'앞':'뒤')+'으로 이동');b.disabled=i+delta<0||i+delta>3;head.append(b)}
   box.append(head);const titles=piFields(box);
   piField(titles,'소주제 제목 (한글)',g.titleKo,v=>{g.titleKo=v},{full:true}).maxLength=160;
   piField(titles,'소주제 제목 (영문)',g.titleEn,v=>{g.titleEn=v},{full:true}).maxLength=160;
   const flags=el('div','pi-summary-flags');for(const [key,title] of [['showDate','기간·연도 표시'],['showThesis','학위논문 제목 표시']]){const l=el('label'),c=el('input');c.type='checkbox';c.checked=g[key];c.addEventListener('change',()=>{g[key]=c.checked;piStatus()});l.append(c,document.createTextNode(title));flags.append(l)}box.append(flags);
   const list=el('div','pi-summary-selected');bindAdminReorderZone(list,g.items,update,slots);if(!g.items.length)list.append(el('p','hint','표시할 항목을 추가하세요.'));
   g.items.forEach((id,j)=>{
    const x=sources.get(id),r=x?.row||{},item=el('div','pi-summary-row');item.dataset.piSummaryId=id;
    const bar=el('div','pi-summary-row-head'),handle=el('span','admin-reorder-grip','⋮⋮');handle.setAttribute('aria-hidden','true');bar.append(handle,el('small','',labels[x?.kind]||'원본 없음'));
    for(const [t,delta] of [['↑',-1],['↓',1]]){const b=btn(t,()=>{[g.items[j],g.items[j+delta]]=[g.items[j+delta],g.items[j]];update()},delta<0?'항목 위로':'항목 아래로');b.disabled=j+delta<0||j+delta>=g.items.length;bar.append(b)}
    bar.append(btn('제외',()=>{g.items.splice(j,1);update()},'요약에서 제외'));
    const copy=el('div','pi-summary-row-text');
    if(x?.kind==='interests')copy.append(adminPIInterestContent(r));else copy.textContent=[r.date,r.ko||r.en||'원본 없음'].filter(Boolean).join(' · ');
    item.append(bar,copy);
    const actions=el('div','pi-summary-move'),dest=select('이동 또는 복사 대상',groups.map((target,k)=>[String(k),positions[k]+' · '+(target.titleKo||'제목 없음')]).filter(([k])=>Number(k)!==i));
    actions.append(dest,btn('이동',()=>move(i,j,Number(dest.value))),btn('복사',()=>move(i,j,Number(dest.value),null,true)));item.append(actions);
    bindAdminReorder(item,g.items,j,update,{family:slots});list.append(item);
   });box.append(list);
   const q=el('input');q.type='search';q.placeholder='원본 항목 검색 (한글·영문·연도)';q.setAttribute('aria-label','원본 항목 검색');const picker=select('추가할 원본 항목',[]);
   const add=btn('+ 항목 추가',()=>{if(picker.value&&!g.items.includes(picker.value)){g.items.push(picker.value);update()}});
   function options(){const term=q.value.trim().toLowerCase();picker.replaceChildren();for(const x of sources.values()){const r=x.row;if(g.items.includes(x.id)||![r.date,r.ko,r.en,labels[x.kind]].join(' ').toLowerCase().includes(term))continue;const op=el('option','',('['+labels[x.kind]+'] '+[r.date,r.ko||r.en||'신규 항목'].filter(Boolean).join(' · ')).slice(0,230));op.value=x.id;picker.append(op)}add.disabled=!picker.options.length;if(!picker.options.length){const op=el('option','','추가할 항목 없음');op.value='';picker.append(op)}}q.addEventListener('input',options);options();
   const addRow=el('div','pi-summary-add');addRow.append(q,picker,add);box.append(addRow);bindAdminReorder(box,groups,i,update,{grid:true});slots.append(box);
  });drawPreview();
 }
 piSummaryPreview=drawPreview;piSummaryRedraw=draw;lang.addEventListener('change',drawPreview);layout.addEventListener('change',drawPreview);
 parent.parentElement.addEventListener('toggle',()=>{if(parent.parentElement.open)draw()});draw();
}
function validPIPhoto(v){return !v||/^covers\/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$/i.test(v)||validPIHttps(v)}
function validPIHttps(v){try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password}catch{return false}}
function renderCitationMetricsEditor(parent,draft,onChange,prefix){
 const panel=el('div','pi-entry');panel.dataset.adminRole='edit';parent.append(panel);
 panel.append(el('strong','','인용 지표 관리'),el('p','hint','기본값은 OpenAlex 자동 갱신입니다. API에 문제가 생기면 수동 입력으로 전환하세요. 메인 페이지와 논문 목록에 동일한 지표가 표시됩니다.'));
 const settings=draft.citationMetrics||{mode:'auto'};
 const initial=settings.manual||{};
 const modeWrap=el('div','full'),modeLabel=el('label','','갱신 방식'),mode=el('select');mode.id=prefix+'CitationMode';modeLabel.htmlFor=mode.id;mode.setAttribute('aria-label','인용 지표 갱신 방식');
 for(const [v,t] of [['auto','OpenAlex 자동 갱신 (기본값)'],['manual','수동 입력']]){const o=el('option','',t);o.value=v;mode.append(o)}mode.value=settings.mode;modeWrap.append(modeLabel,mode);panel.append(modeWrap);
 const grid=piFields(panel),sourceWrap=el('div','full'),sourceLabel=el('label','','데이터 출처'),source=el('select');source.id=prefix+'CitationSource';sourceLabel.htmlFor=source.id;
 for(const s of ['OpenAlex','Google Scholar','Scopus','Web of Science']){const o=el('option','',s);o.value=s;source.append(o)}source.value=initial.source||'OpenAlex';sourceWrap.append(sourceLabel,source);grid.append(sourceWrap);
 const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
 const field=(key,label,value,type,full=false)=>{const wrap=el('div',full?'full':''),lab=el('label','',label),input=el('input');input.id=prefix+'Citation'+key;lab.htmlFor=input.id;input.type=type;input.value=value??'';input.addEventListener('input',sync);wrap.append(lab,input);grid.append(wrap);return input};
 const citation=field('Total','총 피인용수',initial.citations,'number',true);
 const h=field('H','h-index',initial.h_index,'number');
 const i10=field('I10','i10-index (선택)',initial.i10_index,'number');
 const date=field('Date','지표 확인일',initial.updated_at||today(),'date',true);
 for(const input of [citation,h,i10]){input.min='0';input.step='1';input.max=String(Number.MAX_SAFE_INTEGER)}
 const help=el('p','hint'),sample=el('div','pi-entry');sample.dataset.adminRole='preview';sample.setAttribute('aria-live','polite');panel.append(help,sample);
 const val=input=>input.value.trim()===''?null:Number(input.value);
 let auto=null,touched=!!settings.manual;
 function value(){return {source:source.value,citations:val(citation),h_index:val(h),i10_index:val(i10),updated_at:date.value}}
 function seed(){if(!auto||touched)return;citation.value=String(auto.citations);h.value=String(auto.h_index);i10.value=Number.isSafeInteger(auto.i10_index)?String(auto.i10_index):'';source.value=auto.source==='Google Scholar'?'Google Scholar':'OpenAlex';date.value=String(auto.updated_at||'').slice(0,10)||today()}
 function paint(){const manual=mode.value==='manual';for(const input of [source,citation,h,i10,date])input.disabled=!manual;help.textContent=manual?'수동값은 자동 조회로 덮어쓰지 않습니다. 자동 조회는 중지되며 저장 후 공개 홈페이지에 반영됩니다.':'매일 OpenAlex에서 자동 조회합니다. API 오류 시 마지막 정상 자동값을 유지합니다.';const v=manual?value():auto;const ok=manual?validManualCitationMetrics(v):!!v;sample.replaceChildren(el('strong','','홈페이지 표시 미리보기'),el('p','',ok?v.citations.toLocaleString('en-US')+' · h-index '+v.h_index:'— · h-index —'),el('p','hint',ok?(v.source||'Google Scholar')+' · '+String(v.updated_at||'').slice(0,10):manual?'정확한 숫자와 확인일을 입력하세요.':'자동 지표를 불러오는 중이거나 조회할 수 없습니다.'))}
 function sync(){touched=true;const m=value();draft.citationMetrics=mode.value==='manual'?{mode:'manual',manual:m}:validManualCitationMetrics(m)?{mode:'auto',manual:m}:{mode:'auto'};paint();onChange()}
 mode.addEventListener('change',()=>{if(mode.value==='manual')seed();sync()});source.addEventListener('change',sync);paint();
 // Read-only public API, already permitted by the administrator CSP. No token or secret.
 fetch('https://api.github.com/repos/ANML21/anml21.github.io/contents/scholar-metrics.json',{credentials:'omit',cache:'no-store',headers:{Accept:'application/vnd.github+json'}}).then(r=>{if(!r.ok)throw Error('Metrics unavailable');return r.json()}).then(file=>{if(file.encoding!=='base64')throw Error('Metrics format');const d=JSON.parse(decode(file.content));if(!Number.isSafeInteger(d.citations)||d.citations<0||!Number.isSafeInteger(d.h_index)||d.h_index<0||d.h_index>Math.sqrt(d.citations)||!['OpenAlex','Google Scholar',undefined].includes(d.source))throw Error('Metrics invalid');auto=d;if(mode.value==='auto')seed();paint()}).catch(()=>paint());
}
function loadPI(recovery=null){lastPreviewEdit=null;if(!records?.professor){notify('PI 데이터가 없습니다.','error');return}piDraft=JSON.parse(JSON.stringify(records.professor));function prepare(p){for(const x of piSummaryCatalog(p))if(x.kind!=='interests'&&!x.row.piId)x.row.piId=x.id;if(!p.piSummary)p.piSummary=piSummaryDefault(p);return p}
prepare(piDraft);piBaseline=JSON.stringify(piDraft);piPhotoData=recovery?.photo||'';if(recovery)piDraft=prepare(recovery.data);piFieldNumber=0;piSummaryPreview=null;piSummaryRedraw=null;$('piSections').replaceChildren();$('stats').textContent='학력 '+piDraft.cv.education.length+'건 · 경력 '+piDraft.cv.career.length+'건 · 수상 '+piDraft.cv.awards.length+'건';
renderPISummary(piSection('상단 요약 구성',true));
const profile=piSection('기본 프로필 및 연락처'),basic=piFields(profile);piBilingual(basic,'이름','name');piBilingual(basic,'직함','position');piBilingual(basic,'소속 및 주소','affiliation',true);piBind(basic,'전화번호','tel',{type:'tel'});piBind(basic,'팩스','fax',{type:'tel'});piBind(basic,'이메일','email',{type:'email'});piBind(basic,'Google Scholar URL','scholar',{type:'url'});
const photoBox=el('div','full');basic.append(photoBox);const photoInput=piField(photoBox,'프로필 사진 URL / 파일 경로',piDraft.photo,v=>{piDraft.photo=v;piPhotoData='';photoFile.value='';renderPhoto()});const preview=el('img','pi-photo-preview');preview.alt='PI 사진 미리보기';photoBox.append(preview);const photoFile=el('input');photoFile.type='file';photoFile.accept='image/*';photoFile.setAttribute('aria-label','PI 프로필 사진 선택');photoBox.append(photoFile,el('p','hint','새 사진은 긴 변 최대 900px, 200KB 이하 WebP로 변환합니다. 투명 배경은 흰색으로 처리됩니다. 기존 사진 파일은 삭제하지 않습니다.'));
const photoStatus=el('p','hint'),photoLink=el('a');photoLink.textContent='원본 사진 열기 ↗';photoLink.target='_blank';photoLink.rel='noopener noreferrer';photoBox.append(photoStatus,photoLink);
preview.referrerPolicy='no-referrer';
function renderPhoto(){
 const path=piDraft.photo.trim(),external=validPIHttps(path),approved=external&&new URL(path).origin==='https://yssmc.yonsei.ac.kr';
 const src=piPhotoData||(validPIPhoto(path)&&path?(path.startsWith('covers/')?adminAsset(path):approved?path:''):'');
 photoLink.hidden=!external||!!piPhotoData;if(external)photoLink.href=path;else photoLink.removeAttribute('href');
 photoStatus.textContent=!piPhotoData&&external&&!approved?'보안 정책상 이 외부 주소는 미리보기할 수 없습니다. 원본 링크로 확인하거나 이미지 파일을 업로드하세요.':'';
 preview.hidden=!src;if(src)preview.src=src;else preview.removeAttribute('src');
}
preview.addEventListener('error',()=>{if(preview.hidden)return;preview.hidden=true;photoStatus.textContent='사진 미리보기를 불러오지 못했습니다. 원본 주소 또는 이미지 파일을 확인하세요.'});
photoFile.addEventListener('change',async()=>{const file=photoFile.files[0];if(!file||busy)return;setBusy(true);try{piPhotoData=await optimizeUpload(file,'portrait');renderPhoto();notify('WebP 사진 준비 완료 · '+Math.ceil(imageByteLength(piPhotoData)/1000)+'KB','success')}catch(e){notify(e.message,'error')}finally{setBusy(false);piStatus()}});
renderPhoto();for(const [k,label] of Object.entries(piLabels)){const panel=piSection(label+' ('+piDraft.cv[k].length+'건)');piEntries(panel,piDraft.cv[k],[{key:'date',label:'기간 / 연도',full:true,placeholder:'2026-Present'},{key:'en',label:'영문 내용',area:true},{key:'ko',label:'한글 내용',area:true},...(k==='education'?[{key:'thesis',label:'학위논문 제목 (선택)',area:true,full:true}]:[])],()=>({date:'',en:'',ko:''}))}
const interestPanel=piSection('연구 관심 분야');interestPanel.append(el('p','hint','한 줄에 주제: 세부 내용 형식으로 입력하세요. 한글과 영문의 주제 수와 순서를 맞추면 홈페이지에 주제별로 표시됩니다. 기존 문단 형식도 사용할 수 있습니다.'));const interests=piFields(interestPanel);piBind(interests,'연구 관심 분야 (영문)','interests.en',{area:true,rows:10});piBind(interests,'연구 관심 분야 (한글)','interests.ko',{area:true,rows:10});
const statPanel=piSection('연구 실적 (자동 집계)');const statGrid=piFields(statPanel);for(const r of piDraft.stats){const entries=records[r.key];const linked=r.key==='paper'||Array.isArray(entries);const n=r.key==='paper'?records.publications.filter(x=>x.status==='published').length:linked?entries.length:r.value;const wrap=el('div','pi-entry');wrap.append(el('strong','',r.ko+' · '+n+'건'));if(r.key==='international'||r.key==='local')wrap.append(el('p','hint',linked?'초청 발표 '+entries.filter(x=>x.invited===true).length+'건':r.subko));wrap.append(el('p','hint',linked?'등록 목록 자동 집계':'목록 이전 전 · 기존 기록 수치 유지'));statGrid.append(wrap)}statPanel.append(el('p','hint','논문은 출판 완료 항목만 집계하며, 특허·학회는 등록 목록 기준으로 자동 집계합니다. Invited, Keynote, Plenary는 초청 발표에 포함됩니다.'));
renderCitationMetricsEditor(statPanel,piDraft,piStatus,'pi');
const personal=piSection('기타 관심사');piEntries(personal,piDraft.personal,[{key:'en',label:'영문 내용',area:true},{key:'ko',label:'한글 내용',area:true}],()=>({en:'',ko:''}));piStatus();syncEditorLocation()}
function validatePI(d){if(!validCitationMetricsSettings(d.citationMetrics))throw Error('인용 지표 관리: 출처, 피인용수, h-index, 선택 i10-index 및 확인일을 확인하세요.');validatePISummary(d);for(const k of ['name','position','affiliation'])if(!d[k].en.trim()||!d[k].ko.trim())throw Error('이름, 직함 및 소속의 한글·영문 내용을 입력하세요.');if(d.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email))throw Error('이메일 형식을 확인하세요.');if(d.scholar&&!validPIHttps(d.scholar))throw Error('Google Scholar 주소는 HTTPS URL이어야 합니다.');if(!piPhotoData&&!validPIPhoto(d.photo))throw Error('사진은 HTTPS 주소 또는 covers/ 이미지 경로를 사용하세요.');for(const [k,label] of Object.entries(piLabels))for(const r of d.cv[k])if(!r.date.trim()||!r.en.trim()||!r.ko.trim())throw Error(label+'의 모든 항목에 기간, 영문 및 한글 내용을 입력하세요.');for(const r of d.personal)if(!r.en.trim()||!r.ko.trim())throw Error('기타 관심사의 한글·영문 내용을 입력하세요.')}
async function savePI(preparation=null){const {prep,report}=savePreparationContext(preparation);if(busy||module!=='professor'||!piChanged())return;const draft=JSON.parse(JSON.stringify(piDraft));try{validatePI(draft)}catch(e){report(e.message,'error');return}if(!prep&&!confirm('PI 프로필 변경사항을 공개 홈페이지에 반영할까요?'))return;if(!prep){publishBegin();publishJob.writing=true;setBusy(true);}report('GitHub에 저장 중…');let committed='';try{const latest=prep?prep.latest:await readLatest();assertAdminWriteScope(latest);let img=null;if(piPhotoData){draft.photo='covers/pi-admin-'+crypto.randomUUID()+'.webp';img={path:draft.photo,data:piPhotoData}}if(JSON.stringify(historyPIProfile(latest.data.professor))!==JSON.stringify(historyPIProfile(records.professor)))throw Error('다른 관리자가 PI 정보를 변경했습니다. 최신 데이터를 다시 불러오세요.');Object.assign(latest.data.professor,historyPIProfile(draft));if(recordPreparedSave(prep,latest.data,img))return;committed=await commitData(latest.data,latest,'Update PI profile',img);install(await readLatest());loadPI();report('저장 완료. GitHub Pages 배포 후 반영됩니다.','success',committed)}catch(e){report(committed?'커밋은 생성됐지만 재조회하지 못했습니다. 최신 데이터를 불러오세요. '+e.message:e.message,'error',committed)}finally{if(!prep)setBusy(false);piStatus()}}
$('piReset').addEventListener('click',()=>{if(!busy&&discardOK())loadPI()});$('piSave').addEventListener('click',savePI);


const archiveNames={patent:'특허',international:'국제학회',local:'국내학회',book:'저서'};
const conferenceTagPattern=/\s*\(\s*(?:(?:invited|keynote|plenary|oral|poster)(?:\s+(?:talk|lecture|speech|presentation|address|seminar))?)(?:\s*,\s*(?:invited|keynote|plenary|oral|poster)(?:\s+(?:talk|lecture|speech|presentation|address|seminar))?)*\s*\)/gi;
const archiveTypes={unspecified:'미지정 / Unspecified',oral:'Oral (구두)',poster:'Poster (포스터)',invited:'Invited Talk (초청)',keynote:'Keynote Talk (기조)',plenary:'Plenary Talk (전체회의)'};
let archiveKind='patent',archiveId=null,archiveDraft=null,archiveBaseline=null;
function isConference(k=archiveKind){return k==='international'||k==='local'}
function archiveRows(){return records?.[archiveKind]||[]}
function archiveChanged(){return !!archiveDraft&&JSON.stringify(archiveDraft)!==archiveBaseline}
function clearArchive(){archiveId=null;archiveDraft=null;archiveBaseline=null;$('archiveEditor').hidden=true;$('archiveEmpty').hidden=false;$('archiveFields').replaceChildren();$('archiveList').replaceChildren()}
function archiveStatus(){if(module!=='archive')return;$('archiveDirty').textContent=archiveChanged()?'저장되지 않은 변경사항':'';$('archiveSave').disabled=busy||!archiveChanged();$('archiveDelete').hidden=archiveId===null}
function archiveYears(){const select=$('archiveYearFilter'),old=select.value;select.replaceChildren();for(const [v,t] of [['','전체 연도'],...[...new Set(archiveRows().map(r=>r.year||'?'))].sort((a,b)=>b.localeCompare(a)).map(y=>[y,y==='?'?'연도 미기재':y])]){const o=el('option','',t);o.value=v;select.append(o)}if([...select.options].some(o=>o.value===old))select.value=old}
function renderArchiveList(){if(module!=='archive')return;const all=archiveRows().slice().sort((a,b)=>b.num-a.num),q=normalize($('archiveQuery').value),year=$('archiveYearFilter').value,inv=isConference()&&$('archiveInvitedOnly').checked;
const rows=all.filter(r=>(archiveKind!=='patent'||!$('archiveLeaderOnly').checked||r.leaderProject===true)&&(!year||(r.year||'?')===year)&&(!inv||r.invited===true)&&(!q||adminSearchText(r,()=>JSON.stringify(r)).includes(q)));$('stats').textContent='전체 '+all.length+'건'+(isConference()?' · 초청 발표 '+all.filter(r=>r.invited===true).length+'건':'');$('archiveCount').textContent=rows.length+'건';const frag=adminListRows('archiveList');for(const r of rows){frag.row(recordKey('archive',r.id,archiveKind),r,r.id===archiveId,()=>{const b=el('button','paper-row');b.type='button';b.append(el('span','muted','#'+r.num+' · '+(r.year||'연도 미기재')+(r.invited?' · Invited':'')+(archiveKind==='patent'&&r.leaderProject===true?' · 리더과제':'')),el('span','name',r.title),el('span','muted',r.authors||''));b.dataset.draftKey=recordKey('archive',r.id,archiveKind);b.addEventListener('click',()=>{if(beginRecordSelection(b.dataset.draftKey))chooseArchive(r.id)});return b})}appendNewDraftRows(frag,'archive',archiveKind);frag.finish()}
function loadArchive(reset){if(!records)return;clearArchive();if(reset){archiveKind='patent';$('archiveQuery').value='';$('archiveYearFilter').value='';$('archiveInvitedOnly').checked=false}$('archiveKind').value=archiveKind;$('archiveInvitedWrap').hidden=!isConference();$('archiveLeaderWrap').hidden=archiveKind!=='patent';archiveYears();renderArchiveList()}
function archiveField(label,key,area=false,placeholder=''){const wrap=el('div',area?'full':'');const lab=el('label','',label);const input=el(area?'textarea':'input');const id='arc-'+key;input.id=id;lab.htmlFor=id;input.value=archiveDraft[key]||'';input.placeholder=placeholder;if(area)input.rows=key==='title'?3:4;input.addEventListener('input',()=>{archiveDraft[key]=input.value;archiveStatus()});wrap.append(lab,input);$('archiveFields').append(wrap)}

function archiveTitleField(){
 const wrap=el('div','full'),lab=el('label','','제목 *');lab.id='archiveTitleLabel';const toolbar=el('div','format-toolbar');toolbar.setAttribute('role','group');toolbar.setAttribute('aria-label','제목 서식');
 const editor=el('div','title-editor');editor.id='arc-title';editor.setAttribute('role','textbox');editor.setAttribute('aria-labelledby',lab.id);editor.setAttribute('aria-multiline','false');editor.tabIndex=0;editor.contentEditable=String(!busy);renderTitle(editor,archiveDraft);
 let selection=null;
 function remember(){const sel=window.getSelection();if(sel&&sel.rangeCount&&editor.contains(sel.anchorNode)&&editor.contains(sel.focusNode))selection=sel.getRangeAt(0).cloneRange()}
 function sync(){const v=collectTitle(editor);archiveDraft.title=v.title;if(v.titleRuns.length)archiveDraft.titleRuns=v.titleRuns;else delete archiveDraft.titleRuns;archiveStatus()}
 for(const [cmd,label,tag] of [['subscript','아래첨자','sub'],['superscript','위첨자','sup'],['italic','이탤릭','i'],['removeFormat','서식 제거','']]){
 const b=el('button');b.type='button';b.title=label;if(tag==='i'){b.append(el('i','','I'),document.createTextNode(' '+label))}else if(tag){b.append(document.createTextNode('x'),el(tag,'','2'),document.createTextNode(' '+label))}else b.textContent=label;
 b.addEventListener('mousedown',e=>{remember();e.preventDefault()});b.addEventListener('click',()=>{if(busy)return;remember();if(!selection||selection.collapsed||!editor.contains(selection.commonAncestorContainer)){notify('먼저 제목에서 서식을 적용할 글자를 선택하세요.');return}editor.focus();const sel=window.getSelection();sel.removeAllRanges();sel.addRange(selection);document.execCommand('styleWithCSS',false,false);document.execCommand(cmd,false,null);remember();sync()});toolbar.append(b)}
 editor.addEventListener('input',sync);editor.addEventListener('mouseup',remember);editor.addEventListener('keyup',remember);editor.addEventListener('keydown',e=>{if(busy||e.key==='Enter')e.preventDefault()});editor.addEventListener('beforeinput',e=>{if(busy)e.preventDefault()});editor.addEventListener('paste',e=>{e.preventDefault();if(busy)return;document.execCommand('insertText',false,(e.clipboardData?.getData('text/plain')||'').replace(/[\r\n\t]+/g,' '));sync()});editor.addEventListener('drop',e=>e.preventDefault());
 wrap.append(lab,toolbar,editor,el('p','hint','글자를 드래그해 선택한 뒤 서식 버튼을 누르세요. 붙여넣기는 일반 텍스트로 처리합니다.'));$('archiveFields').append(wrap)
}

function chooseArchive(id,recovered=null){activeRecordDraftKey=id===null?'archive:new:'+crypto.randomUUID():recordKey('archive',id,archiveKind);const r=archiveRows().find(r=>r.id===id);if(id!==null&&!r)return;archiveId=id;archiveDraft=r?JSON.parse(JSON.stringify(r)):{id:'',num:Math.max(0,...archiveRows().map(x=>x.num))+1,title:'',authors:'',year:String(new Date().getFullYear()),...(isConference()?{conference:'',location:'',startDate:'',endDate:'',type:'unspecified',invited:false}:archiveKind==='patent'?{year:'',applicationNumber:'',applicationDate:'',filingCountry:'',registrationNumber:'',registrationDate:''}:{details:''})};archiveBaseline=r?JSON.stringify(archiveDraft):null;if(recovered)archiveDraft=recovered;
$('archiveEditor').hidden=false;$('archiveEmpty').hidden=true;$('archiveHeading').textContent=archiveNames[archiveKind]+(r?' 편집 · #'+r.num:' 추가');$('archiveInfo').textContent=r?'기존 번호는 유지됩니다.':'새 항목의 번호는 자동으로 부여됩니다.';$('archiveFields').replaceChildren();
archiveTitleField();archiveField(isConference()?'저자 / 발표자':'저자 / 발명자','authors',true);if(archiveKind!=='patent'&&!isConference())archiveField('연도','year',false,'YYYY (불명확하면 비워두기)');
if(isConference()){archiveField('학회명','conference',true);archiveField('개최 장소','location');const dateField=(label,key)=>{const wrap=el('div');const lab=el('label','',label);const input=el('input');input.type='date';input.id='arc-'+key;lab.htmlFor=input.id;input.min='1900-01-01';input.max='2099-12-31';input.value=archiveDraft[key]||'';input.addEventListener('input',()=>{archiveDraft[key]=input.value;const end=$('arc-endDate');if(end)end.min=$('arc-startDate').value||'1900-01-01';archiveStatus()});wrap.append(lab,input);$('archiveFields').append(wrap)};dateField('시작일','startDate');dateField('종료일 (하루 일정이면 공란)','endDate');$('arc-endDate').min=$('arc-startDate').value||'1900-01-01';$('archiveFields').append(el('p','hint full','날짜는 YYYY-MM-DD 형식으로 저장되며, 연도는 시작일에서 자동 집계됩니다.'));if(!archiveDraft.startDate&&archiveDraft.legacyDateLabel)$('archiveFields').append(el('p','hint full','기존 날짜: '+archiveDraft.legacyDateLabel+' · 정확한 날짜가 확인되면 입력하세요.'));
const wrap=el('div','full'),lab=el('label','','발표 유형'),sel=el('select');sel.id='arc-type';lab.htmlFor=sel.id;for(const [v,t] of Object.entries(archiveTypes)){const o=el('option','',t);o.value=v;sel.append(o)}sel.value=archiveDraft.type||'unspecified';const hint=el('p','hint',archiveDraft.legacyTypes?'기존 복수 유형: '+archiveDraft.legacyTypes.join(', '):'Invited, Keynote, Plenary는 초청 발표 수에 포함됩니다.');sel.addEventListener('change',()=>{archiveDraft.type=sel.value;archiveDraft.invited=['invited','keynote','plenary'].includes(sel.value);delete archiveDraft.legacyTypes;archiveDraft.conference=archiveDraft.conference.replace(conferenceTagPattern,'').trim();$('arc-conference').value=archiveDraft.conference;hint.textContent='Invited, Keynote, Plenary는 초청 발표 수에 포함됩니다.';archiveStatus()});wrap.append(lab,sel,hint);$('archiveFields').append(wrap)
 }else if(archiveKind==='patent'){
const projectWrap=el('div','full'),projectLabel=el('label'),projectCheck=el('input');projectCheck.type='checkbox';projectCheck.id='archiveLeaderProject';projectCheck.checked=archiveDraft.leaderProject===true;projectCheck.style.width='auto';projectLabel.style.cssText='display:flex;align-items:center;gap:8px';projectLabel.append(projectCheck,document.createTextNode('리더과제성과에 포함'));projectCheck.addEventListener('change',()=>{if(projectCheck.checked)archiveDraft.leaderProject=true;else delete archiveDraft.leaderProject;archiveStatus()});projectWrap.append(projectLabel,el('p','hint','체크 후 저장하면 기존 전체 특허와 리더과제성과 특허 페이지에 모두 표시됩니다.'));$('archiveFields').append(projectWrap);
const sectionHead=t=>{const h=el('h3','full',t);h.className='full patent-form-heading';$('archiveFields').append(h)};
sectionHead('출원 정보');archiveField('출원번호','applicationNumber',false,'10-2026-0000000');archiveField('출원일자','applicationDate',false,'YYYY-MM-DD');archiveField('출원국','filingCountry',false,'대한민국 / 미국 / PCT');
sectionHead('등록 정보');archiveField('등록번호','registrationNumber',false,'미등록 시 공란');archiveField('등록일자','registrationDate',false,'YYYY-MM-DD');
$('archiveFields').append(el('p','hint full','연도는 출원일자에서 자동으로 반영됩니다. 과거 자료의 월·일이 없는 경우 YYYY 또는 YYYY-MM까지만 입력할 수 있습니다. 등록 전에는 등록번호와 등록일자를 비워두세요.'));
if(archiveDraft.migrationNote){const notice=el('p','hint full',archiveDraft.migrationNote+' 원문: '+archiveDraft.legacyDetails);$('archiveFields').append(notice)}
}else archiveField('출판 정보 (출판사, 페이지, 날짜 등)','details',true);
archiveStatus();renderArchiveList()}
$('archiveKind').addEventListener('change',()=>{const next=$('archiveKind').value;if(busy||batchRunning||!parkCurrentAdminDraft()){$('archiveKind').value=archiveKind;return}activeRecordDraftKey='';archiveKind=next;$('archiveQuery').value='';$('archiveYearFilter').value='';$('archiveInvitedOnly').checked=false;loadArchive(false)});
$('archiveQuery').addEventListener('input',renderArchiveList);$('archiveYearFilter').addEventListener('change',renderArchiveList);$('archiveInvitedOnly').addEventListener('change',renderArchiveList);$('archiveLeaderOnly').addEventListener('change',renderArchiveList);$('archiveAdd').addEventListener('click',()=>{if(beginRecordSelection(''))chooseArchive(null)});
async function saveArchive(remove=false,preparation=null){const {prep,report}=savePreparationContext(preparation);if(remove&&!prep&&parkedAdminDrafts.size){notify('다른 메뉴에 작성 중인 변경사항을 먼저 저장 또는 취소한 뒤 삭제하세요.','error');return;}if(busy||module!=='archive'||!archiveDraft||remove&&archiveId===null)return;const kind=archiveKind,id=archiveId,draft=JSON.parse(JSON.stringify(archiveDraft));for(const k of Object.keys(draft))if(typeof draft[k]==='string')draft[k]=draft[k].trim();if(!remove&&(!draft.title||!draft.authors||(kind==='book'&&!draft.details)||(kind==='patent'&&(!draft.applicationNumber||!draft.applicationDate||!draft.filingCountry))||(isConference(kind)&&!draft.conference))){report('제목, 저자 및 실적 정보를 입력하세요.','error');return}if(!remove&&isConference(kind)){const valid=v=>{if(!/^(?:19|20)\d{2}-\d{2}-\d{2}$/.test(v))return false;const t=new Date(v+'T00:00:00Z');return Number.isFinite(t.getTime())&&t.toISOString().slice(0,10)===v};const existing=archiveRows().find(r=>r.id===id);const keepLegacy=existing&&!existing.startDate&&!draft.startDate&&!draft.endDate&&existing.legacyDateLabel;if(!keepLegacy&&(!valid(draft.startDate)||draft.endDate&&(!valid(draft.endDate)||draft.endDate<draft.startDate))){report('시작일과 종료일을 확인하세요. 종료일은 시작일보다 빠를 수 없습니다.','error');return}if(!keepLegacy){draft.year=draft.startDate.slice(0,4);if(draft.endDate===draft.startDate)draft.endDate='';delete draft.partialDate}draft.conference=draft.conference.replace(conferenceTagPattern,'').trim();if(!draft.conference){report('학회명을 입력하세요.','error');return}draft.invited=(draft.legacyTypes||[draft.type]).some(t=>['invited','keynote','plenary'].includes(t));}if(!remove&&kind==='patent'){const validDate=v=>{if(!v)return true;if(!/^(?:19|20)\d{2}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?$/.test(v))return false;if(v.length!==10)return true;const t=new Date(v+'T00:00:00Z');return Number.isFinite(t.getTime())&&t.toISOString().slice(0,10)===v};if(!validDate(draft.applicationDate)||!validDate(draft.registrationDate)){report('날짜는 YYYY-MM-DD, YYYY-MM 또는 YYYY 형식으로 입력하세요.','error');return}if(draft.registrationDate&&!draft.registrationNumber){report('등록일자를 입력하려면 등록번호도 입력하세요.','error');return}if(draft.registrationDate&&draft.registrationDate.slice(0,Math.min(draft.registrationDate.length,draft.applicationDate.length))<draft.applicationDate.slice(0,Math.min(draft.registrationDate.length,draft.applicationDate.length))){report('등록일자는 출원일자보다 빠를 수 없습니다.','error');return}draft.year=draft.applicationDate.slice(0,4);if(draft.migrationNote){delete draft.migrationNote}}if(!remove&&draft.year&&!/^(?:19|20)\d{2}(?:~(?:(?:19|20)\d{2})?)?$/.test(draft.year)){report('연도는 YYYY 형식으로 입력하세요.','error');return}if(!prep&&!confirm(remove?'이 실적을 삭제할까요?':'이 실적을 공개 홈페이지에 반영할까요?'))return;if(!prep){publishBegin();publishJob.writing=true;setBusy(true);}report('GitHub에 저장 중…');let committed='';try{const latest=prep?prep.latest:await readLatest();assertAdminWriteScope(latest);const arr=latest.data[kind];const index=id===null?-1:arr.findIndex(r=>r.id===id);if(id!==null&&index<0)throw Error('기존 항목을 찾을 수 없습니다.');if(remove)arr.splice(index,1);else{if(id===null){draft.id='admin-'+crypto.randomUUID();draft.num=Math.max(0,...arr.map(r=>r.num))+1;arr.unshift(draft)}else arr[index]=draft}if(recordPreparedSave(prep,latest.data))return;committed=await commitData(latest.data,latest,(remove?'Delete ':'Save ')+kind+' record',null);install(await readLatest());loadArchive(false);if(!remove)chooseArchive(draft.id);report('저장 완료. GitHub Pages 배포 후 반영됩니다.','success',committed)}catch(e){report(committed?'커밋은 생성됐지만 재조회하지 못했습니다. 최신 데이터를 불러오세요. '+e.message:e.message,'error',committed)}finally{if(!prep)setBusy(false);archiveStatus()}}
$('archiveSave').addEventListener('click',()=>saveArchive(false));$('archiveDelete').addEventListener('click',()=>saveArchive(true));

const moduleNames={dashboard:'관리 홈',labels:'메뉴·제목 관리',home:'메인 페이지 관리',paper:'논문 관리',news:'공지·소식 관리',members:'현재 구성원 관리',alumni:'졸업생 관리',professor:'PI 관리',archive:'특허·학회·저서 관리',gallery:'갤러리 관리',seminars:'세미나 일정 관리',lectures:'강의 관리',introduction:'연구실 소개 관리',research:'연구 분야 관리',facilities:'연구 시설 관리',system:'시스템 유지보수'};
const newsCategoryLabels={highlight:'주요 소식',lab:'연구실 소식'};
const memberLabels={'research-professor':'연구교수',postdoc:'박사후연구원',student:'학생',researcher:'연구원',alumni:'졸업생'};
const extraInputs=['newsCategory','newsDate','newsEndDate','newsEn','newsKo','newsUrl','memberCategory','memberOrder','memberEn','memberKo','memberRole','memberEmail','memberNation','memberGrade','alumniDestination'];
function memberGroup(category){return records?.members?.[category]||[]}
function clearExtra(){extraSelected=null;extraBaseline=null;extraImageData='';extraRemoved=false;$('alumniHistory').replaceChildren();$('extraPhoto').value='';$('newsPhoto').value='';$('extraEditor').hidden=true;$('extraEmpty').hidden=false}
function setModule(next,force=false){if(next==='system'&&sessionRole!=='owner')return;if(!force){if(busy||batchRunning)return;if(next===module)return;if(next==='system'&&(changed()||parkedAdminDrafts.size)){notify('변경사항을 저장 또는 취소한 후 시스템 유지보수로 이동하세요.','error');return}if(!parkCurrentAdminDraft())return;const pending=firstParkedFor(next);if(pending){const previous=currentDraftKey();if(!openParkedAdminDraft(draftKey(pending)))parkedAdminDrafts.delete(previous);return}}clearVisualAdminHighlight();activeRecordDraftKey='';lastPreviewEdit=null;closeRenderedPreview();cancelDoiLookup();baseline=null;selected=null;resetCover();clearExtra();clearArchive();clearBoard();clearWeekly();clearLectures();clearSitePage();figureDraft=[];clearHome();clearLabels();module=next;$('adminDashboard').hidden=next!=='dashboard';$('labelsLayout').hidden=next!=='labels';$('homeLayout').hidden=next!=='home';$('moduleHeading').textContent=moduleNames[next];$('paperLayout').hidden=next!=='paper';$('extraLayout').hidden=next==='dashboard'||next==='labels'||next==='home'||next==='paper'||next==='professor'||next==='archive'||next==='seminars'||next==='lectures'||next==='system'||isSitePage(next)||isBoard(next);$('boardLayout').hidden=!isBoard(next);$('weeklyLayout').hidden=next!=='seminars';$('lectureLayout').hidden=next!=='lectures';$('sitePageLayout').hidden=!isSitePage(next);$('systemLayout').hidden=next!=='system';$('archiveLayout').hidden=next!=='archive';$('piLayout').hidden=next!=='professor';document.querySelectorAll('[data-module]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.module===next)));if(next==='dashboard'){renderAdminDashboard()}else if(next==='paper'){if(records)choose(null,true);else{$('stats').textContent='';$('editor').hidden=true;$('empty').hidden=false}}else if(next==='labels'){loadLabels()}else if(next==='home'){loadHome()}else if(next==='professor'){loadPI()}else if(next==='archive'){loadArchive(true)}else if(next==='seminars'){loadWeekly()}else if(next==='lectures'){loadLectures()}else if(isSitePage(next)){loadSitePage()}else if(next==='system'){resetFileHistory();maintenanceResult=null;renderMaintenance();$('systemStatus').textContent='필요할 때만 이미지 참조 검사를 실행하세요.'}else if(isBoard(next)){$('boardSearch').value='';$('boardAdd').textContent=next==='gallery'?'+ 앨범 추가':'+ 세미나 추가';renderBoardList()}else{$('extraQuery').value='';const extraFilter=$('extraFilter');extraFilter.replaceChildren();for(const [value,label] of [['','전체'],...Object.entries(next==='news'?newsCategoryLabels:memberLabels).filter(([key])=>next==='news'||key!=='alumni')]){const option=el('option','',label);option.value=value;extraFilter.append(option)}extraFilter.value='';extraFilter.setAttribute('aria-label',next==='news'?'소식 분류':'구성원 분류');extraFilter.hidden=!['members','news'].includes(next);$('extraAdd').textContent=next==='news'?'+ 소식 추가':next==='alumni'?'+ 졸업생 추가':'+ 구성원 추가';$('extraSearchLabel').textContent=next==='news'?'소식 검색':next==='alumni'?'졸업생 검색':'구성원 검색';renderExtraList()}updateAdminContext();syncEditorLocation();scheduleAdminUX();if(!force)persistAdminDraft()}
function extraRecord(){if(!extraSelected||extraSelected.index<0)return null;return module==='news'?records.news[extraSelected.index]:memberGroup(extraSelected.category)[extraSelected.index]}
function extraValues(){const val=id=>$(id).value.trim();if(module==='news')return {category:val('newsCategory'),date:val('newsDate'),endDate:val('newsEndDate'),title:val('newsEn'),ko:val('newsKo'),url:val('newsUrl')};const category=val('memberCategory');return {category,order:val('memberOrder'),en:val('memberEn'),ko:val('memberKo'),role:val('memberRole'),email:val('memberEmail'),nation:val('memberNation'),grade:val('memberGrade'),...(category==='alumni'?{history:historyValues(),destination:val('alumniDestination')}:{})}}

const currentRoles={student:[['PH.D','박사과정 (Ph.D.)'],['Combined M.S & PH.D','석박사통합과정 (Combined M.S. & Ph.D.)'],['M.S.','석사과정 (M.S.)']],postdoc:[['','별도 표시 없음'],['Postdoctoral Fellow','박사후연구원']], 'research-professor':[['','별도 표시 없음'],['Research Professor','연구교수']],researcher:[['','별도 표시 없음'],['Researcher','연구원']],alumni:[['','해당 없음']]};
const historyRoles={master:'석사 (Master)',doctor:'박사 (Doctor)',combined:'석박사통합과정',postdoc:'박사후연구원','research professor':'연구교수',researcher:'연구원'};
const defaultHistoryRole=category=>({'research-professor':'research professor',postdoc:'postdoc',researcher:'researcher'})[category]||({'PH.D':'doctor','Combined M.S & PH.D':'doctor','M.S.':'master'})[$('memberRole').value]||'doctor';
function addHistoryRow(h={date:'',role:'doctor'}){const row=el('div','history-row');const date=el('input');date.placeholder='2026.08';date.value=h.date||'';date.setAttribute('aria-label','졸업·수료 또는 재직 종료 시기');const role=el('select');role.setAttribute('aria-label','학위·직함');for(const [v,label] of Object.entries(historyRoles)){const opt=el('option','',label);opt.value=v;role.append(opt)}role.value=h.role||'doctor';const del=el('button','danger','삭제');del.type='button';del.addEventListener('click',()=>{row.remove();updateExtraPreview()});date.addEventListener('input',updateExtraPreview);role.addEventListener('change',updateExtraPreview);if(h.label)row.dataset.legacyLabel=h.label;if(h.role)row.dataset.originalRole=h.role;if(h.legacyId)row.dataset.legacyId=h.legacyId;row.append(date,role,del);$('alumniHistory').append(row)}
function historyValues(){return [...$('alumniHistory').children].map(row=>{const [date,role]=row.children;return {date:date.value.trim(),role:role.value,...(row.dataset.legacyLabel&&row.dataset.originalRole===role.value?{label:row.dataset.legacyLabel}:{}),...(row.dataset.legacyId?{legacyId:row.dataset.legacyId}:{})}})}
function configureMemberCategory(category,role='',existing=false){const isAlumni=category==='alumni';$('alumniFields').hidden=!isAlumni;$('memberRoleField').hidden=isAlumni;$('memberEnLabel').textContent=isAlumni?'영문 이름 (선택)':'영문 이름 *';$('memberRoleLabel').textContent=category==='student'?'학위 과정 *':'직함';const options=currentRoles[category]||[];const select=$('memberRole');select.replaceChildren();if(category==='student'){const placeholder=el('option','','학위 과정 선택');placeholder.value='';placeholder.disabled=true;select.append(placeholder)}for(const [v,label] of options){const opt=el('option','',label);opt.value=v;select.append(opt)}if(existing&&role&&!options.some(([v])=>v===role)&&!isAlumni){const opt=el('option','',role+' (기존 값)');opt.value=role;select.append(opt)}select.value=options.some(([v])=>v===role)||existing?role:category==='student'?'':options[0]?.[0]||'';for(const id of ['memberEmail','memberNation','memberGrade','extraPhoto']){const field=id==='extraPhoto'?$(id).closest('.full'):$(id).parentElement;field.hidden=isAlumni}}
$('addHistory').addEventListener('click',()=>{addHistoryRow();updateExtraPreview()});
$('memberCategory').addEventListener('change',()=>{if(module!=='members'||!extraSelected)return;const previous=$('memberCategory').dataset.previous||extraSelected.category;const oldRole=$('memberRole').value;const category=$('memberCategory').value;if(category==='alumni'&&!$('alumniHistory').children.length)addHistoryRow({date:'',role:defaultHistoryRole(previous)});configureMemberCategory(category,category===previous?oldRole:'');$('memberCategory').dataset.previous=category;$('memberOrder').value=category===extraSelected.category&&extraSelected.index>=0?extraSelected.index+1:category==='alumni'?1:memberGroup(category).length+1;$('memberOrder').readOnly=category==='alumni'&&extraSelected.category!=='alumni';updateExtraPreview()});

function extraDirty(){return extraBaseline!==null&&(JSON.stringify(extraValues())!==extraBaseline||!!extraImageData||extraRemoved)}
function renderExtraList(){if(!records||module==='paper')return;const q=normalize($('extraQuery').value);let all;if(module==='news'){all=records.news.map((r,index)=>({r,index,category:''})).sort((a,b)=>b.r.date.localeCompare(a.r.date))}else{all=(module==='alumni'?['alumni']:Object.keys(memberLabels).filter(k=>k!=='alumni')).flatMap(category=>memberGroup(category).map((r,index)=>({r,index,category})))}const total=all.length;const filter=$('extraFilter').value;const shown=all.filter(({r,category})=>(!filter||(module==='news'?filter===(r.category==='highlight'?'highlight':'lab'):module!=='members'||filter===category))&&(!q||adminSearchText(r,()=>JSON.stringify(r)).includes(q)));$('stats').textContent='전체 '+total+'건';$('extraCount').textContent=shown.length+'건';const frag=adminListRows('extraList');for(const {r,index,category} of shown){frag.row(extraKey(module,{index,category}),r,extraSelected?.index===index&&extraSelected?.category===category,()=>{const btn=el('button','paper-row');btn.type='button';btn.append(el('span','muted',module==='news'?r.date+' · '+newsCategoryLabels[r.category==='highlight'?'highlight':'lab']:memberLabels[category]+' · '+(index+1)),el('span','name',module==='news'?r.ko:[r.ko,r.en!==r.ko?r.en:''].filter(Boolean).join(' · ')),el('span','muted',module==='news'?r.title:category==='alumni'?(r.history||[]).map(h=>h.date+' '+(historyRoles[h.role]||h.role)).join(' · '):r.role||''));btn.dataset.draftKey=extraKey(module,{index,category});btn.addEventListener('click',()=>extraChoose({index,category}));return btn})}appendNewDraftRows(frag,module);frag.finish()}
function extraChoose(item,force=false){if(busy||(!force&&!beginRecordSelection(item?.index<0?'':extraKey(module,item))))return;activeRecordDraftKey=!item?'':item.index<0?module+':new:'+crypto.randomUUID():extraKey(module,item);clearExtra();if(!item){renderExtraList();return}extraSelected=item;const r=extraRecord()||{};const fresh=item.index<0;$('extraHeading').textContent=(fresh?'신규 ':'')+(module==='news'?'소식 편집':module==='alumni'?'졸업생 편집':'구성원 편집');$('newsFields').hidden=module!=='news';$('memberFields').hidden=module==='news';if(module==='news'){$('newsCategory').value=r.category==='highlight'?'highlight':fresh&&$('extraFilter').value==='highlight'?'highlight':'lab';$('newsDate').value=r.date||new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());$('newsEndDate').value=r.endDate||'';$('newsEn').value=r.title||'';$('newsKo').value=r.ko||'';refreshInlineEditor($('newsEn'));refreshInlineEditor($('newsKo'));$('newsUrl').value=r.url||''}else{const category=item.category||'student';const categorySelect=$('memberCategory');categorySelect.replaceChildren();for(const k of (module==='alumni'?['alumni']:Object.keys(memberLabels).filter(k=>k!=='alumni'||!fresh))){const opt=el('option','',k==='alumni'&&module==='members'?'졸업생으로 이동':memberLabels[k]);opt.value=k;categorySelect.append(opt)}categorySelect.value=category;$('memberOrder').value=fresh?(category==='alumni'?1:memberGroup(category).length+1):item.index+1;$('memberOrder').readOnly=false;$('memberEn').value=r.en||'';$('memberKo').value=r.ko||'';$('memberCategory').dataset.previous=category;configureMemberCategory(category,r.role||'',!fresh);$('alumniDestination').value=r.destination||'';for(const h of r.history||[])addHistoryRow(h);if(category==='alumni'&&!$('alumniHistory').children.length)addHistoryRow();const details=Object.fromEntries(r.details||[]);$('memberEmail').value=details['E-mail']||'';$('memberNation').value=details.Nation||'';$('memberGrade').value=details.Grade||''}extraBaseline=JSON.stringify(extraValues());$('extraEditor').hidden=false;$('extraEmpty').hidden=true;$('extraDelete').disabled=fresh;updateExtraPreview();renderExtraList()}
function safeMemberPhoto(path){return typeof path==='string'&&/^(?:covers\/)?[A-Za-z0-9_.-]+\.(?:jpg|jpeg|png|webp)$/i.test(path)?path:''}
function updateExtraPreview(){if(!extraSelected||module==='paper')return;const v=extraValues(),news=module==='news';renderInline($('extraPreviewTitle'),(news?v.title:v.en)||'영문 미리보기');renderInline($('extraPreviewKo'),v.ko||'한글 미리보기');$('extraPreviewDetails').textContent=news?([newsCategoryLabels[v.category],v.date+(v.endDate?'–'+v.endDate:'')].filter(Boolean).join(' · ')):(v.category==='alumni'?[memberLabels.alumni,...(v.history||[]).map(h=>h.date+' '+(historyRoles[h.role]||h.role)),v.destination]:[memberLabels[v.category],v.role,v.email,v.nation,v.grade]).filter(Boolean).join(' · ');const photo=extraRemoved?'':safeMemberPhoto(extraRecord()?.img);if(news){$('newsImageField').hidden=v.category!=='highlight';showImage('newsImage',extraImageData||safeCover(photo));$('newsPhotoInfo').textContent=extraImageData?'새 이미지 선택됨 (아직 저장되지 않음)':photo?'현재 이미지: '+photo:'이미지 없음';$('newsPhotoRemove').disabled=!photo&&!extraImageData;}showImage('extraImage',extraImageData||safeCover(photo));$('extraPhotoInfo').textContent=extraImageData?'새 사진 선택됨 (아직 저장되지 않음)':photo?'현재 사진: '+photo:'사진 없음';$('extraPhotoLink').hidden=!photo||!!extraImageData;if(photo)$('extraPhotoLink').href='https://anml21.github.io/'+photo;else $('extraPhotoLink').removeAttribute('href');$('extraDirty').textContent=extraDirty()?'저장되지 않은 변경사항':'';$('extraSave').disabled=extraSelected.index>=0&&!extraDirty()}
function validNewsDate(d){if(!/^\d{4}-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?$/.test(d))return false;if(d.length===7)return true;const date=new Date(d+'T00:00:00Z');return Number.isFinite(+date)&&date.toISOString().slice(0,10)===d}
async function readMemberPhoto(){const file=$('extraPhoto').files[0];if(!file||busy||module!=='members')return;setBusy(true);try{extraImageData=await optimizeUpload(file,'portrait');extraRemoved=false;notify('WebP 사진 준비 완료 · '+Math.ceil(imageByteLength(extraImageData)/1000)+'KB','success')}catch(e){notify(e.message,'error')}finally{setBusy(false);updateExtraPreview()}}
async function saveExtra(remove=false,preparation=null){const {prep,report}=savePreparationContext(preparation);if(remove&&!prep&&parkedAdminDrafts.size){notify('다른 메뉴에 작성 중인 변경사항을 먼저 저장 또는 취소한 뒤 삭제하세요.','error');return;}if(busy||!records||!extraSelected||module==='paper')return;const v=extraValues(),news=module==='news',old=extraRecord(),fresh=extraSelected.index<0;if(remove&&!old)return;if(!remove){if(news&&(!Object.hasOwn(newsCategoryLabels,v.category)||!v.title||!v.ko||((!/^\d{4}$/.test(v.date)&&!validNewsDate(v.date))||v.endDate&&(!validNewsDate(v.endDate)||v.endDate<v.date)||v.url&&!/^https?:\/\/[^\s]+$/i.test(v.url)))){report('날짜, 종료일, 한글·영문 소식 및 관련 기사 링크를 확인하세요.','error');return}if(!news&&((!v.en&&v.category!=='alumni')||!v.ko||!Object.hasOwn(memberLabels,v.category)||!Number.isInteger(Number(v.order))||Number(v.order)<1||(v.category==='student'&&!currentRoles.student.some(([role])=>role===v.role))||v.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)||(v.category==='alumni'&&(!v.history?.length||v.history.some(h=>!/^\d{4}\.(0[1-9]|1[0-2])$/.test(h.date)||!Object.hasOwn(historyRoles,h.role)))))){report('이름, 분류, 학위 과정, 순서, 이메일 및 졸업 이력(YYYY.MM)을 확인하세요.','error');return}}if(!prep&&!confirm(remove?'선택한 항목을 삭제할까요?':!news&&module==='members'&&v.category==='alumni'?'현재 구성원 목록에서 제외하고 졸업생 목록으로 이동할까요?':'이 변경사항을 공개 홈페이지에 반영할까요?'))return;if(!prep){publishBegin();publishJob.writing=true;setBusy(true);}report('GitHub에 저장 중…');let committed='',nextSelection=null;try{const latest=prep?prep.latest:await readLatest();assertAdminWriteScope(latest);const next=latest.data;let img=null;if(news){if(remove)next.news.splice(extraSelected.index,1);else{const entry={...(old||{}),...v,id:old?.id||old?.legacyId||crypto.randomUUID()};if(extraRemoved)delete entry.img;if(extraImageData&&v.category==='highlight'){entry.img='covers/thumb-news-'+crypto.randomUUID()+'.webp';img={path:entry.img,data:extraImageData}}if(fresh){next.news.unshift(entry);nextSelection={category:'',index:0}}else{next.news[extraSelected.index]=entry;nextSelection={category:'',index:extraSelected.index}}}}else{if(!next.members)throw Error('구성원 데이터가 없습니다.');if(!fresh)next.members[extraSelected.category].splice(extraSelected.index,1);if(!remove){const {category,order,en,ko,role,email,nation,grade}=v;const details=(old?.details||[]).filter(([k])=>!['E-mail','Nation','Grade'].includes(k));if(nation)details.push(['Nation',nation]);if(email)details.push(['E-mail',email]);if(grade)details.push(['Grade',grade]);let photo=extraRemoved?'':(old?.img||'');if(extraImageData){photo='covers/member-admin-'+crypto.randomUUID()+'.webp';img={path:photo,data:extraImageData}}const group=next.members[category];const index=category==='alumni'&&extraSelected.category!=='alumni'?0:Math.min(Number(order)-1,group.length);group.splice(index,0,{...(old||{}),en,ko,role,details,img:photo,...(category==='alumni'?{history:v.history,destination:v.destination}:{})});nextSelection={category,index}}}if(recordPreparedSave(prep,latest.data,img))return;committed=await commitData(next,latest,(remove?'Delete':fresh?'Add':'Update')+(news?' lab news':' lab member'),img);install(await readLatest());clearExtra();setBusy(false);if(!news&&nextSelection){const target=nextSelection.category==='alumni'?'alumni':'members';if(module!==target)setModule(target,true);else if(module==='members'&&$('extraFilter').value)$('extraFilter').value=nextSelection.category}extraChoose(nextSelection,true);report('저장 완료. GitHub Pages 배포 후 반영됩니다.','success',committed)}catch(e){report(committed?'커밋은 생성됐지만 재조회하지 못했습니다. 최신 데이터를 불러오세요. '+e.message:e.message,'error',committed)}finally{if(!prep)setBusy(false);updateExtraPreview()}}

const isBoard=k=>k==='gallery';
let boardSelected=null,boardBaseline=null,boardPhotos=[];
const boardFields={date:'boardDate',time:'boardTime',titleKo:'boardTitleKo',titleEn:'boardTitleEn',speaker:'boardSpeaker',affiliation:'boardAffiliation',venue:'boardVenue',descriptionKo:'boardDescriptionKo',descriptionEn:'boardDescriptionEn'};
const todaySeoul=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());

let weeklyDraft=[],weeklyBaseline=null,weeklyPeople=[];
const weeklySlots=['research1','research2','journal'];
function termOf(date){const y=Number(date.slice(0,4)),m=Number(date.slice(5,7));return m<3?(y-1)+'-fall':y+(m<9?'-spring':'-fall')}
function termLabel(term){const [y,t]=term.split('-');return y+'년 '+(t==='spring'?'봄학기':'가을학기')}
function dayISO(d){return d.toISOString().slice(0,10)}
function monday(d){return validNewsDate(d)&&d.length===10&&new Date(d+'T00:00:00Z').getUTCDay()===1}
function weeklyChanged(){return weeklyBaseline!==null&&JSON.stringify(weeklyDraft)!==weeklyBaseline}
function clearWeekly(){weeklyDraft=[];weeklyBaseline=null;weeklyPeople=[];$('weeklyRows').replaceChildren()}
function weeklyUpdate(){const dirty=weeklyChanged();$('weeklyDirty').textContent=dirty?'저장되지 않은 변경사항':'';$('weeklySave').disabled=busy||!dirty||weeklyDraft.some(duplicateWeeklyRow)||!!$('weeklyRows').querySelector('[aria-invalid="true"]');$('stats').textContent='전체 '+weeklyDraft.length+'주 · 휴회 '+weeklyDraft.filter(r=>r.status==='off').length+'주'}
function refreshWeeklyTerms(preferred){const select=$('weeklyTerm'),prev=preferred??select.value,terms=[...new Set(weeklyDraft.map(r=>termOf(r.date)))].sort().reverse();select.replaceChildren();const all=el('option','','전체 학기');all.value='';select.append(all);for(const t of terms){const op=el('option','',termLabel(t));op.value=t;select.append(op)}select.value=terms.includes(prev)?prev:''}
function weeklyName(p){return typeof p==='string'?p:p?.ko||p?.en||''}
function resolveWeeklyName(value){const v=value.trim();if(!v)return {ko:'',en:''};const key=weeklyNameKey(v),matches=weeklyPeople.filter(p=>[p.label,p.ko,p.en].some(n=>weeklyNameKey(n)===key));return matches.length===1?{ko:matches[0].ko||matches[0].en,en:matches[0].en||matches[0].ko}:null}

function weeklyNameKey(v){return String(v||'').normalize('NFKC').toLowerCase().replace(/[\s.\-‐‑–—·'’]+/g,'')}
function weeklyAliases(p){return [...new Set((typeof p==='string'?[p]:[p?.ko,p?.en]).map(weeklyNameKey).filter(Boolean))]}
function sameWeeklyPerson(a,b){const keys=weeklyAliases(a);return keys.length>0&&weeklyAliases(b).some(k=>keys.includes(k))}
function duplicateWeeklySlot(row,slot,person){return weeklySlots.find(k=>k!==slot&&sameWeeklyPerson(row[k],person))}
function duplicateWeeklyRow(row){return row.status!=='off'&&weeklySlots.some(k=>duplicateWeeklySlot(row,k,row[k]))}
function unregisteredWeeklySlot(row){return row.status!=='off'&&row.date>=todaySeoul()&&weeklySlots.find(k=>weeklyName(row[k])&&!weeklyPeople.some(p=>sameWeeklyPerson(p,row[k])))}

function loadWeekly(preferred){lastPreviewEdit=null;if(!records)return;weeklyDraft=JSON.parse(JSON.stringify(records.seminars)).sort((a,b)=>a.date.localeCompare(b.date));weeklyBaseline=JSON.stringify(weeklyDraft);weeklyPeople=['research-professor','postdoc','student','researcher'].flatMap(k=>records.members[k]||[]).filter(p=>p.ko||p.en).map(p=>({ko:p.ko||p.en,en:p.en||p.ko,label:p.ko&&p.en&&p.ko!==p.en?p.ko+' / '+p.en:p.ko||p.en}));const datalist=$('weeklyMembers');datalist.replaceChildren(...weeklyPeople.map(p=>{const o=el('option');o.value=p.label;return o}));const today=new Date(todaySeoul()+'T00:00:00Z');today.setUTCDate(today.getUTCDate()+(8-today.getUTCDay())%7);$('weeklyFrom').value=dayISO(today);const end=new Date(today);end.setUTCDate(end.getUTCDate()+49);$('weeklyTo').value=dayISO(end);const active=termOf(todaySeoul());refreshWeeklyTerms(preferred??'');renderWeekly()}

function blankWeekly(date){return {id:'weekly-'+date,date,research1:{ko:'',en:''},research2:{ko:'',en:''},journal:{ko:'',en:''},status:'scheduled'}}
function nextMonday(date){const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+7);return dayISO(d)}
function weeklyPayload(r){return Object.fromEntries(weeklySlots.map(k=>[k,r[k]||{ko:'',en:''}]))}
function hasWeeklyPayload(r){return weeklySlots.some(k=>!!weeklyName(r[k]))}
function changeWeeklyStatus(rows,date,status,today){
 const out=JSON.parse(JSON.stringify(rows)).sort((a,b)=>a.date.localeCompare(b.date)),row=out.find(r=>r.date===date);
 if(!row||row.status===status)return out;
 if(date<today){row.status=status;return out}
 const byDate=new Map(out.map(r=>[r.date,r])),future=out.filter(r=>r.date>=date&&r.status!=='off');
 const payloads=future.map(weeklyPayload);
 row.status=status;
 // All existing non-holiday dates from this week onward remain available;
 // a missing Monday is inserted if necessary to keep the weekly rotation.
 const end=out.at(-1).date;let i=0;
 for(let day=date;day<=end||i<payloads.length;day=nextMonday(day)){
  let target=byDate.get(day);
  if(target?.status==='off'){if(day===date)Object.assign(target,weeklyPayload(blankWeekly(day)));continue}
  if(!target&&i>=payloads.length)continue;
  if(!target){target=blankWeekly(day);target.autoExtended=true;byDate.set(day,target);out.push(target)}
  Object.assign(target,i<payloads.length?payloads[i++]:weeklyPayload(blankWeekly(day)));
 }
 // When a holiday is restored, discard only trailing automatically added
 // empty slots; never remove explicitly registered weeks.
 if(status==='scheduled'){
  out.sort((a,b)=>a.date.localeCompare(b.date));
  while(out.length){const tail=out.at(-1);if(tail.date<=date||tail.status==='off'||!tail.autoExtended||hasWeeklyPayload(tail))break;out.pop()}
 }
 return out.sort((a,b)=>a.date.localeCompare(b.date));
}
function setWeeklyStatus(r,status){
 if(busy||r.status===status)return;
 const past=r.date<todaySeoul();
 if(!confirm(past?'지난 일정의 상태만 변경할까요? 이미 지난 발표 순서는 이동하지 않습니다.':status==='off'?'휴회로 변경하고 이후 발표 순서를 한 주씩 순연할까요? 기존 휴회일은 건너뜁니다.':'휴회를 해제하고 이후 발표 순서를 앞당길까요?')){renderWeekly();return}
 weeklyDraft=changeWeeklyStatus(weeklyDraft,r.date,status,todaySeoul());refreshWeeklyTerms($('weeklyTerm').value);renderWeekly();
 notify(past?'지난 일정 상태 변경.':status==='off'?'발표 순서를 순연했습니다.':'휴회 해제 및 발표 순서 복원.','success');
}

function renderWeekly(){const body=$('weeklyRows'),term=$('weeklyTerm').value;body.replaceChildren();const rows=weeklyDraft.filter(r=>!term||termOf(r.date)===term);$('weeklyEmpty').hidden=!!rows.length;for(const r of rows){const tr=el('tr',r.status==='off'?'weekly-off':'');tr.dataset.previewEditTarget='seminars:'+r.date;tr.editorLocationRow=r;const td=el('td','weekly-date',r.date);tr.append(td);const inputs=[];for(const slot of weeklySlots){const cell=el('td',slot==='journal'?'weekly-journal-cell':'weekly-research-cell'),input=el('input');input.type='text';input.setAttribute('list','weeklyMembers');input.setAttribute('aria-label',r.date+' '+({research1:'연구발표 1',research2:'연구발표 2',journal:'논문소개'}[slot]));input.placeholder='발표자';input.value=weeklyName(r[slot]);input.disabled=r.status==='off';input.addEventListener('input',()=>{const candidate=resolveWeeklyName(input.value);if(!candidate){input.setCustomValidity('현재 구성원 목록에서 발표자를 선택하세요.');input.setAttribute('aria-invalid','true');weeklyUpdate();return}const duplicate=duplicateWeeklySlot(r,slot,candidate);if(duplicate){input.setCustomValidity('같은 주에 동일한 발표자를 중복 지정할 수 없습니다.');input.setAttribute('aria-invalid','true');weeklyUpdate();return}input.setCustomValidity('');input.removeAttribute('aria-invalid');r[slot]=candidate;weeklyUpdate()});input.addEventListener('change',()=>{const candidate=resolveWeeklyName(input.value);if(!candidate){notify('현재 구성원 목록에 없는 이름이거나 이름이 중복됩니다. 목록에서 선택하세요. 기존 값으로 복원합니다.','error')}else if(duplicateWeeklySlot(r,slot,candidate)){notify('같은 주에 동일한 발표자를 중복 지정할 수 없습니다. 기존 값으로 복원합니다.','error')}else{r[slot]=candidate}input.value=weeklyName(r[slot]);input.setCustomValidity('');input.removeAttribute('aria-invalid');weeklyUpdate()});inputs.push(input);cell.append(input);tr.append(cell)}const statusCell=el('td'),status=el('select');status.setAttribute('aria-label',r.date+' 상태');for(const [v,label] of [['scheduled','정상'],['off','휴회']]){const o=el('option','',label);o.value=v;status.append(o)}status.value=r.status==='off'?'off':'scheduled';status.addEventListener('change',()=>setWeeklyStatus(r,status.value));statusCell.append(status);const removeCell=el('td'),remove=el('button','','삭제');remove.type='button';remove.className='danger';remove.addEventListener('click',()=>{if(r.status==='off'){if(!confirm('이 주의 휴회 일정을 삭제할까요? 이미 이월된 발표 순서는 변경하지 않습니다.'))return}else if(hasWeeklyPayload(r)&&!confirm('이 주의 발표조를 삭제할까요? 이후 순서는 변경하지 않습니다.'))return;weeklyDraft=weeklyDraft.filter(x=>x!==r);refreshWeeklyTerms();renderWeekly()});removeCell.append(remove);tr.append(statusCell,removeCell);body.append(tr)}weeklyUpdate()}
function generateWeekly(){if(busy||!records)return;const from=$('weeklyFrom').value,to=$('weeklyTo').value;if(!validNewsDate(from)||!validNewsDate(to)||from.length!==10||to.length!==10||from>to){notify('시작일과 종료일을 확인하세요.','error');return}const first=new Date(from+'T00:00:00Z'),last=new Date(to+'T00:00:00Z');if(last-first>366*86400000){notify('한 번에 최대 1년 범위까지 생성할 수 있습니다.','error');return}const existing=new Set(weeklyDraft.map(r=>r.date));first.setUTCDate(first.getUTCDate()+(8-first.getUTCDay())%7);let n=0,lastTerm='';for(let day=first;day<=last;day.setUTCDate(day.getUTCDate()+7)){const date=dayISO(day);if(existing.has(date))continue;weeklyDraft.push(blankWeekly(date));lastTerm=termOf(date);n++}weeklyDraft.sort((a,b)=>a.date.localeCompare(b.date));refreshWeeklyTerms('');renderWeekly();notify(n?n+'주 일정 추가. 발표자를 지정한 뒤 저장하세요.':'추가할 월요일이 없습니다.',n?'success':'')}
async function saveWeekly(preparation=null){const {prep,report}=savePreparationContext(preparation);if(busy||module!=='seminars'||!weeklyChanged())return;if(weeklyDraft.some(r=>!monday(r.date))||new Set(weeklyDraft.map(r=>r.date)).size!==weeklyDraft.length){report('월요일 날짜 및 중복 여부를 확인하세요.','error');return}const duplicated=weeklyDraft.find(duplicateWeeklyRow);if(duplicated){report(duplicated.date+' · 한 주에 동일한 발표자를 중복 지정할 수 없습니다.','error');return}const invalid=weeklyDraft.find(unregisteredWeeklySlot);if(invalid){report(invalid.date+' · 현재 구성원에 등록되지 않은 발표자를 수정하세요.','error');return}if($('weeklyRows').querySelector('[aria-invalid="true"]')){report('발표자 입력값을 확인하세요.','error');return}if(!prep&&!confirm('변경된 세미나 일정표를 공개 홈페이지에 반영할까요?'))return;const preferred=$('weeklyTerm').value;if(!prep){publishBegin();publishJob.writing=true;setBusy(true);}let commit='';try{const latest=prep?prep.latest:await readLatest();assertAdminWriteScope(latest);const next=latest.data;next.seminars=JSON.parse(JSON.stringify(weeklyDraft));if(recordPreparedSave(prep,latest.data))return;commit=await commitData(next,latest,'Update weekly seminar schedule',null);install(await readLatest());setBusy(false);loadWeekly(preferred);report('세미나 일정 저장 완료.','success',commit)}catch(e){report(e.message,'error',commit)}finally{if(!prep)setBusy(false);weeklyUpdate()}}
$('weeklyGenerate').addEventListener('click',generateWeekly);$('weeklyTerm').addEventListener('change',renderWeekly);$('weeklyReset').addEventListener('click',()=>{if(discardOK())loadWeekly($('weeklyTerm').value)});$('weeklySave').addEventListener('click',saveWeekly);

const lectureCategories=[['undergraduate',1,'학부 · 1학기','Undergraduate · Semester 1'],['undergraduate',2,'학부 · 2학기','Undergraduate · Semester 2'],['graduate',1,'대학원 · 1학기','Graduate · Semester 1'],['graduate',2,'대학원 · 2학기','Graduate · Semester 2']];
let lectureDraft=[],lectureBaseline=null;
function lectureChanged(){return lectureBaseline!==null&&JSON.stringify(lectureDraft)!==lectureBaseline}
function validateLectures(rows){if(!Array.isArray(rows))throw Error('강의 데이터 형식이 올바르지 않습니다.');for(const r of rows){if(!r||!['undergraduate','graduate'].includes(r.level)||![1,2].includes(r.semester)||!['ko','en','code'].every(k=>typeof r[k]==='string')||(!r.ko.trim()&&!r.en.trim())||r.ko.length>300||r.en.length>300||r.code.length>60)throw Error('강의명, 과목코드 또는 학기 분류를 확인하세요.')}return rows}
function clearLectures(){lectureDraft=[];lectureBaseline=null;$('lectureGroups').replaceChildren()}
function loadLectures(){lastPreviewEdit=null;if(!records)return;lectureDraft=JSON.parse(JSON.stringify(records.professor.lectures||[]));lectureBaseline=JSON.stringify(lectureDraft);$('lectureGroups').replaceChildren();renderLectures()}
function lectureStatus(){if(module!=='lectures')return;$('lectureDirty').textContent=lectureChanged()?'저장되지 않은 변경사항':'';$('lectureSave').disabled=busy||!lectureChanged();$('stats').textContent='등록 강의 '+lectureDraft.length+'개'}
function lectureButton(label,action,disabled=false){const b=el('button','',label);b.type='button';b.disabled=disabled;b.addEventListener('click',()=>{if(!busy)action()});return b}
function renderLectures(){const root=$('lectureGroups'),opened=captureAccordionState(root);root.replaceChildren();for(const [level,semester,ko] of lectureCategories){const group=lectureDraft.filter(r=>r.level===level&&r.semester===semester),d=el('details','lecture-admin-group'),box=el('div','admin-accordion-body');d.dataset.level=level;d.append(adminAccordionSummary(ko+' ('+group.length+'개)'),box);bindVisualTarget(d,'lectures:group:'+level+':'+semester);if(!group.length)box.append(el('p','hint','등록된 강의 없음'));group.forEach((r,i)=>{const row=el('div','lecture-admin-row'),head=el('div','row'),buttons=el('div','row');row.dataset.editorLocation='강의 '+(i+1);row.editorLocationRow=r;head.append(el('strong','','강의 '+(i+1)),buttons);
 for(const [label,delta] of [['↑',-1],['↓',1]]){buttons.append(lectureButton(label,()=>{const a=lectureDraft.indexOf(r),b=lectureDraft.indexOf(group[i+delta]);[lectureDraft[a],lectureDraft[b]]=[lectureDraft[b],lectureDraft[a]];renderLectures()},i+delta<0||i+delta>=group.length))}
 buttons.append(lectureButton('삭제',()=>{lectureDraft.splice(lectureDraft.indexOf(r),1);renderLectures()}));row.append(head);
 for(const [k,label,max] of [['code','과목코드 (선택)',60],['ko','강의명 (한글)',300],['en','강의명 (영문)',300]]){const lab=el('label','',label),input=el('input');input.type='text';input.maxLength=max;input.value=r[k];input.addEventListener('input',()=>{r[k]=input.value;lectureStatus()});lab.append(input);row.append(lab)}bindAdminReorder(row,group,i,()=>{let next=0;lectureDraft=lectureDraft.map(item=>item.level===level&&item.semester===semester?group[next++]:item);renderLectures()});box.append(row)});
 box.append(lectureButton('+ 강의 추가',()=>{lectureDraft.push({level,semester,code:'',ko:'',en:''});renderLectures()}));root.append(d)}restoreAccordionState(root,opened);lectureStatus();syncEditorLocation()}
async function saveLectures(preparation=null){const {prep,report}=savePreparationContext(preparation);if(busy||module!=='lectures'||!lectureChanged())return;const draft=lectureDraft.map(r=>({...r,ko:r.ko.trim(),en:r.en.trim(),code:r.code.trim()}));try{validateLectures(draft)}catch(e){report(e.message,'error');return}if(!prep&&!confirm('변경된 강의 정보를 공개 홈페이지에 반영할까요?'))return;if(!prep){publishBegin();publishJob.writing=true;setBusy(true);}let commit='';try{const latest=prep?prep.latest:await readLatest();assertAdminWriteScope(latest);latest.data.professor.lectures=draft;if(recordPreparedSave(prep,latest.data))return;commit=await commitData(latest.data,latest,'Update annual lecture schedule',null);install(await readLatest());setBusy(false);loadLectures();report('강의 정보 저장 완료.','success',commit)}catch(e){report(commit?'커밋은 생성됐지만 재조회하지 못했습니다. 최신 데이터를 불러오세요. '+e.message:e.message,'error',commit)}finally{if(!prep)setBusy(false);lectureStatus()}}
$('lectureReset').addEventListener('click',()=>{if(!busy&&discardOK())loadLectures()});$('lectureSave').addEventListener('click',saveLectures);

let sitePageDraft=null,sitePageBaseline=null,sitePageImages=new Map(),siteFieldCounter=0;
function isSitePage(k){return ['introduction','research','facilities'].includes(k)}
function siteImageOK(s){return typeof s==='string'&&(!s||/^(?:covers\/)?[A-Za-z0-9_.-]+\.(?:png|jpe?g|webp)$/i.test(s))}
function validateSitePages(p){
 const validText=(o,keys)=>o&&keys.every(k=>typeof o[k]==='string'&&o[k].trim().length>0),validIntro=o=>validText(o,['en','ko','bodyEn','bodyKo']);
 if(!p||!validText(p.introduction?.lead,['en','ko'])||!Array.isArray(p.introduction.sections)||p.introduction.sections.some(r=>!validIntro(r)||(r.cards!==undefined&&(!Array.isArray(r.cards)||r.cards.some(c=>!validIntro(c))))))throw Error('연구실 소개의 한영 제목 및 본문을 확인하세요.');
 if(!validText(p.research?.overview,['en','ko'])||!Array.isArray(p.research.fields)||p.research.fields.some(r=>!validText(r,['en','ko','enText','koText'])||!siteImageOK(r.img)))throw Error('연구 분야의 한영 제목, 설명 및 이미지 경로를 확인하세요.');
 if(p.introduction.banner!==undefined&&(!siteImageOK(p.introduction.banner.img)||!['creditEn','creditKo'].every(k=>typeof (p.introduction.banner[k]??'')==='string')))throw Error('연구실 소개 배너의 이미지 및 출처를 확인하세요.');
 if(p.introduction.program!==undefined&&!validText(p.introduction.program,['name','period','en','ko','bodyEn','bodyKo']))throw Error('리더연구단 소개의 필수 문구를 확인하세요.');
 const leader=p.research.leader;if(leader!==undefined&&(!validText(leader.overview,['en','ko'])||!Array.isArray(leader.fields)||leader.fields.some(r=>!validText(r,['en','ko','enText','koText'])||!siteImageOK(r.img))))throw Error('리더연구과제의 한영 제목, 설명 및 이미지 경로를 확인하세요.');
 for(const row of [...p.research.fields,...(leader?.fields||[])]){if(row.overviewImg!==undefined&&!siteImageOK(row.overviewImg))throw Error('개요 전용 이미지 경로를 확인하세요.');if(row.detailSections!==undefined&&(!Array.isArray(row.detailSections)||row.detailSections.some(v=>!validIntro(v)||!Array.isArray(v.paperNums)||v.paperNums.some(n=>!Number.isSafeInteger(n)||n<1)||new Set(v.paperNums).size!==v.paperNums.length)))throw Error('연구 상세 소주제의 한영 제목·본문 및 논문 번호를 확인하세요.');}
 const ap=p.research.approach;if(ap!==undefined&&(!validText(ap,['en','ko'])||!['foundation','outcome','analysis'].every(k=>validText(ap[k],['en','ko']))||!Array.isArray(ap.strategies)||ap.strategies.length!==4||ap.strategies.some(x=>!validText(x,['en','ko']))||!Array.isArray(ap.applications)||ap.applications.length!==2||ap.applications.some(x=>!validText(x,['en','ko']))))throw Error('연구 체계의 한영 문구를 확인하세요.');
 const f=p.facilities;
 if(!f||!Array.isArray(f.equipment)||!Array.isArray(f.categories)||f.categories.length!==5||f.categories.some(c=>!validText(c,['en','ko'])||!Array.isArray(c.ids))||f.equipment.some(r=>!validText(r,['en','ko'])||!Number.isSafeInteger(r.id)||r.id<1||!Array.isArray(r.spec)||r.spec.some(x=>typeof x!=='string')||!siteImageOK(r.img)))throw Error('연구 시설의 장비명, 분류 및 사진 정보를 확인하세요.');
 const ids=f.equipment.map(r=>r.id),ordered=f.categories.flatMap(c=>c.ids);
 if(new Set(ids).size!==ids.length||ordered.length!==ids.length||new Set(ordered).size!==ordered.length||ordered.some(id=>!ids.includes(id)))throw Error('장비 분류 또는 번호가 중복되거나 누락되었습니다.');
 return p;
}
const labFrameworkCatalog=[['research.framework','상단 소제목','Research Framework','연구 체계'],['research.frameworkTitle','도식 제목','Materials Design, Applications & Mechanistic Understanding','소재 설계·응용·메커니즘 규명'],['research.frameworkDesign','상단 역할','MATERIALS DESIGN','소재 설계'],['research.frameworkAnalysis','하단 역할','MECHANISTIC UNDERSTANDING','메커니즘 규명']];
const researchOverviewCatalog=[['research.areas','주요 연구 분야 제목','Research Areas','주요 연구 분야'],['research.leaderThemes','주요 연구 주제 제목','Research Themes','주요 연구 주제']];
const researchContentLabelCatalog=[...labFrameworkCatalog,...researchOverviewCatalog];
function labFrameworkLabels(saved={}){return Object.fromEntries(researchContentLabelCatalog.map(([key,,en,ko])=>[key,{en:typeof saved?.[key]?.en==='string'&&saved[key].en.trim()?saved[key].en:en,ko:typeof saved?.[key]?.ko==='string'&&saved[key].ko.trim()?saved[key].ko:ko}]))}
const labFrameworkRoles=[['materials','Functional Nanomaterials','기능성 나노소재'],['storage','Energy Storage','에너지 저장 소재'],['photo','Photocatalysis','광촉매 소재'],['electro','Electrocatalysis','전기화학 촉매 소재'],['analysis','Advanced Characterization','첨단 소재 분석']];
function labFrameworkRows(){return labFrameworkRoles.map(([role,en,ko])=>({role,row:sitePageDraft.fields.find(f=>f.frameworkRole===role||(!f.frameworkRole&&(f.en===en||f.ko===ko)))}))}
function renderLabFrameworkAdmin(root){
 const x=siteDetails(root,'연구실 연구 체계 · 도식');bindVisualTarget(x.d,'research:general:framework');
 x.inner.append(el('p','hint','도식의 제목과 역할 문구를 편집합니다. 다섯 연구 분야 이름은 아래 연구 분야의 원본 제목과 자동 연동됩니다.'));
 const g=siteFields(x.inner);for(const [key,label] of labFrameworkCatalog){const row=sitePageDraft._frameworkLabels[key];for(const [lang,name] of [['ko','한글'],['en','영문']]){const input=siteInput(g,label+' ('+name+')',row[lang],v=>{row[lang]=v});input.dataset.adminRequired='1'}}
 const linked=el('section','home-feature-source');linked.append(el('h4','','연구 분야 이름 · 자동 연동'));x.inner.append(linked);
 for(const {role,row} of labFrameworkRows()){const line=el('div','home-config-row');if(!row){line.append(el('strong','','연결된 연구 분야 없음 · '+role));linked.append(line);continue}
 const label=el('strong','',''),update=()=>{label.textContent=plainInline(row.ko||row.en)+' / '+plainInline(row.en||row.ko)};update();linked.addEventListener('anml-refresh-framework',update);
 line.append(label,siteButton('연구 분야 제목 편집',()=>{const i=sitePageDraft.fields.indexOf(row),key='research:general:topic:'+(row.topicId||row.frameworkRole||'field-'+(i+1))+':list';const target=[...root.querySelectorAll('[data-visual-target]')].find(n=>n.dataset.visualTarget===key);if(target)openVisualAdminNode(target)}));linked.append(line)}
}
function sitePageChanged(){return sitePageBaseline!==null&&JSON.stringify(sitePageDraft)!==sitePageBaseline}
function clearSitePage(){lastPreviewEdit=null;$('researchEditorLocation').hidden=true;researchLocationTarget=null;sitePageDraft=null;sitePageBaseline=null;sitePageImages.clear();$('sitePageFields').replaceChildren();$('siteFacilityQuery').value='';$('siteFacilityCategory').replaceChildren()}
function loadSitePage(){lastPreviewEdit=null;if(!records)return;if(!records.professor.sitePages){notify('연구실 정보 데이터가 없습니다.','error');return}$('sitePageFields').replaceChildren();sitePageDraft=JSON.parse(JSON.stringify(records.professor.sitePages[module]));if(module==='research')sitePageDraft._frameworkLabels=labFrameworkLabels(records.professor.siteLabels);sitePageBaseline=JSON.stringify(sitePageDraft);sitePageImages.clear();$('sitePageHeading').textContent=moduleNames[module];$('sitePageHint').textContent=module==='introduction'?'한영 대표 문구, 소개 문단 및 하위 카드를 편집합니다.':module==='research'?'한영 요약·상세 설명, 상세 소주제 및 관련 논문, 연구 이미지와 출처를 편집합니다. 논문은 기존 논문 목록과 연결됩니다.':'장비명, 모델 및 사양, 사진, 분류를 편집합니다. 기존 5개 분류를 유지합니다.';$('siteFacilityTools').hidden=module!=='facilities';if(module==='facilities'){const sel=$('siteFacilityCategory');sel.replaceChildren();const all=el('option','','전체 분류');all.value='';sel.append(all);sitePageDraft.categories.forEach((c,i)=>{const o=el('option','',c.ko);o.value=String(i);sel.append(o)});$('siteFacilityQuery').value=''}renderSitePage()}
function sitePageStatus(){if(!isSitePage(module)||!sitePageDraft)return;$('sitePageDirty').textContent=sitePageChanged()?'저장되지 않은 변경사항':'';$('sitePageSave').disabled=busy||!sitePageChanged();$('stats').textContent=module==='introduction'?'소개 문단 '+sitePageDraft.sections.length+'개':module==='research'?'연구 분야 '+sitePageDraft.fields.length+'개':'장비 '+sitePageDraft.equipment.length+'개'}
function siteButton(label,fn,disabled=false){const b=el('button','',label);b.type='button';b.disabled=disabled;b.addEventListener('click',()=>{if(!busy)fn()});return b}
function siteFields(parent){const g=el('div','site-page-field-grid');if(!parent.closest('[data-admin-role="edit"],.admin-form-group,.pi-entry'))g.dataset.adminRole='edit';parent.append(g);return g}
function siteInput(g,label,value,set,area=false,full=false){const wrap=el('div',full?'full':'');const id='siteField-'+(++siteFieldCounter);const lab=el('label','',label);lab.htmlFor=id;const input=el(area?'textarea':'input');input.id=id;if(area)input.rows=5;else input.type='text';input.value=value??'';if(/^(제목|본문|소개|장비명|연구단 명칭|연구 기간|사업명|과제 주제|기반 전략|세부 전략|연구 목표|응용 분야|분석 전략)/.test(label)&&!label.includes('선택'))input.dataset.adminRequired='1';input.addEventListener('input',()=>{set(input.value);sitePageStatus()});wrap.append(lab,input);g.append(wrap);if(!/URL|파일 경로|연구 기간/.test(label))attachInlineEditor(input,area);return input}
function sitePair(parent,row,bodyEn,bodyKo){const g=siteFields(parent);siteInput(g,'제목 (한글)',row.ko,v=>row.ko=v);siteInput(g,'제목 (영문)',row.en,v=>row.en=v);if(bodyEn){siteInput(g,'본문 (한글)',row[bodyKo],v=>row[bodyKo]=v,true,true);siteInput(g,'본문 (영문)',row[bodyEn],v=>row[bodyEn]=v,true,true)}}
// Shared semantic panels: content editing, options, source and preview.
function adminRolePanel(parent,role,title,extraClass=''){
 const panel=el('section','admin-role-panel'+(extraClass?' '+extraClass:''));panel.dataset.adminRole=role;
 if(title)panel.append(el('h3','admin-role-heading',title));
 parent.append(panel);return panel;
}
function adminAccordionSummary(label){
 const summary=el('summary'),match=String(label).match(/^(.*?)\s*\((\d+\s*(?:개|건))\)$/);
 summary.append(el('span','admin-accordion-title',match?match[1]:label));
 if(match)summary.append(el('span','admin-accordion-count',match[2]));
 return summary
}
function accordionKey(d){
 const summary=d.querySelector(':scope > summary'),title=summary?.querySelector('.admin-accordion-title')?.textContent||summary?.textContent||'';
 const parent=d.parentElement?.closest('details');
 return (parent?accordionKey(parent)+' / ':'')+title.replace(/\s*\(\d+\s*(?:개|건)\)$/,'')
}
function captureAccordionState(root){return new Set([...root.querySelectorAll('details[open]')].map(accordionKey))}
function restoreAccordionState(root,opened){for(const d of root.querySelectorAll('details'))if(opened.has(accordionKey(d)))d.open=true}
function siteDetails(parent,label,open=false){const d=el('details');d.open=open;d.append(adminAccordionSummary(label));const inner=el('div','site-page-inner');d.append(inner);parent.append(d);return {d,inner}}
function siteOrder(parent,arr,index,redraw,remove){bindAdminReorder(parent.parentElement,arr,index,redraw);const row=el('div','site-page-entry-actions');for(const [label,delta] of [['↑',-1],['↓',1]])row.append(siteButton(label,()=>{[arr[index],arr[index+delta]]=[arr[index+delta],arr[index]];redraw()},index+delta<0||index+delta>=arr.length));row.append(siteButton('삭제',()=>{if(confirm('이 항목을 삭제할까요?')){if(remove)remove();else arr.splice(index,1);redraw()}}));parent.append(row)}
function siteNewIntro(){return {en:'',ko:'',bodyEn:'',bodyKo:''}}
function sitePhoto(parent,row,kind,onChanged=()=>{},options={}){
 const key=options.key||'img',heading=options.heading||'이미지',fallback=()=>options.fallbackKey?row[options.fallbackKey]||'':'';
 const box=el('div','site-page-photo'),preview=el('img','site-page-img'),link=el('a','','현재 이미지 열기 ↗'),file=el('input');preview.alt='이미지 미리보기';preview.loading='lazy';link.target='_blank';link.rel='noopener noreferrer';file.type='file';file.accept='image/*';file.setAttribute('aria-label','연구실 페이지 이미지 선택');
 const state=el('p','hint'),refresh=()=>{const selected=row[key]||'',path=selected||fallback(),pending=sitePageImages.get(path),safe=siteImageOK(path)&&path,src=pending?.data||(safe?path:'');preview.hidden=!src;if(src)preview.src=previewAsset(src);else preview.removeAttribute('src');link.hidden=!safe||!!pending;if(safe&&!pending)link.href=adminPublicOrigin()+'/'+path;state.textContent=options.fallbackKey?(selected?'개요 전용 이미지 사용 중':path?'상세 페이지 이미지 자동 사용 중':'표시할 이미지 없음'):(selected?'이미지 연결됨':'등록된 이미지 없음');};
 box.append(el('strong','',heading));
 if(options.photoGuide)box.append(el('p','hint',options.photoGuide));
 box.append(state,preview,link,el('p','hint',options.hint||'브라우저에서 읽을 수 있는 래스터 이미지 · 최대 15MB · WebP 자동 변환. 기존 파일은 삭제하지 않습니다.'),file,siteButton(options.fallbackKey?'개요 전용 이미지 해제 · 상세 이미지 사용':'이미지 제거',()=>{row[key]='';onChanged();file.value='';refresh();sitePageStatus()}));parent.append(box);refresh();box.addEventListener('anml-photo-refresh',refresh);
 file.addEventListener('change',async()=>{const f=file.files[0];if(!f||busy)return;setBusy(true);file.setAttribute('aria-busy','true');file.parentElement.querySelector('.site-photo-status')?.remove();const status=el('p','hint site-photo-status','WebP 변환 중… '+f.name);status.setAttribute('role','status');file.after(status);try{const data=await optimizeUpload(f,kind);const path='covers/'+kind+'-admin-'+crypto.randomUUID()+'.webp';sitePageImages.set(path,{path,data});row[key]=path;onChanged();refresh();status.textContent='WebP 준비 완료 · '+Math.ceil(imageByteLength(data)/1000)+'KB · 저장 버튼을 누르면 업로드됩니다.';notify('WebP 이미지 준비 완료 · '+Math.ceil(imageByteLength(data)/1000)+'KB','success')}catch(e){status.textContent='변환 실패: '+e.message;notify(e.message,'error')}finally{file.removeAttribute('aria-busy');file.value='';setBusy(false);sitePageStatus()}});
}
function researchTopicKey(tab,row,i){return 'research:'+tab+':topic:'+(row.topicId||row.frameworkRole||'field-'+(i+1))}
function researchLinkedTitle(row,i){return String(i+1).padStart(2,'0')+' · '+(plainInline(row.ko||row.en||'').trim()||'신규 연구 분야')}
function refreshResearchTopicLinks(root,row,i,tab){
 const key=researchTopicKey(tab,row,i);
 for(const d of root.querySelectorAll('details[data-visual-target]'))if(d.dataset.visualTarget===key||d.dataset.visualTarget===key+':list'){const h=d.querySelector(':scope > summary > .admin-accordion-title');if(h)h.textContent=researchLinkedTitle(row,i)}
 const linked=[...root.querySelectorAll('[data-research-linked-title]')].find(n=>n.dataset.researchLinkedTitle===key);if(linked)linked.textContent=(plainInline(row.ko||row.en||'').trim()||'제목 미입력')+' / '+(plainInline(row.en||row.ko||'').trim()||'제목 미입력');
 root.querySelector('.home-feature-source')?.dispatchEvent(new Event('anml-refresh-framework'));scheduleResearchLocation()
}
function renderResearchOverviewList(root,arr,tab,openRow){
 const group=siteDetails(root,tab==='leader'?'주요 연구 주제 · 개요 목록':'주요 연구 분야 · 개요 목록');
 bindVisualTarget(group.d,'research:'+tab+':overview-list');
 group.inner.append(el('p','hint','목록 카드의 제목·요약·이미지 및 표시 순서를 관리합니다. 제목은 메뉴, 도식, 상세 페이지에 함께 반영됩니다.'));
 const labelKey=tab==='leader'?'research.leaderThemes':'research.areas',label=sitePageDraft._frameworkLabels[labelKey],g=siteFields(group.inner);
 for(const [lang,name] of [['ko','한글'],['en','영문']])siteInput(g,'제목 · 목록 섹션 ('+name+')',label[lang],v=>label[lang]=v);
 for(const [i,r] of arr.entries()){
  const key=researchTopicKey(tab,r,i),x=siteDetails(group.inner,researchLinkedTitle(r,i),false);x.d.researchRow=r;x.d.dataset.researchTopic=String(i+1).padStart(2,'0');bindVisualTarget(x.d,key+':list');siteOrder(x.inner,arr,i,()=>renderSitePage());
  const fields=siteFields(x.inner);
  for(const [lang,name] of [['ko','한글'],['en','영문']])siteInput(fields,'제목 ('+name+')',r[lang],v=>{if(tab==='general'&&!r.frameworkRole){const role=labFrameworkRoles.find(([,en,ko])=>r.en===en||r.ko===ko);if(role)r.frameworkRole=role[0]}r[lang]=v;refreshResearchTopicLinks(root,r,i,tab)});
  siteInput(fields,'목록 요약 (한글)',r.summaryKo,v=>r.summaryKo=v,true,true);siteInput(fields,'목록 요약 (영문)',r.summaryEn,v=>r.summaryEn=v,true,true);
  sitePhoto(x.inner,r,'research',()=>{},{key:'overviewImg',heading:'개요 전용 이미지 (선택)',fallbackKey:tab==='leader'?'':'img',hint:'개요 목록 전용 · 5:4 또는 4:3의 단순한 모식도 권장 · WebP 자동 변환. '+(tab==='leader'?'미등록 시 이미지 없이 표시합니다. 상세 이미지는 유지됩니다.':'미등록 시 상세 이미지 사용.')});x.inner.lastElementChild.dataset.researchOverviewImage=key;
  x.inner.append(siteButton('상세 페이지 편집 ↗',()=>{const target=[...root.querySelectorAll('[data-visual-target]')].find(n=>n.dataset.visualTarget===key);if(target)openVisualAdminNode(target)}));
 }
 group.inner.append(siteButton('+ 연구 분야 추가',()=>{const r={ko:'',en:'',koText:'',enText:'',img:'',topicId:crypto.randomUUID(),summaryKo:'',summaryEn:'',paperNums:[]};arr.push(r);renderSitePage(r);const key=researchTopicKey(tab,r,arr.length-1)+':list';const target=[...root.querySelectorAll('[data-visual-target]')].find(n=>n.dataset.visualTarget===key);if(target)openVisualAdminNode(target)}));
}
function renderSitePage(openRow=null,openCard=null){
 if(!sitePageDraft)return;const root=$('sitePageFields'),opened=captureAccordionState(root);root.replaceChildren();siteFieldCounter=0;
 if(module==='introduction'){const lead=siteDetails(root,'대표 소개 문구');bindVisualTarget(lead.d,'introduction:lead');sitePair(lead.inner,sitePageDraft.lead);const bannerBlock=siteDetails(root,'소속 기관 사진 배너');bindVisualTarget(bannerBlock.d,'introduction:banner');const banner=sitePageDraft.banner||{img:'',creditEn:'',creditKo:''};sitePhoto(bannerBlock.inner,banner,'facility',()=>{sitePageDraft.banner=banner},{photoGuide:'권장 비율은 5:2 가로형(예시 2,000 × 800px)입니다. 화면 폭에 따라 사진의 위아래나 양옆이 잘릴 수 있습니다. 건물 등 중요한 부분을 중앙에 두고 저장 전 PC와 모바일 미리보기에서 확인하세요.'});const bg=siteFields(bannerBlock.inner);siteInput(bg,'사진 출처 (한글)',banner.creditKo,v=>{banner.creditKo=v;sitePageDraft.banner=banner},false,true);siteInput(bg,'사진 출처 (영문)',banner.creditEn,v=>{banner.creditEn=v;sitePageDraft.banner=banner},false,true);if(sitePageDraft.program){const p=sitePageDraft.program,x=siteDetails(root,'리더연구단 소개'),g=siteFields(x.inner);bindVisualTarget(x.d,'introduction:program');siteInput(g,'연구단 명칭 (영문 공통)',p.name,v=>p.name=v,false,true);siteInput(g,'연구 기간',p.period,v=>p.period=v);siteInput(g,'사업명 (한글)',p.ko,v=>p.ko=v);siteInput(g,'사업명 (영문)',p.en,v=>p.en=v);siteInput(g,'과제 주제 (한글)',p.bodyKo,v=>p.bodyKo=v,true,true);siteInput(g,'과제 주제 (영문)',p.bodyEn,v=>p.bodyEn=v,true,true)}const arr=sitePageDraft.sections;arr.forEach((r,i)=>{const x=siteDetails(root,String(i+1).padStart(2,'0')+' · '+(r.ko||r.en||'신규 문단'),openRow===r);x.d.editorLocationRow=r;bindVisualTarget(x.d,'introduction:section:'+i);siteOrder(x.inner,arr,i,()=>renderSitePage(r));sitePair(x.inner,r,'bodyEn','bodyKo');const cards=r.cards||[];x.inner.append(el('h3','site-page-subhead','하위 설명 카드'));cards.forEach((c,j)=>{const child=siteDetails(x.inner,(j+1)+' · '+(c.ko||c.en||'신규 카드'),openCard===c);child.d.editorLocationRow=c;bindVisualTarget(child.d,'introduction:section:'+i+':card:'+j);siteOrder(child.inner,cards,j,()=>renderSitePage(r,c));sitePair(child.inner,c,'bodyEn','bodyKo')});x.inner.append(siteButton('+ 하위 카드 추가',()=>{if(!r.cards)r.cards=[];const c=siteNewIntro();r.cards.push(c);renderSitePage(r,c)}))});root.append(siteButton('+ 소개 문단 추가',()=>{const r=siteNewIntro();arr.push(r);renderSitePage(r)}))}
 else if(module==='research'){
 const heading=label=>{const h=el('h3','site-page-subhead',label);h.dataset.researchGroup=label.replace(/ 탭$/,'');root.append(h)};
 const overview=(parent,data,label)=>{const x=siteDetails(parent,label);bindVisualTarget(x.d,'research:'+(data===sitePageDraft.leader?.overview?'leader':'general')+':overview');const g=siteFields(x.inner);siteInput(g,'소개 (한글)',data.ko,v=>data.ko=v,true,true);siteInput(g,'소개 (영문)',data.en,v=>data.en=v,true,true)};
 const fields=(parent,arr,label)=>{const tab=arr===sitePageDraft.leader?.fields?'leader':'general',group=siteDetails(parent,'상세 페이지 편집 · '+(tab==='leader'?'리더연구과제':'연구실 연구 분야'),!!openRow&&arr.includes(openRow));group.inner.append(el('p','hint','상세 본문, 소주제, 관련 논문, 상세 이미지를 편집합니다. 공통 제목과 목록 요약은 위 개요 목록에서 관리합니다.'));arr.forEach((r,i)=>{const x=siteDetails(group.inner,researchLinkedTitle(r,i),openRow===r);x.d.dataset.researchTopic=String(i+1).padStart(2,'0');x.d.researchRow=r;const visualKey=researchTopicKey(tab,r,i);bindVisualTarget(x.d,visualKey);const linked=el('section','home-feature-source');linked.append(el('h4','','공통 제목 · 개요 목록 연동'));const title=el('p','', (plainInline(r.ko||r.en||'').trim()||'제목 미입력')+' / '+(plainInline(r.en||r.ko||'').trim()||'제목 미입력'));title.dataset.researchLinkedTitle=visualKey;linked.append(title,siteButton('개요 목록 제목 편집 ↗',()=>{const target=[...root.querySelectorAll('[data-visual-target]')].find(n=>n.dataset.visualTarget===visualKey+':list');if(target)openVisualAdminNode(target)}));x.inner.append(linked);const detailFields=siteFields(x.inner);siteInput(detailFields,'본문 (한글)',r.koText,v=>r.koText=v,true,true);siteInput(detailFields,'본문 (영문)',r.enText,v=>r.enText=v,true,true);const available=(records.publications||[]).filter(p=>['published','in press'].includes(p.status));function paperPicker(parent,row,label){const panel=adminRolePanel(parent,'options',label);const pubArea=el('div');panel.append(pubArea);function drawPapers(){pubArea.replaceChildren();const ids=Array.isArray(row.paperNums)?row.paperNums:[];for(const n of ids){const p=available.find(p=>p.num===n),line=el('div','maintenance-action');line.append(el('span','',p?('#'+p.num+' · '+p.title+' · '+p.journal+' ('+p.year+')'):'#'+n+' · 논문 목록에서 찾을 수 없음'),siteButton('제거',()=>{row.paperNums=ids.filter(v=>v!==n);drawPapers();sitePageStatus()}));pubArea.append(line)}const search=el('input');search.type='search';search.placeholder='논문 제목·번호·저널 검색';const choices=el('select');const add=siteButton('논문 추가',()=>{const n=Number(choices.value);if(!available.some(p=>p.num===n)||ids.includes(n))return;row.paperNums=[...ids,n];drawPapers();sitePageStatus()});function filter(){const q=search.value.trim().toLowerCase();choices.replaceChildren();const matches=available.filter(p=>!ids.includes(p.num)&&[p.num,p.title,p.journal,p.year].join(' ').toLowerCase().includes(q)).sort((a,b)=>b.num-a.num).slice(0,80);for(const p of matches){const o=el('option','','#'+p.num+' · '+p.title+' ('+p.year+')');o.value=String(p.num);choices.append(o)}add.disabled=!matches.length}search.addEventListener('input',filter);pubArea.append(search,choices,add,el('p','hint','제목·저널·권·페이지·연도·원문 링크는 논문 목록에서 자동으로 가져옵니다.'));filter()}drawPapers()}const parts=Array.isArray(r.detailSections)?r.detailSections:[];x.inner.append(el('h3','site-page-subhead','상세 소개 소주제'));for(const [j,v] of parts.entries()){const detail=siteDetails(x.inner,String(i+1).padStart(2,'0')+'-'+String(j+1).padStart(2,'0')+' · '+(v.ko||v.en||'신규 소주제'),openCard===v);detail.d.dataset.researchSubtopic=String(i+1).padStart(2,'0')+'-'+String(j+1).padStart(2,'0');detail.d.researchRow=v;bindVisualTarget(detail.d,visualKey+':sub:'+j);siteOrder(detail.inner,parts,j,()=>renderSitePage(r,v));sitePair(detail.inner,v,'bodyEn','bodyKo');paperPicker(detail.inner,v,'이 소주제의 관련 논문')}x.inner.append(siteButton('+ 상세 소주제 추가',()=>{if(!Array.isArray(r.detailSections))r.detailSections=[];const v={en:'',ko:'',bodyEn:'',bodyKo:'',paperNums:[]};r.detailSections.push(v);renderSitePage(r,v)}));paperPicker(x.inner,r,parts.length?'추가 대표 논문 (선택)':'대표 논문');const imageGroup=el('section','admin-form-group');imageGroup.append(el('h3','','상세 페이지 이미지 설정'));x.inner.append(imageGroup);
 const updateOverview=()=>{const photo=[...root.querySelectorAll('[data-research-overview-image]')].find(n=>n.dataset.researchOverviewImage===visualKey);photo?.dispatchEvent(new Event('anml-photo-refresh'))};
 sitePhoto(imageGroup,r,'research',updateOverview,{heading:'상세 페이지 이미지'});
 const credits=siteFields(x.inner);siteInput(credits,'상세 이미지 출처 (한글, 선택)',r.figureCreditKo,v=>r.figureCreditKo=v,false,true);siteInput(credits,'상세 이미지 출처 (영문, 선택)',r.figureCreditEn,v=>r.figureCreditEn=v,false,true)})};
 heading('연구실 연구 분야 탭');overview(root,sitePageDraft.overview,'연구실 연구 분야 소개 문구');renderLabFrameworkAdmin(root);renderResearchOverviewList(root,sitePageDraft.fields,'general',openRow);fields(root,sitePageDraft.fields,'연구 분야');
 if(sitePageDraft.leader){heading('리더연구과제 탭');overview(root,sitePageDraft.leader.overview,'리더연구과제 소개 문구');
 if(sitePageDraft.approach){const p=sitePageDraft.approach,x=siteDetails(root,'리더연구과제 연구 체계');bindVisualTarget(x.d,'research:leader:framework');sitePair(x.inner,p);for(const [label,row] of [['기반 전략',p.foundation],...p.strategies.map((v,i)=>['세부 전략 '+(i+1),v]),['연구 목표',p.outcome],...p.applications.map((v,i)=>['응용 분야 '+(i+1),v]),['분석 전략',p.analysis]]){const g=siteFields(x.inner);siteInput(g,label+' (한글)',row.ko,v=>row.ko=v);siteInput(g,label+' (영문)',row.en,v=>row.en=v)}}
 renderResearchOverviewList(root,sitePageDraft.leader.fields,'leader',openRow);fields(root,sitePageDraft.leader.fields,'리더과제 연구 분야')}

 }
 else if(module==='facilities'){const f=sitePageDraft,q=normalize($('siteFacilityQuery').value),selected=$('siteFacilityCategory').value;let shown=0;for(const [i,c] of f.categories.entries()){if(selected!==''&&Number(selected)!==i)continue;const category=siteDetails(root,c.ko+' ('+c.ids.length+'개)'),group=category.inner;category.d.classList.add('site-facility-group');bindVisualTarget(category.d,'facilities:category:'+i);for(const [j,id] of c.ids.entries()){const r=f.equipment.find(e=>e.id===id);if(!r||(q&&!normalize([r.ko,r.en,...r.spec].join(' ')).includes(q)&&r!==openRow))continue;shown++;if(r===openRow)category.d.open=true;const x=siteDetails(group,(r.ko||r.en||'신규 장비')+(r.spec.length?' · '+r.spec[0]:''),r===openRow);x.d.editorLocationRow=r;bindVisualTarget(x.d,'facilities:item:'+r.id);siteOrder(x.inner,c.ids,j,()=>renderSitePage(r),()=>{c.ids.splice(j,1);f.equipment.splice(f.equipment.indexOf(r),1)});const g=siteFields(x.inner);siteInput(g,'장비명 (한글)',r.ko,v=>r.ko=v);siteInput(g,'장비명 (영문)',r.en,v=>r.en=v);siteInput(g,'모델 및 사양 (한 줄에 한 항목)',r.spec.join('\n'),v=>r.spec=v.split(/\r?\n/),true,true);const wrap=el('div','full'),lab=el('label','','장비 분류'),sel=el('select');lab.append(sel);f.categories.forEach((cat,k)=>{const op=el('option','',cat.ko);op.value=String(k);sel.append(op)});sel.value=String(i);sel.addEventListener('change',()=>{c.ids.splice(c.ids.indexOf(id),1);f.categories[Number(sel.value)].ids.push(id);$('siteFacilityCategory').value=sel.value;renderSitePage(r)});wrap.append(lab);g.append(wrap);sitePhoto(x.inner,r,'facility')}}if(!shown)root.append(el('p','hint','표시할 장비가 없습니다.'))}
 restoreAccordionState(root,opened);sitePageStatus();syncEditorLocation()
}
let researchLocationTarget=null,researchLocationFrame=0;
const editorLocationRoots={research:'sitePageFields',introduction:'sitePageFields',facilities:'sitePageFields',labels:'labelsFields',home:'homeFields',professor:'piSections',lectures:'lectureGroups'};
const recordLocationRoots={paper:['paperLayout','editor'],archive:['archiveLayout','archiveEditor'],news:['extraLayout','extraEditor'],members:['extraLayout','extraEditor'],alumni:['extraLayout','extraEditor'],gallery:['boardLayout','boardEditor'],seminars:['weeklyLayout','weeklyRows']};
function recordLocation(){
 const nodes=recordLocationRoots[module];if(!nodes)return null;
 const root=$(nodes[0]),editor=$(nodes[1]);
 const ready=editor&&!editor.hidden&&!editor.closest('[hidden]');
 const val=id=>$(id)?.value?.trim()||'';
 let current='편집할 항목을 선택하세요',target=root,key='';
 const parent=({paper:'연구 실적 / 논문',archive:'연구 실적 / '+archiveNames[archiveKind],members:'구성원 / '+(memberLabels[selectedMemberPublicCategory()]||'현재 구성원'),alumni:'구성원 / 졸업생',gallery:'게시판 / 갤러리',news:'게시판 / 공지 및 소식',seminars:'게시판 / 세미나 일정'})[module];
 if(module==='seminars'){
  target=editor;
  current=($('weeklyTerm').selectedOptions[0]?.textContent||'전체 학기')+' 일정';
 }else if(ready){
  target=editor;
  if(module==='paper'){current=(selected==='new'?'신규 논문':'논문 #'+selected)+' · '+(titleEditor.textContent.trim()||'제목 미입력');if(typeof selected==='number')key='paper:'+selected}
  else if(module==='archive')current=(archiveId===null?'신규 '+archiveNames[archiveKind]:archiveNames[archiveKind]+' #'+archiveDraft?.num)+' · '+(archiveDraft?.title||'제목 미입력');
  else if(module==='gallery')current=(boardSelected==='new'?'신규 앨범':'앨범')+' · '+(val('boardTitleKo')||val('boardTitleEn')||'제목 미입력');
  else if(module==='news')current=(extraSelected?.index<0?'신규 소식':'소식')+' · '+(val('newsKo')||val('newsEn')||'제목 미입력');
  else current=(extraSelected?.index<0?'신규 구성원':memberLabels[val('memberCategory')]||'구성원')+' · '+(val('memberKo')||val('memberEn')||'이름 미입력');
 }
 const title=module==='archive'?archiveNames[archiveKind]:module==='members'?(memberLabels[selectedMemberPublicCategory()]||'현재 구성원'):module==='news'?(newsCategoryLabels[val('newsCategory')]||'공지 및 소식'):module==='seminars'?current:({paper:'논문',alumni:'졸업생',gallery:'갤러리'})[module]||moduleNames[module];
 return {root,target,parent,current:title,key,detail:module==='seminars'||!ready?'':current};
}
function locationVisualKey(node){
 if(!node?.isConnected||node.closest('[hidden]'))return '';
 const key=node.closest('[data-visual-target]')?.dataset.visualTarget||'';
 return key.startsWith(module+':')?key:'';
}
function locationPublicURL(key=''){
 const u=new URL(actualPublicRoute()),url=new URL(u.pathname+u.search+u.hash,'https://anml21.github.io');
 const p=key.split(':');
 if(p[0]==='professor'){const n={education:1,career:2,awards:3,interests:4,stats:5,personal:6}[p[1]];if(n)url.hash='professor-section-'+n;else if(p[1]==='summary')url.hash=p[2]!==undefined?'professor-summary-'+(Number(p[2])+1):'professor-summary';}
 if(p[0]==='lectures'&&p[1]==='group')url.hash='lecture-'+p[2]+'-'+p[3];
 if(p[0]==='facilities'&&p[1]==='category')url.hash='facility-category-'+(Number(p[2])+1);
 if(p[0]==='facilities'&&p[1]==='item')url.hash='facility-item-'+p[2];
 return url.href;
}
let contextVisualKey='',contextJumpTarget=null,pointerJumpTarget=null;
function renderEditContext(parent,current,target,key='',detail=''){
 $('researchLocationParent').textContent=parent;$('researchLocationCurrent').textContent=current;$('researchLocationCurrent').title=current;
 researchLocationTarget=target;contextVisualKey=key;contextJumpTarget=target;
 const jump=$('researchLocationJump'),section=target?.tagName==='DETAILS';
 const jumpLabel=section?'분류 처음으로 ↑':'편집 처음으로 ↑';jump.querySelector('.admin-wide-label').textContent=jumpLabel;jump.setAttribute('aria-label',jumpLabel);
 jump.title=section?'현재 대분류 탭의 시작으로 이동':'현재 편집 영역의 시작으로 이동';
 const scope=$('researchLocationScope');
 scope.textContent=detail?'편집 항목: '+detail:key?'현재 배포된 내용 기준':'공개 목록/페이지 기준 · 미저장 내용 제외';
 scope.title=scope.textContent;
 $('researchLocationJump').disabled=!contextJumpTarget?.isConnected;
 $('researchLocationVisual').hidden=!key||busy;$('researchLocationVisual').disabled=busy;
 $('researchLocationPublic').href=locationPublicURL(key);
 refreshPublicLink();
}
function syncEditorLocation(){
 const bar=$('researchEditorLocation'),root=$(editorLocationRoots[module])||$(recordLocationRoots[module]?.[0]);
 if(!root){bar.hidden=true;researchLocationTarget=null;contextVisualKey='';contextJumpTarget=null;pointerJumpTarget=null;return}
 if(bar.parentElement!==root.parentElement||bar.nextElementSibling!==root)root.parentElement.insertBefore(bar,root);
 bar.hidden=false;scheduleResearchLocation();
}
function scheduleResearchLocation(){
 if(researchLocationFrame)return;
 researchLocationFrame=requestAnimationFrame(()=>{researchLocationFrame=0;updateResearchLocation()});
}
function primaryEditorSections(root){
 return Array.from(root.children).filter(node=>node.tagName==='DETAILS'&&!node.hidden&&node.getBoundingClientRect().height>0);
}
function primaryEditorTitle(node){
 return node.querySelector(':scope > summary > .admin-accordion-title')?.textContent?.trim()||node.querySelector(':scope > summary')?.textContent?.trim()||'편집 분류';
}
function primaryEditorSectionAt(root,line){
 const sections=primaryEditorSections(root);
 if(!sections.length)return null;
 const active=document.activeElement;
 const covering=sections.filter(node=>{const r=node.getBoundingClientRect();return r.top<=line&&r.bottom>=line});
 // Only when parallel top-level sections share the same vertical span (lectures)
 // prefer the active column, then the previous column. Never descend into rows.
 if(covering.length)return covering.find(n=>n.contains(active))||covering.find(n=>n===researchLocationTarget)||covering[0];
 // Keep the previous primary section across gaps; at the top use the first.
 const preceding=sections.filter(n=>n.getBoundingClientRect().top<=line);
 return preceding.length?preceding.reduce((best,n)=>n.getBoundingClientRect().top>best.getBoundingClientRect().top?n:best):sections[0];
}
function updateResearchLocation(){
 const bar=$('researchEditorLocation'),root=$(editorLocationRoots[module]),record=recordLocation();
 if(bar.hidden||$('workspace').hidden){researchLocationTarget=null;contextVisualKey='';contextJumpTarget=null;pointerJumpTarget=null;return}
 if(record){renderEditContext(record.parent,record.current,record.target,record.key,record.detail);return}
 if(!root){researchLocationTarget=null;contextVisualKey='';contextJumpTarget=null;pointerJumpTarget=null;return}
 const line=Math.max(bar.getBoundingClientRect().bottom+12,0);
 const section=primaryEditorSectionAt(root,line);
 let parent=moduleNames[module];
 if(module==='research'&&section){
  for(let n=section.previousElementSibling;n;n=n.previousElementSibling)if(n.dataset.researchGroup){parent+=' / '+n.dataset.researchGroup;break}
 }
 renderEditContext(parent,section?primaryEditorTitle(section):moduleNames[module],section||root,locationVisualKey(section));
}
function scrollToAdminItem(target){
 if(!target?.isConnected)return;
 const bar=$('researchEditorLocation'),hasBar=!bar.hidden&&bar.getBoundingClientRect().height>0;
 const stickyTop=hasBar?Math.max(0,parseFloat(getComputedStyle(bar).top)||0):0;
 const offset=hasBar?stickyTop+bar.getBoundingClientRect().height+10:18;
 window.scrollTo({top:Math.max(0,window.scrollY+target.getBoundingClientRect().top-offset),behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
// Capture the destination before clicking moves focus out of the edited row.
$('researchLocationJump').addEventListener('pointerdown',()=>{pointerJumpTarget=contextJumpTarget});
$('researchLocationJump').addEventListener('pointercancel',()=>{pointerJumpTarget=null});
$('researchLocationJump').addEventListener('click',event=>{
 const target=event.detail>0&&pointerJumpTarget?.isConnected?pointerJumpTarget:contextJumpTarget;
 pointerJumpTarget=null;
 if(target?.isConnected&&!target.closest('[hidden]'))scrollToAdminItem(target);
});
$('researchLocationVisual').addEventListener('click',()=>{if(contextVisualKey&&!busy)openVisualEditor(contextVisualKey,false)});
window.addEventListener('scroll',scheduleResearchLocation,{passive:true});
window.addEventListener('resize',scheduleResearchLocation,{passive:true});
$('workspace').addEventListener('toggle',scheduleResearchLocation,true);
$('workspace').addEventListener('input',scheduleResearchLocation);
$('workspace').addEventListener('focusin',scheduleResearchLocation);
if(typeof window.ResizeObserver==='function'){try{const observer=new ResizeObserver(scheduleResearchLocation);for(const id of new Set(Object.values(editorLocationRoots)))observer.observe($(id))}catch{}}
function addSiteFacility(){if(module!=='facilities'||busy||!sitePageDraft)return;const f=sitePageDraft,category=Number($('siteFacilityCategory').value||0),r={id:Math.max(0,...f.equipment.map(x=>x.id))+1,ko:'',en:'',spec:[],img:''};f.equipment.push(r);f.categories[category].ids.push(r.id);$('siteFacilityQuery').value='';$('siteFacilityCategory').value=String(category);renderSitePage(r)}
async function saveSitePage(preparation=null){const {prep,report}=savePreparationContext(preparation);if(busy||!isSitePage(module)||!sitePageChanged())return;const key=module,draft=JSON.parse(JSON.stringify(sitePageDraft)),frameworkLabels=key==='research'?draft._frameworkLabels:null;delete draft._frameworkLabels;if(key==='facilities')for(const r of draft.equipment)r.spec=r.spec.map(x=>x.trim()).filter(Boolean);const all={...records.professor.sitePages,[key]:draft};try{validateSitePages(all);if(frameworkLabels)for(const v of Object.values(frameworkLabels))for(const lang of ['ko','en']){v[lang]=String(v[lang]||'').trim();if(!plainInline(v[lang]).trim()||plainInline(v[lang]).length>240)throw Error('연구 체계의 한영 문구를 확인하세요. (1~240자)')}}catch(e){report(e.message,'error');return}if(!prep&&!confirm('변경 내용을 공개 홈페이지에 반영할까요?'))return;const used=new Set(key==='research'?[...draft.fields,...(draft.leader?.fields||[])].flatMap(r=>[r.img,r.overviewImg]):key==='facilities'?draft.equipment.map(r=>r.img):key==='introduction'?[draft.banner?.img]:[]);const images=[...sitePageImages.values()].filter(img=>used.has(img.path));if(!prep){publishBegin();publishJob.writing=true;setBusy(true);}let commit='';try{const latest=prep?prep.latest:await readLatest();assertAdminWriteScope(latest);latest.data.professor.sitePages[key]=draft;if(frameworkLabels){const original=JSON.parse(sitePageBaseline)._frameworkLabels||{};latest.data.professor.siteLabels={...latest.data.professor.siteLabels};for(const [k,v] of Object.entries(frameworkLabels))if(JSON.stringify(v)!==JSON.stringify(original[k]))latest.data.professor.siteLabels[k]=v}if(recordPreparedSave(prep,latest.data,images))return;commit=await commitData(latest.data,latest,'Update '+key+' page content',images);install(await readLatest());setBusy(false);loadSitePage();report('저장 완료. GitHub Pages 배포 후 반영됩니다.','success',commit)}catch(e){const message=commit?'커밋은 생성됐지만 재조회하지 못했습니다. 최신 데이터를 불러오세요. '+e.message:e.message;report(message,'error',commit)}finally{if(!prep)setBusy(false);sitePageStatus()}}
$('siteFacilityQuery').addEventListener('input',()=>renderSitePage());$('siteFacilityCategory').addEventListener('change',()=>renderSitePage());$('siteFacilityAdd').addEventListener('click',addSiteFacility);$('sitePageReset').addEventListener('click',()=>{if(!busy&&discardOK())loadSitePage()});$('sitePageSave').addEventListener('click',saveSitePage);


function storageSize(n){return n>=1000000?(n/1000000).toFixed(2)+' MB':Math.ceil(n/1000)+' KB'}
function maintenanceSection(root,title){const s=el('section','maintenance-section');s.append(el('h3','',title));root.append(s);return s}
function maintenanceButton(parent,title,fn,cls=''){const b=el('button',cls,title);b.type='button';b.addEventListener('click',()=>{if(!busy)fn()});parent.append(b);return b}
function renderMaintenance(){
 for(const id of ['systemSummary','systemLargest','systemFigures','systemUnused'])$(id).replaceChildren();
 if(!maintenanceResult){$('stats').textContent='';return}
 const r=maintenanceResult;$('stats').textContent=r.count+'개 파일 · '+storageSize(r.total);
 const summary=$('systemSummary'),metrics=el('div','maintenance-summary');
 for(const [label,n] of [['전체 파일',r.total],['이미지',r.groups.images],['썸네일',r.groups.thumbnails],['JSON 데이터',r.groups.data],['기타',r.groups.other]]){const b=el('div','maintenance-metric');b.append(el('small','',label),el('strong','',storageSize(n)));metrics.append(b)}
 summary.append(metrics);const bar=el('div','maintenance-bar'),fill=el('div');fill.style.width=Math.min(100,r.total/1000000000*100)+'%';bar.append(fill);summary.append(bar,el('p','hint','GitHub Pages 배포 한도 1GB 대비 '+(r.total/10000000).toFixed(1)+'% · 현재 main 파일 기준. Git 이력 및 실제 트래픽은 포함하지 않습니다.'));
 const largest=maintenanceSection($('systemLargest'),'큰 이미지 파일'),table=el('table','maintenance-table');
 for(const x of r.largest){const row=el('tr');row.append(el('td','',x.path),el('td','',storageSize(x.size)));table.append(row)}largest.append(table);
 const legacy=r.legacy||[];
 if(legacy.length){
  const conversion=maintenanceSection($('systemFigures'),'기존 이미지 일괄 WebP 변환');
  conversion.append(el('p','hint','홈페이지 데이터에 실제 참조된 기존 JPG·PNG를 용도에 맞는 해상도·압축률로 WebP 변환합니다. 30장씩 저장하고 참조 경로를 자동 변경합니다. 원본은 유지하므로 아래 미사용 목록에서 확인 후 삭제하세요.'));
  conversion.append(el('p','','변환 대상 '+legacy.length+'개 · '+storageSize(legacy.reduce((n,x)=>n+x.size,0))));
  maintenanceButton(conversion,'기존 이미지 전체 WebP 변환',convertLegacyImages,'primary')
 }
 const unused=maintenanceSection($('systemUnused'),'미사용 이미지 후보');
 unused.append(el('p','hint','관리자 생성 이미지 중 전체 참조 검사에서 연결이 확인되지 않은 후보입니다. 원본·외부 직접 링크·수동 생성 이미지는 보호하거나 별도 확인해야 합니다. Git 이력은 유지됩니다.'));
 unused.append(el('p','hint','검사 파일 '+(r.scannedFiles??0)+'개 · 보호 이미지 '+(r.protectedCount??0)+'개'));
 if(!r.scanComplete){unused.append(el('p','hint','참조 검사가 완료된 후에만 삭제할 수 있습니다.'));return}
 if(!r.unused.length){unused.append(el('p','hint','삭제 후보가 없습니다.'));return}
 unused.append(el('p','','후보 '+r.unused.length+'개 · '+storageSize(r.unused.reduce((n,x)=>n+x.size,0))));
 const list=el('div','maintenance-image-grid'),selected=new Set(),actions=el('div','maintenance-action');
 const del=maintenanceButton(actions,'선택한 이미지 삭제 (0)',()=>deleteMaintenance([...selected]),'danger');del.disabled=true;
 function sync(){del.disabled=!selected.size;del.textContent='선택한 이미지 삭제 ('+selected.size+')'}
 for(const x of r.unused){
  const card=el('div','maintenance-image-card'),link=el('a','maintenance-image-preview'),img=el('img'),row=el('label','maintenance-select'),check=el('input');
  link.href=adminAsset(x.path);link.target='_blank';link.rel='noopener noreferrer';link.title='원본 이미지 열기';img.src=adminAsset(x.path);img.alt=x.path;img.loading='lazy';img.decoding='async';img.addEventListener('error',()=>{link.replaceChildren(el('span','hint','미리보기 실패 · 클릭하여 원본 열기'))});link.append(img);
  check.type='checkbox';check.addEventListener('change',()=>{if(check.checked)selected.add(x.path);else selected.delete(x.path);sync()});
  const label=el('span');label.append(el('strong','',storageSize(x.size)),el('small','maintenance-file-name',x.path));row.append(check,label);card.append(link,row);list.append(card)
 }
 maintenanceButton(actions,'전체 선택',()=>{selected.clear();const checks=[...list.querySelectorAll('input')];checks.forEach((c,i)=>{c.checked=true;selected.add(r.unused[i].path)});sync()});maintenanceButton(actions,'전체 선택 해제',()=>{selected.clear();list.querySelectorAll('input').forEach(c=>c.checked=false);sync()});unused.append(actions,list);
}
async function runMaintenanceScan(progress){
 let proof,head,previous=-1;
 for(let step=0;step<1000;step++){
  const r=await gh('/maintenance/scan','POST',proof?{proof}:{});
  if(!isCommitSHA(r.head)||typeof r.proof!=='string'||!r.proof||(head&&head!==r.head))throw Error('검사 응답의 버전이 일치하지 않습니다. 다시 검사하세요.');
  head=r.head;
  if(r.scanComplete===true)return r;
  if(r.scanComplete!==false||!Number.isSafeInteger(r.scannedFiles)||!Number.isSafeInteger(r.totalScanFiles)||r.scannedFiles<=previous||r.scannedFiles>=r.totalScanFiles)throw Error('검사 진행 정보를 확인할 수 없습니다. 다시 검사하세요.');
  proof=r.proof;previous=r.scannedFiles;
  progress?.(r.scannedFiles,r.totalScanFiles);
 }
 throw Error('검사 횟수 한도에 도달했습니다. 다시 검사하세요.');
}
async function scanMaintenance(){
 if(busy||batchRefresh||module!=='system'||sessionRole!=='owner')return;
 if(figureDraft.length&&!discardOK())return;
 figureDraft=[];setBusy(true,false);$('systemStatus').textContent='저장소와 이미지 참조 검사 중…';
 try{maintenanceResult=await runMaintenanceScan((done,total)=>{$('systemStatus').textContent='이미지 참조 검사 중… '+done+' / '+total+'개 파일'});renderMaintenance();$('systemStatus').textContent='검사 완료 · '+new Date().toLocaleString('ko-KR')}catch(e){maintenanceResult=null;renderMaintenance();$('systemStatus').textContent=e.message;notify(e.message,'error')}finally{setBusy(false)}
}
function replaceLegacyPaths(value,mapping){
 if(typeof value==='string')return mapping.get(value)||value;
 if(Array.isArray(value))return value.map(v=>replaceLegacyPaths(v,mapping));
 if(value&&typeof value==='object'){for(const key of Object.keys(value))value[key]=replaceLegacyPaths(value[key],mapping)}
 return value
}
let maintenanceTimer=null,maintenanceStart=0;
function maintenanceElapsed(){const seconds=Math.max(0,Math.floor((Date.now()-maintenanceStart)/1000));$('maintenanceProgressElapsed').textContent='경과 시간 '+Math.floor(seconds/60)+'분 '+seconds%60+'초'}
function maintenanceBegin(title,total){clearInterval(maintenanceTimer);maintenanceStart=Date.now();const p=$('maintenanceProgress');p.hidden=false;p.dataset.state='running';$('maintenanceProgressDismiss').hidden=true;$('maintenanceProgressTitle').textContent=title;maintenanceUpdate(0,total,'작업 시작');maintenanceElapsed();maintenanceTimer=setInterval(maintenanceElapsed,1000)}
function maintenanceUpdate(done,total,step){const percent=total?Math.min(100,Math.floor(done/total*100)):0;$('maintenanceProgressCount').textContent=done+' / '+total+'개 · '+percent+'%';$('maintenanceProgressBar').value=percent;$('maintenanceProgressStep').textContent=step}
function maintenanceEnd(done,total,error,step){clearInterval(maintenanceTimer);maintenanceTimer=null;maintenanceElapsed();const uncertain=!!batchRefresh?.direct;$('maintenanceProgress').dataset.state=uncertain?'running':error?'error':'done';maintenanceUpdate(done,total,uncertain?'저장 결과 확인 중 · 최신 데이터 불러오기로 확인하세요.':error?'중단: '+error+' · 최신 목록에서 재시도하세요.':step);$('maintenanceProgressDismiss').hidden=false}
$('maintenanceProgressDismiss').addEventListener('click',()=>{$('maintenanceProgress').hidden=true});
async function convertLegacyImages(){
 const queue=maintenanceResult?.legacy||[];
 if(busy||sessionRole!=='owner'||!queue.length)return;
 if(!confirm('기존 이미지 '+queue.length+'개를 WebP로 변환하고 홈페이지 참조를 갱신할까요? 30장씩 저장하며, 원본은 삭제하지 않습니다. 작업 중 탭을 닫지 마세요.'))return;
 setBusy(true);maintenanceBegin('WebP 이미지 변환 및 저장',queue.length);let expected=maintenanceResult.head,done=0,oldBytes=0,newBytes=0,lastCommit='',error='';
 try{
  for(let i=0;i<queue.length;i+=30){
   maintenanceUpdate(done,queue.length,'배치 '+(Math.floor(i/30)+1)+' / '+Math.ceil(queue.length/30)+' · 최신 데이터 확인 중');const latest=await readLatest();if(latest.head!==expected)throw Error('다른 관리자가 데이터를 변경했습니다. 다시 검사하세요.');
   const next=latest.data,mapping=new Map(),images=[];let prev=0,after=0;
   for(const f of queue.slice(i,i+30)){
    $('systemStatus').textContent='WebP 변환 중 '+(done+images.length+1)+' / '+queue.length+' · '+f.path;maintenanceUpdate(done,queue.length,'변환 중 '+(done+images.length+1)+' / '+queue.length+' · '+f.path);
    const response=await fetch(adminAsset(f.path),{cache:'no-store'});if(!response.ok)throw Error('원본 이미지 불러오기 실패: '+f.path);
    const blob=await response.blob(),data=await optimizeUpload(new File([blob],f.path,{type:blob.type}),f.kind);
    const prefix={gallery:'gallery-',cover:'paper-admin-',portrait:'member-admin-',facility:'facility-admin-',research:'research-admin-'}[f.kind];if(!prefix)throw Error('이미지 분류 오류');
    const path='covers/'+prefix+crypto.randomUUID()+'.webp';mapping.set(f.path,path);images.push({path,data});prev+=f.size;after+=imageByteLength(data);
   }
   replaceLegacyPaths(next,mapping);
   $('systemStatus').textContent='GitHub 저장 중 '+(done+images.length)+' / '+queue.length;
   lastCommit=await commitData(next,latest,'Convert '+images.length+' existing images to WebP',images,(stage,n,total)=>maintenanceUpdate(done,queue.length,stage==='commit'?'배치 '+(Math.floor(i/30)+1)+' · 홈페이지 참조 저장 중':('배치 '+(Math.floor(i/30)+1)+' · GitHub 업로드 '+n+' / '+total+'장'+(stage==='upload'?' · 다음 이미지 전송 중':''))));expected=lastCommit;done+=images.length;oldBytes+=prev;newBytes+=after;maintenanceUpdate(done,queue.length,'저장 완료 '+done+'장 · 최신 데이터 확인 중');
   install(await readLatest());
  }
  notify('WebP 변환 '+done+'개 완료 · '+storageSize(oldBytes)+' → '+storageSize(newBytes)+'. 원본은 미사용 이미지 목록에서 확인하세요.','success',lastCommit)
 }catch(e){error=e.message;notify('완료 '+done+'개 · 작업 중단: '+error,'error',lastCommit)}
 finally{maintenanceEnd(done,queue.length,error,'WebP 변환 및 저장 완료 · 원본은 미사용 목록에서 확인하세요.');setBusy(false);await scanMaintenance();if(batchRefresh?.direct)$('systemStatus').textContent='저장 결과 확인 중 · 최신 데이터 불러오기로 확인하세요.';else if(error)$('systemStatus').textContent='변환 완료 '+done+'개 · 중단: '+error;}
}
async function deleteMaintenance(paths){
 if(busy||sessionRole!=='owner'||!maintenanceResult||!paths.length)return;
 if(!maintenanceResult.scanComplete){notify('참조 검사를 완료한 후 삭제하세요.','error');return}
 if(figureDraft.length){notify('도식 변환을 저장 또는 취소한 후 삭제하세요.','error');return}
 if(!confirm('선택한 미사용 이미지 '+paths.length+'개를 현재 저장소에서 삭제할까요? 외부 직접 링크도 끊길 수 있습니다. Git 이력은 유지됩니다.'))return;
 setBusy(true);maintenanceBegin('미사용 이미지 삭제',paths.length);let commit='',deleted=0,error='';
 try{
  let head=maintenanceResult.head,proof=maintenanceResult.proof;
  for(let i=0;i<paths.length;i+=100){
   const batch=paths.slice(i,i+100);
   $('systemStatus').textContent='미사용 이미지 삭제 중 '+deleted+' / '+paths.length;maintenanceUpdate(deleted,paths.length,'배치 '+(Math.floor(i/100)+1)+' / '+Math.ceil(paths.length/100)+' · 참조 재검증 및 삭제 중');
   if(i>0){
    const rescanned=await runMaintenanceScan((done,total)=>{$('systemStatus').textContent='다음 삭제 배치 검사 중… '+done+' / '+total+'개 파일'});
    if(rescanned.head!==head)throw Error('저장소가 변경되었습니다. 다시 검사하세요.');
    if(!batch.every(path=>rescanned.unused.some(x=>x.path===path)))throw Error('일부 파일이 더 이상 삭제 후보가 아닙니다. 다시 검사하세요.');
    proof=rescanned.proof;
   }
   const result=await trackedDirectWrite('/maintenance/delete',{head,paths:batch,proof});
   if(!/^[a-f0-9]{40}$/.test(result.sha)||result.deleted!==batch.length)throw Error('삭제 결과를 확인할 수 없습니다. 다시 검사하세요.');
   commit=result.sha;head=commit;deleted+=result.deleted;maintenanceUpdate(deleted,paths.length,'삭제 저장 완료 '+deleted+'개');
  }
  install(await readLatest());notify(deleted+'개 이미지 삭제 완료.','success',commit)
 }catch(e){error=e.message;notify('삭제 확인 '+deleted+'개 · '+error,'error',commit)}
 finally{maintenanceEnd(deleted,paths.length,error,'미사용 이미지 삭제 완료');setBusy(false);await scanMaintenance();if(batchRefresh?.direct)$('systemStatus').textContent='저장 결과 확인 중 · 최신 데이터 불러오기로 확인하세요.';else if(error)$('systemStatus').textContent='삭제 확인 '+deleted+'개 · 중단: '+error+' · 최신 검사 결과를 확인하세요.';}
}
const historyFileLabels={
 publications:'논문',patent:'특허',international:'국제 학회',local:'국내 학회',book:'저서',
 members:'구성원·졸업생',professor:'PI·메인·메뉴·연구실 정보·강의',news:'공지·소식',gallery:'갤러리',seminars:'세미나 일정'
};
const historyDate=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
const historySha=/^[a-f0-9]{40}$/;
const historyPageSize=15;
let fileHistory=null;

async function readHistoryFile(path,sha){
 if(!historySha.test(sha)||!Object.values(dataFiles).includes(path))throw Error('데이터 버전이 올바르지 않습니다.');
 const file=await gh('/contents/'+path+'?ref='+sha);
 if(file.encoding!=='base64'||typeof file.content!=='string')throw Error('이 버전의 데이터 파일을 읽을 수 없습니다.');
 return JSON.parse(decode(file.content));
}
function historyLink(sha,label){
 const link=el('a','',label);link.href='https://github.com/'+repo+'/commit/'+sha;link.target='_blank';link.rel='noopener noreferrer';return link;
}
function resetFileHistory(){
 fileHistory=null;
 $('historyStatus').textContent='';
 $('historyVersions').replaceChildren();
 $('historyMore').hidden=true;
 $('historyPreview').hidden=true;
 $('historyPreview').replaceChildren();
}
function syncHistoryPreviewButtons(){
 for(const button of $('historyVersions').querySelectorAll('button[data-history-sha]')){
  const expanded=fileHistory?.previewSha===button.dataset.historySha&&!$('historyPreview').hidden;
  button.textContent=expanded?'비교 접기':'비교 및 복원';
  button.setAttribute('aria-expanded',String(expanded));
 }
}
function closeFileHistoryPreview(returnFocus=false){
 const state=fileHistory;if(!state||busy)return;
 const active=state.previewSha;
 state.previewSha=null;
 const root=$('historyPreview');root.hidden=true;root.replaceChildren();
 syncHistoryPreviewButtons();
 $('historyStatus').textContent=state.rows.length+'개 버전 · 한국 시간 기준';
 if(returnFocus&&active){
  const button=[...$('historyVersions').querySelectorAll('button[data-history-sha]')].find(b=>b.dataset.historySha===active);
  button?.focus();
 }
}
function renderFileHistory(){
 const state=fileHistory,list=$('historyVersions');list.replaceChildren();
 state.rows.forEach((entry,index)=>{
  const row=el('div','history-version'),meta=el('div'),actions=el('div','row');
  const commit=entry.commit,message=String(commit?.message||'');
  const editor=message.match(/^Editor: ([A-Za-z0-9-]+) \(GitHub ID \d+\)$/m)?.[1]||entry.author?.login||commit?.author?.name||'';
  const date=new Date(commit?.committer?.date||commit?.author?.date);
  meta.append(el('strong','',message.split('\n')[0]||entry.sha.slice(0,7)),
   el('small','',[(Number.isNaN(+date)?'':historyDate.format(date)),editor,entry.sha.slice(0,7)].filter(Boolean).join(' · ')));
  if(index===0)actions.append(el('span','hint','현재 파일 버전'));
  else{
   const button=maintenanceButton(actions,'비교 및 복원',()=>previewFileHistory(entry),'primary');
   button.dataset.historySha=entry.sha;button.setAttribute('aria-controls','historyPreview');
  }
  actions.append(historyLink(entry.sha,'커밋 보기 ↗'));
  row.append(meta,actions);list.append(row);
 });
 $('historyMore').hidden=!state.more;syncHistoryPreviewButtons();
}
async function loadFileHistory(append=false){
 if(busy||module!=='system'||sessionRole!=='owner')return;
 if(!append)resetFileHistory();
 setBusy(true,false);$('historyStatus').textContent='GitHub 변경 이력 확인 중…';
 try{
  if(!append){
   const key=$('historyFile').value,head=(await gh('/git/ref/heads/main')).object?.sha;
   if(!Object.hasOwn(dataFiles,key)||!historySha.test(head))throw Error('최신 저장소 버전을 확인할 수 없습니다.');
   fileHistory={key,head,page:0,rows:[],more:false};
  }
  const state=fileHistory;
  const params=new URLSearchParams({head:state.head,path:dataFiles[state.key],page:String(state.page+1)});
  const rows=await gh('/maintenance/history?'+params);
  if(!Array.isArray(rows)||rows.some(row=>!historySha.test(row.sha)))throw Error('GitHub에서 올바른 이력을 받지 못했습니다.');
  const known=new Set(state.rows.map(row=>row.sha));
  state.rows.push(...rows.filter(row=>!known.has(row.sha)));state.page++;state.more=rows.length===historyPageSize;
  renderFileHistory();
  $('historyStatus').textContent=state.rows.length?state.rows.length+'개 버전 · 한국 시간 기준':'저장된 파일 이력이 없습니다.';
 }catch(error){$('historyStatus').textContent=error.message;notify(error.message,'error')}
 finally{setBusy(false)}
}
function historyRecordName(row){
 return String(row?.titleKo||row?.titleEn||row?.title||row?.ko||row?.en||row?.date||row?.code||'이름 없는 항목');
}
const historyPIFields=['name','position','affiliation','photo','tel','fax','email','scholar','cv','interests','stats','personal','piSummary','citationMetrics'];
function historyPIProfile(value){
 return Object.fromEntries(historyPIFields.filter(key=>Object.hasOwn(value,key)).map(key=>[key,value[key]]));
}
function historyRecords(key,value){
 const list=[];
 function rows(items,path,identify,labelOf=historyRecordName){
  if(!Array.isArray(items))throw Error('선택 버전의 데이터 구조가 현재 형식과 다릅니다.');
  items.forEach((item,index)=>list.push({id:JSON.stringify(identify(item)),path,index,value:item,label:labelOf(item)}));
 }
 function section(id,path,value,label){if(value!==undefined)list.push({id,path,index:null,value,label});}
 if(key==='professor'){
  const {lectures,sitePages,homepage,siteLabels}=value;
  section('profile',[],historyPIProfile(value),'PI 프로필');
  section('homepage',['homepage'],homepage,'메인 페이지 설정');
  section('siteLabels',['siteLabels'],siteLabels,'메뉴·제목 설정');
  if(lectures!==undefined)rows(lectures,['lectures'],r=>[r.level,r.semester,r.code||historyRecordName(r)]);
  for(const page of ['introduction','research','facilities'])section(page,['sitePages',page],sitePages?.[page],moduleNames[page].replace(/ 관리$/,''));
 }else if(key==='members'){
  for(const [group,label] of Object.entries(memberLabels)){
   rows(value[group],[group],r=>r.legacyId||[r.ko||r.en],r=>historyRecordName(r)+' · '+label);
  }
 }else{
  const identify={
   publications:r=>r.num,
   news:r=>r.legacyId||r.id||[r.date,r.ko||r.title],
   seminars:r=>r.date,
  }[key]||(r=>r.id??r.num);
  rows(value,[],identify,r=>r.num===undefined?historyRecordName(r):'#'+r.num+' '+historyRecordName(r));
 }
 return list;
}
function sameHistoryValue(a,b){return JSON.stringify(a)===JSON.stringify(b)}
function historyDifferences(key,current,historical){
 const index=list=>{
  const map=new Map();
  for(const item of list)map.set(item.id,map.has(item.id)?null:item);
  return map;
 };
 const now=index(historyRecords(key,current)),then=index(historyRecords(key,historical)),changes=[];
 let ambiguous=0;
 for(const id of new Set([...now.keys(),...then.keys()])){
  const before=now.get(id),after=then.get(id);
  if(before===null||after===null){ambiguous++;continue}
  if(sameHistoryValue(before?.value,after?.value)&&sameHistoryValue(before?.path,after?.path))continue;
  changes.push({before,after,label:after?.label||before.label,action:!after?'현재 항목 삭제':!before?'항목 복구':'이전 내용 적용'});
 }
 return {changes,ambiguous};
}
const historyFieldLabels={num:'번호',year:'연도',title:'제목',titleKo:'한글 제목',titleEn:'영문 제목',authors:'저자',journal:'학술지',status:'상태',date:'날짜',dateLabel:'표시 날짜',citation:'권·호·페이지',publisher:'출판사',url:'링크 주소',doi:'DOI',impact:'Impact Factor',sourceLinks:'원본 링크',originalDetailUrls:'기존 상세 페이지 주소',legacyId:'기존 항목 식별자',directLink:'직접 연결 여부',titleRuns:'제목 서식',text:'텍스트',tags:'서식',name:'이름',ko:'한글 이름·내용',en:'영문 이름·내용',position:'직함',affiliation:'소속',photo:'사진',image:'이미지',cover:'표지 이미지',tel:'전화',fax:'팩스',email:'이메일',scholar:'Google Scholar',cv:'주요 경력',interests:'연구 관심 분야',stats:'연구 지표',citationMetrics:'인용 지표 관리',mode:'갱신 방식',manual:'수동 입력값',source:'데이터 출처',citations:'총 피인용수',h_index:'h-index',i10_index:'i10-index',updated_at:'지표 확인일',personal:'개인 정보',piSummary:'교수 소개 요약',homepage:'메인 페이지',siteLabels:'메뉴·제목',sitePages:'페이지 설정',lectures:'강의',level:'과정',semester:'학기',code:'과목 코드',role:'직함·과정',nation:'국적',grade:'학기',history:'이력',destination:'현재 소속 및 진로',description:'설명',descriptionKo:'한글 설명',descriptionEn:'영문 설명',content:'내용',body:'본문',label:'표시 이름',order:'순서',id:'항목 식별자',enabled:'사용 여부',visible:'표시 여부',href:'링크 주소'};
function historyFieldName(key){return typeof key==='number'?'항목 '+(key+1):Object.hasOwn(historyFieldLabels,key)?historyFieldLabels[key]:'기타 설정 ('+key+')'}
function historyFieldPath(path,key){
 return path.map(k=>k==='url'&&key==='publications'?'논문 링크':historyFieldName(k)).join(' › ')||'항목 전체';
}
function historyFieldDifferences(before,after){
 const result=[],plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 function visit(a,b,path,depth){
  if(sameHistoryValue(a,b))return;
  if((plain(a)||plain(b))&&(plain(a)||a===undefined)&&(plain(b)||b===undefined)&&depth<12){
   const left=a||{},right=b||{},keys=new Set([...Object.keys(left),...Object.keys(right)]),start=result.length;
   // The title and its formatting runs describe one visible field, not two.
   const richTitle=(typeof left.title==='string'||typeof right.title==='string')&&
    (typeof left.title==='string'||left.title===undefined)&&(typeof right.title==='string'||right.title===undefined);
   if(richTitle&&(!sameHistoryValue(left.title,right.title)||!sameHistoryValue(left.titleRuns,right.titleRuns))){
    result.push({path:[...path,'title'],before:left.title,after:right.title,
     beforeRuns:typeof left.title==='string'?normalizedTitleRuns(left):null,
     afterRuns:typeof right.title==='string'?normalizedTitleRuns(right):null,richTitle:true});
   }
   for(const k of keys){
    if(richTitle&&(k==='title'||k==='titleRuns'))continue;
    visit(Object.hasOwn(left,k)?left[k]:undefined,Object.hasOwn(right,k)?right[k]:undefined,[...path,k],depth+1);
   }
   if(start===result.length)result.push({path,before:a,after:b,orderOnly:plain(a)&&plain(b)});
  }else result.push({path,before:a,after:b});
 }
 visit(before,after,[],0);return result;
}
function historyReadableValue(value){
 if(value===undefined)return '이 버전에 없음';
 if(value===null)return '값 없음 (null)';
 if(value==='')return '빈 값';
 if(typeof value==='boolean')return value?'예 (true)':'아니요 (false)';
 if(typeof value==='string'||typeof value==='number')return String(value);
 if(Array.isArray(value))return value.length?value.map((v,i)=>(i+1)+'. '+historyReadableValue(v)).join('\n'):'비어 있는 목록';
 return Object.keys(value).length?Object.entries(value).map(([k,v])=>historyFieldName(k)+': '+historyReadableValue(v)).join('\n'):'비어 있는 설정';
}
// Compare visible Unicode code points and approved formatting, not raw HTML.
function historyTextTokens(value,runs){
 if(typeof value!=='string')return null;
 const source=runs||(/<\/?(?:sub|sup|i)>/.test(value)?inlineTokens(value):[{text:value,tags:[]}]);
 return source.flatMap(r=>{
  const tags=['sub','sup','i'].filter(t=>r.tags.includes(t)).join(',');
  return Array.from(r.text,ch=>({ch,tags}));
 });
}
function historyTextDiff(current,previous){
 const same=(a,b)=>a.ch===b.ch&&a.tags===b.tags;
 const left=new Uint8Array(current.length),right=new Uint8Array(previous.length);
 let prefix=0,suffix=0;
 while(prefix<current.length&&prefix<previous.length&&same(current[prefix],previous[prefix]))prefix++;
 while(suffix<current.length-prefix&&suffix<previous.length-prefix&&same(current[current.length-1-suffix],previous[previous.length-1-suffix]))suffix++;
 const n=current.length-prefix-suffix,m=previous.length-prefix-suffix;
 left.fill(1,prefix,prefix+n);right.fill(1,prefix,prefix+m);
 // Bound time and memory: for unusually large text highlight the changed middle.
 const coarse=n>0&&m>0&&(n+1)*(m+1)>300000;
 if(n&&m&&!coarse){
  const width=m+1,dp=new Uint32Array((n+1)*width);
  for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--){
   const k=i*width+j;
   dp[k]=same(current[prefix+i],previous[prefix+j])?1+dp[k+width+1]:Math.max(dp[k+width],dp[k+1]);
  }
  let i=0,j=0;
  while(i<n&&j<m){
   if(same(current[prefix+i],previous[prefix+j])){left[prefix+i++]=0;right[prefix+j++]=0}
   else if(dp[(i+1)*width+j]>=dp[i*width+j+1])i++;
   else j++;
  }
 }
 return {left,right,coarse};
}
function historyRenderText(target,tokens,marks,kind){
 let i=0;
 while(i<tokens.length){
  const start=i,tags=tokens[i].tags,changed=marks[i]===1;
  while(i<tokens.length&&tokens[i].tags===tags&&(marks[i]===1)===changed)i++;
  let parent=target;
  if(changed){
   const mark=el(kind==='current'?'ins':'del',kind==='current'?'history-added':'history-removed');
   parent.append(mark);parent=mark;
  }
  for(const tag of tags.split(','))if(['sub','sup','i'].includes(tag)){const node=el(tag);parent.append(node);parent=node}
  parent.append(document.createTextNode(tokens.slice(start,i).map(t=>t.ch).join('')));
 }
}
function historyValuePair(before,after,field={}){
 const pair=el('div','history-field-pair');
 const current=historyTextTokens(before,field.beforeRuns),previous=historyTextTokens(after,field.afterRuns);
 const canDiff=(current!==null||before===undefined)&&(previous!==null||after===undefined)&&(current!==null||previous!==null);
 const diff=canDiff?historyTextDiff(current||[],previous||[]):null;
 for(const [label,value,kind,tokens,marks] of [['현재 내용',before,'current',current,diff?.left],['복원할 이전 내용',after,'previous',previous,diff?.right]]){
  const box=el('div','history-value'),content=el('div','history-readable-value');
  box.dataset.kind=kind;
  if(diff&&tokens?.length)historyRenderText(content,tokens,marks,kind);
  else content.textContent=historyReadableValue(value);
  box.append(el('strong','history-value-label',label),content);pair.append(box);
 }
 if(diff?.coarse)pair.append(el('p','history-diff-note','긴 문장은 변경된 중간 구간 전체를 강조합니다.'));
 return pair;
}
function historyFieldCard(field,key){
 const box=el('div','history-field');box.append(el('h5','',historyFieldPath(field.path,key)));
 if(field.orderOnly)box.append(el('p','hint','값은 같지만 내부 데이터 순서가 다릅니다.'));
 if(field.richTitle&&field.before!==undefined&&field.after!==undefined){
  const a=historyTextTokens(field.before,field.beforeRuns),b=historyTextTokens(field.after,field.afterRuns);
  if(sameHistoryValue(a,b))box.append(el('p','history-diff-note','화면에 표시되는 제목은 동일합니다. 내부 서식 저장 방식만 다릅니다.'));
  else if(a.map(t=>t.ch).join('')===b.map(t=>t.ch).join(''))box.append(el('p','history-diff-note','문구는 같고 아래첨자·위첨자·기울임 등 서식만 변경되었습니다.'));
 }
 box.append(historyValuePair(field.before,field.after,field));return box;
}
function drawHistoryPreview(preview){
 const root=$('historyPreview');root.replaceChildren();root.hidden=false;
 const actions=el('div','maintenance-action');
 const heading=el('div','maintenance-action');
 heading.append(el('h4','',historyFileLabels[preview.key]+' · '+preview.sha.slice(0,7)+' 버전'));
 maintenanceButton(heading,'비교 창 닫기',()=>closeFileHistoryPreview(true));
 root.append(heading,el('p','hint','현재 버전 '+preview.head.slice(0,7)+'과 비교 · 항목 차이 '+preview.changes.length+'건'),actions);
 if(sameHistoryValue(preview.current,preview.historical)){
  root.append(el('p','hint','현재 파일과 내용이 같습니다.'));return;
 }
 const whole=el('details','history-full-restore');whole.append(el('summary','','파일 전체 복원 (모든 변경 사항 되돌리기)'),el('p','hint','개별 항목이 아니라 이 파일의 전체 내용을 선택한 버전으로 되돌립니다.'));maintenanceButton(whole,'파일 전체를 이 버전으로 복원',()=>restoreFileHistory(preview),'danger');actions.append(whole);
 if(preview.ambiguous)root.append(el('p','hint','식별자가 중복된 항목 '+preview.ambiguous+'건은 파일 단위로만 복원할 수 있습니다.'));
 if(!preview.changes.length)root.append(el('p','hint','항목 순서 또는 파일 구조에 차이가 있습니다.'));
 const legend=el('p','history-diff-legend');
 legend.append(el('span','history-added','추가된 내용'),document.createTextNode(' · '),el('span','history-removed','삭제된 내용'),document.createTextNode(' · 현재 버전을 기준으로 비교합니다. 복원하면 이전 내용이 적용됩니다.'));
 if(preview.changes.length)root.append(legend);
 const list=el('div','history-changes');
 for(const change of preview.changes){
  const detail=el('details','history-change'),fields=historyFieldDifferences(change.before?.value,change.after?.value);
  const moved=!!(change.before&&change.after&&!sameHistoryValue(change.before.path,change.after.path));
  const summary=change.before&&change.after?(fields.length+'개 변경'+(moved?' · 분류 이동':'')):change.action;
  detail.append(adminAccordionSummary(summary+' · '+change.label));
  const body=el('div','history-change-body');
  if(moved){const row=el('div','history-field');row.append(el('h5','','분류·위치 변경'),historyValuePair(change.before.path.join(' / ')||'기본 위치',change.after.path.join(' / ')||'기본 위치'));body.append(row)}
  for(const field of fields)body.append(historyFieldCard(field,preview.key));
  if(change.before&&change.after)body.append(el('p','hint','위에 표시된 변경 사항 외의 내용은 동일합니다. 전체 항목을 이전 버전으로 복원합니다.'));
  const raw=el('details','history-raw'),comparison=el('div','history-compare');raw.append(el('summary','','전체 데이터 비교 (기술 정보)'),comparison);
  for(const [label,entry] of [['현재',change.before],['선택 버전',change.after]]){
   const box=el('div');box.append(el('strong','',label),el('pre','',entry?JSON.stringify(entry.value,null,2):'이 버전에 항목 없음'));comparison.append(box);
  }
  body.append(raw);detail.append(body);
  maintenanceButton(detail,change.action,()=>restoreFileHistory(preview,change),change.after?'primary':'danger');
  list.append(detail);
 }
 root.append(list);
}
async function previewFileHistory(entry){
 const state=fileHistory;
 if(busy||module!=='system'||sessionRole!=='owner'||!state?.rows.includes(entry))return;
 if(state.previewSha===entry.sha&&!$('historyPreview').hidden){closeFileHistoryPreview();return}
 const {key,head}=state,path=dataFiles[key];
 state.previewSha=null;const root=$('historyPreview');root.hidden=true;root.replaceChildren();syncHistoryPreviewButtons();
 setBusy(true,false);$('historyStatus').textContent='데이터 버전 비교 중…';
 try{
  const [current,historical]=await Promise.all([readHistoryFile(path,head),readHistoryFile(path,entry.sha)]);
  drawHistoryPreview({key,head,sha:entry.sha,current,historical,...historyDifferences(key,current,historical)});
  state.previewSha=entry.sha;syncHistoryPreviewButtons();
  $('historyStatus').textContent='복원할 항목 또는 파일 전체를 선택하세요.';
 }catch(error){$('historyStatus').textContent=error.message;notify(error.message,'error')}
 finally{setBusy(false)}
}
function applyHistoryItem(current,change,value){
 const {before,after}=change,result=structuredClone(current);
 if((after||before).index===null){
  const path=(after||before).path;
  if(!path.length){for(const key of historyPIFields)if(!Object.hasOwn(value,key))delete result[key];return Object.assign(result,historyPIProfile(value))}
  const target=path.slice(0,-1).reduce((obj,key)=>obj[key],result),key=path.at(-1);
  if(after)target[key]=value;else delete target[key];
  return result;
 }
 const getRows=item=>item.path.reduce((obj,key)=>obj[key],result);
 if(before&&after&&sameHistoryValue(before.path,after.path))getRows(before)[before.index]=value;
 else{
  if(before)getRows(before).splice(before.index,1);
  if(after)getRows(after).splice(after.index,0,value);
 }
 return result;
}
function historyImages(value){
 const refs=new Set();
 const add=path=>{if(typeof path==='string'&&/^(?:covers\/)?[A-Za-z0-9_.-]+\.(?:jpe?g|png|webp)$/i.test(path))refs.add(path)};
 function scan(item){
  if(Array.isArray(item)){item.forEach(scan);return}
  if(!item||typeof item!=='object')return;
  for(const [field,child] of Object.entries(item)){
   if(['img','overviewImg','image','photo','cover','thumbnail'].includes(field))add(child);
   else if(field==='images'&&Array.isArray(child))child.forEach(add);
   else scan(child);
  }
 }
 scan(value);return refs;
}
async function restoreHistoryImages(preview,current,value){
 const refs=historyImages(value);
 if(!refs.size)return {value,images:[]};
 const [now,then]=await Promise.all([preview.head,preview.sha].map(async sha=>new Map(await gh('/maintenance/history-tree?ref='+sha))));
 const previous=historyImages(current),images=[],mapping=new Map();
 for(const path of refs){
  const old=then.get(path),live=now.get(path);
  if(!old){
   if(!live&&!previous.has(path))throw Error('선택 버전에서 이미지 파일을 찾을 수 없습니다. '+path);
   continue;
  }
  if(live===old)continue;
  const to=live?'covers/restored-'+crypto.randomUUID()+'.'+path.split('.').at(-1).toLowerCase():path;
  if(to!==path)mapping.set(path,to);
  images.push({from:path,to});
 }
 return {value:mapping.size?replaceLegacyPaths(value,mapping):value,images};
}
function validateHistoryRestore(key,value){
 function unique(values,label){if(new Set(values).size!==values.length)throw Error(label+'이 중복됩니다. 파일 단위 복원을 검토해 주세요.')}
 if(key==='professor'&&(!value.sitePages||!Array.isArray(value.lectures)))throw Error('이 버전은 현재 파일 형식보다 오래되었습니다. 비교 화면에서 PI 프로필 등 개별 항목을 복원해 주세요.');
 if(key==='publications')unique(value.map(p=>normalizeDoi(p.doi)).filter(Boolean),'논문 DOI');
 if(['patent','international','local','book'].includes(key)){
  unique(value.map(r=>r.id),'실적 식별자');unique(value.map(r=>r.num),'실적 번호');
 }
 if(key==='seminars')unique(value.map(r=>r.date),'세미나 날짜');
 if(key==='gallery')unique(value.map(r=>r.id),'갤러리 식별자');
}
async function restoreFileHistory(preview,change=null){
 if(busy||module!=='system'||sessionRole!=='owner'||fileHistory?.head!==preview.head||!discardOK())return;
 const path=dataFiles[preview.key],label=change?change.label:historyFileLabels[preview.key]+' 파일 전체';
 setBusy(true);$('historyStatus').textContent='최신 버전 및 연결 이미지 확인 중…';
 let saved='';
 try{
  const latest=await readLatest();
  if(latest.head!==preview.head){
   resetFileHistory();
   throw Error('비교 후 GitHub에 새 변경이 저장되었습니다. 이력을 다시 불러오고 다시 비교해 주세요.');
  }
  const current=latest.data[preview.key],target=change?change.after?.value:preview.historical;
  const next={...latest.data,[preview.key]:change?applyHistoryItem(current,change,target):target};
  validateReferenceChanges(latest.data,next);
  const {value,images}=await restoreHistoryImages(preview,change?change.before?.value:current,target);
  next[preview.key]=change?applyHistoryItem(current,change,value):value;
  validateReferenceChanges(latest.data,next);
  validateData(next);validateHistoryRestore(preview.key,next[preview.key]);validateANMLData(path,encodeData(next[preview.key]));
  const action=change?.action||'파일 전체 복원';
  const message=action+' · '+label+'\n\n현재 '+preview.head.slice(0,7)+' → 선택 버전 '+preview.sha.slice(0,7)
   +(images.length?'\n이전 이미지 '+images.length+'개를 함께 복구합니다.':'')
   +'\n복원 직전 버전은 GitHub 변경 이력에 남습니다. 공개 홈페이지에 반영할까요?';
  if(!confirm(message)){$('historyStatus').textContent='복원을 취소했습니다.';return}
  $('historyStatus').textContent='GitHub에 복원 커밋 저장 중…';
  const result=await trackedDirectWrite('/maintenance/restore',{
   head:preview.head,source:preview.sha,path,content:encodeData(next[preview.key]),images,label:change?.label
  });
  saved=result.sha;
  if(!historySha.test(saved)||result.previous!==preview.head)throw Error('복원 결과를 확인할 수 없습니다. 최신 데이터를 다시 불러오세요.');
  resetFileHistory();maintenanceResult=null;renderMaintenance();
  $('systemStatus').textContent='복원 후 저장소 검사 결과를 다시 불러올 수 있습니다.';
  const status=$('historyStatus');
  status.append(document.createTextNode('복원 완료 · '),historyLink(preview.head,'복원 직전 버전 ↗'),document.createTextNode(' · '),historyLink(saved,'복원 커밋 ↗'));
  install(await readLatest());
  notify('복원 완료. GitHub Pages 배포 후 공개 홈페이지에 반영됩니다.','success',saved);
 }catch(error){
  notify(error.message,'error',saved);
  $('historyStatus').textContent=batchRefresh?.direct?'저장 결과 확인 중 · 최신 데이터 불러오기로 확인하세요.':saved?'복원은 저장되었습니다. 최신 데이터를 다시 불러오세요.':error.message;
 }finally{setBusy(false)}
}
for(const [key,label] of Object.entries(historyFileLabels)){
 const option=el('option','',label+' · '+dataFiles[key].split('/').at(-1));option.value=key;$('historyFile').append(option);
}
$('historyFile').addEventListener('change',resetFileHistory);
$('historyLoad').addEventListener('click',()=>loadFileHistory());
$('historyMore').addEventListener('click',()=>loadFileHistory(true));
$('systemScan').addEventListener('click',scanMaintenance);

// Read-only operations diagnostics. No credentials, arbitrary URLs or response bodies are exported.
const opsRepo='https://github.com/ANML21/anml21.github.io',opsApi='https://api.github.com/repos/ANML21/anml21.github.io';
const opsLinks={site:'https://anml21.github.io/',auth:'https://anml21-auth.mseanml21.workers.dev/version',preview:'https://anml21-preview.mseanml21.workers.dev/version',actions:opsRepo+'/actions',drive:'https://drive.google.com/',script:'https://script.google.com/'};
let opsSnapshot=null,opsRunning=false;
const opsDefs=[
 ['자동 코드·데이터 검사',/^validate website data$/i,true],
 ['공개 홈페이지 배포',/^publish verified github pages$/i,true],
 ['관리자 코드 승인·배포',/^promote approved worker release$/i,false],
 ['논문 DOI 자동 갱신',/doi/i,false],
 ['OpenAlex 지표 자동 갱신',/openalex/i,false],
 ['주 백업 (GitHub Actions)',/^backup website to google drive$/i,false]
];
// UTC schedules mirror the repository cron configuration; see browser regression tests.
const opsSchedules={
 '논문 DOI 자동 갱신':{hour:20,minute:23,day:null,grace:6,label:'매일 05:23 KST'},
 'OpenAlex 지표 자동 갱신':{hour:0,minute:17,day:null,grace:6,label:'매일 09:17 KST'},
 '주 백업 (GitHub Actions)':{hour:18,minute:15,day:6,grace:12,label:'매주 일요일 03:15 KST',since:Date.parse('2026-12-10T05:05:35Z')}
};
const opsFailed=new Set(['failure','timed_out','action_required','startup_failure']);
const opsKnownJobs=new Set(['validate','validate / validate','deploy','gate','release','sync','update','backup']);
const opsKnownSteps=new Set([
 'Set up job','Complete job','Check backup configuration','Install rclone','Back up and verify','Report backup failure',
 'Require successful validation of this exact main commit','Recheck approved commit after approval','Inspect or promote both pinned Workers',
 'Verify the artifact is still the latest main commit','Deploy the verified Pages artifact',
 'Validate shared data contract','Test manual priority rules','Fetch Crossref metadata','Validate updated data','Save only changed publication records',
 'Fetch and validate OpenAlex metrics','Save metrics only','Verify a disposable backup snapshot','Build static route pages with GitHub Pages Jekyll','Upload the verified Pages artifact',
 'Run node scripts/check-ci-policy.cjs','Run node scripts/promote-worker.cjs --test','Run node scripts/worker-release-diff.cjs --test','Run node scripts/build-admin.cjs',
 'Run node scripts/check-site.cjs','Run node scripts/validate-data.cjs','Run node scripts/sync-doi.cjs --test','Run python3 scripts/sync-openalex.py --test','Run node scripts/audit-links.mjs --test',
 'Run python3 scripts/retain-drive-backups.py --test','Run node scripts/check-maintenance.cjs','Run node scripts/check-release.cjs','Run node scripts/check-data-integrity.cjs',
 'Run node scripts/check-static-seo.cjs','Run npm ci --prefix scripts --ignore-scripts --no-audit --no-fund','Run node scripts/node_modules/playwright/cli.js install --with-deps chromium','Run node scripts/check-browser.cjs'
]);
const opsSha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v)?v:'';
const opsDate=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(v)&&Number.isFinite(Date.parse(v))?v:'';
function opsRow(label,state,detail,link,action){return {label,state,detail,link,action}}
function opsRun(label,run,head,exact,fallback){
 const link=Number.isSafeInteger(run?.id)&&run.id>0?opsRepo+'/actions/runs/'+run.id:fallback;
 if(!run)return opsRow(label,'미확인','조회된 실행 없음',link,'실행 기록과 설정을 확인하세요.');
 const date=opsDate(run.updated_at)||opsDate(run.created_at),sha=opsSha(run.head_sha);
 const suffix=(date?' · '+date:'')+(sha?' · '+sha.slice(0,12):'');
 if(['waiting','pending','requested','queued','in_progress'].includes(run.status)){
  return opsRow(label,'대기·진행', (run.status==='waiting'?'승인 또는 환경 대기 가능':'실행 대기 또는 진행 중')+suffix,link,'실행 상세에서 승인 요청 여부를 확인하세요.');
 }
 if(run.status!=='completed')return opsRow(label,'미확인','실행 상태를 확인할 수 없음'+suffix,link,'실행 상세를 확인하세요.');
 if(run.conclusion==='success'){
  if(exact&&(!head||sha!==head))return opsRow(label,'확인 필요','최근 실행은 성공했으나 현재 main과의 일치 미확인'+suffix,link,'최신 main의 검사·배포 결과를 확인하세요.');
  return opsRow(label,'실행 성공','최근 실행 성공'+suffix,link,'실제 서비스 접속·데이터 반영은 별도 확인하세요.');
 }
 if(['skipped','cancelled','neutral','stale'].includes(run.conclusion))return opsRow(label,'확인 필요','건너뜀 또는 종료됨'+suffix,link,'최신 실행으로 대체되었는지 상세 기록을 확인하세요.');
 if(['failure','timed_out','action_required','startup_failure'].includes(run.conclusion))return opsRow(label,'조치 필요','실행 실패 또는 조치 필요'+suffix,link,'상세 실행의 실패 단계와 로그를 확인하세요. 안전 검사를 우회하지 마세요.');
 return opsRow(label,'미확인','결과를 확인할 수 없음'+suffix,link,'실행 상세를 확인하세요.');
}
async function opsFetch(url,parse=true){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
 try{
  const own=url.startsWith('/');
  const r=await fetch(url,{signal:controller.signal,cache:'no-store',redirect:'error',credentials:own?'same-origin':'omit',headers:{Accept:'application/json'}});
  if(!r.ok)return {ok:false,status:r.status};
  return {ok:true,value:parse?await r.json():null};
 }catch{return {ok:false,status:0}}finally{clearTimeout(timer)}
}
function opsFailure(r){return r?.status===403||r?.status===429?'공개 API 접근 제한 또는 요청 한도':r?.status?'HTTP '+r.status:'네트워크 또는 응답 확인 불가'}
function opsRunTime(run){return opsDate(run?.created_at)||opsDate(run?.updated_at)}
function opsCompletionTime(run){return opsDate(run?.updated_at)||opsDate(run?.created_at)}
function opsSlotAt(ms,schedule){
 const d=new Date(ms);d.setUTCHours(schedule.hour,schedule.minute,0,0);
 if(schedule.day!==null)d.setUTCDate(d.getUTCDate()-((d.getUTCDay()-schedule.day+7)%7));
 const period=(schedule.day===null?1:7)*86400000;
 return d.getTime()>ms?d.getTime()-period:d.getTime();
}
function opsScheduleInfo(label,entries,now){
 const schedule=opsSchedules[label];if(!schedule)return null;
 const period=(schedule.day===null?1:7)*86400000;
 const due=opsSlotAt(now-schedule.grace*3600000,schedule);
 const next=opsSlotAt(now,schedule)+period;
 const latestScheduled=entries.find(r=>r.event==='schedule'&&opsRunTime(r));
 const seen=entries.some(r=>r.event==='schedule'&&Date.parse(opsRunTime(r))>=due);
 const active=!schedule.since||due>=schedule.since;
 const detail=schedule.label+' · 유예 '+schedule.grace+'시간 · 다음 예정 '+new Date(next).toISOString()+
  ' · 유예가 지난 최근 예정 '+(active?new Date(due).toISOString():'전환 이전으로 판단 제외')+
  ' · 최근 정기 실행 '+(latestScheduled?opsRunTime(latestScheduled):'최근 20건 내 확인되지 않음');
 return {detail,overdue:active&&!seen};
}
function opsJobFailures(jobs){
 if(!jobs?.ok||!Array.isArray(jobs.value?.jobs))return '실패 단계 조회 불가 ('+opsFailure(jobs)+') · 실행 상세에서 확인';
 const failures=[];
 jobs.value.jobs.forEach((j,i)=>{
  if(!opsFailed.has(j?.conclusion))return;
  const name=opsKnownJobs.has(j.name)?j.name:'작업 #'+(i+1)+' (이름 생략)';
  const steps=Array.isArray(j.steps)?j.steps.filter(st=>opsFailed.has(st?.conclusion)):[];
  const details=steps.slice(0,8).map((st,k)=>{
   const known=opsKnownSteps.has(st.name)?st.name:/^Run actions\/(checkout|setup-node)@[a-f0-9]{40}$/.test(st.name||'')?'GitHub Actions '+st.name.split('/')[1].split('@')[0]:'단계 #'+(Number.isSafeInteger(st.number)&&st.number>0?st.number:k+1)+' (이름 생략)';
   return known+' ('+st.conclusion+')';
  });
  failures.push(name+' ('+j.conclusion+')'+(details.length?' → '+details.join(', '):' · 세부 단계 미확인'));
 });
 return failures.length?failures.slice(0,8).join(' / '):'실패 단계 정보 없음 · 실행 상세에서 확인';
}
async function opsDeploymentRun(label,run,head,exact,fallback,release,jobs){
 const row=opsRun(label,run,head,exact,fallback);
 // A failed automatic preflight is historical if its target is already pinned.
 // Never infer Preview health or suppress a release job that actually ran.
 if(label!=='관리자 코드 승인·배포'||!release||opsSha(run?.head_sha)!==release||run?.event!=='workflow_run'||run.status!=='completed'||run.conclusion!=='failure'||!Number.isSafeInteger(run.id)||run.id<=0)return row;
 const entries=jobs?.value?.jobs;
 if(!jobs?.ok||!Array.isArray(entries)||jobs.value.total_count!==2||entries.length!==2)return row;
 const gate=entries.find(x=>x.name==='gate'),deploy=entries.find(x=>x.name==='release');
 if(gate?.status!=='completed'||gate.conclusion!=='failure'||deploy?.status!=='completed'||deploy.conclusion!=='skipped')return row;
 return opsRow(label,'적용 버전 확인','과거 자동 배포 사전 검사 실패 · 실제 배포 단계 미실행 · 현재 관리자 승인 버전은 해당 실행 대상과 일치 ('+release+')',row.link,'과거 실패 기록은 유지됩니다. 미리보기 버전 일치와 실제 기능은 별도로 확인할 수 있습니다.');
}
const opsPreviewNormal="두 링크에서 version(버전)과 codeRelease(승인 SHA)가 서로 같고 codeMode가 모두 pinned이면 배포 상태가 정상입니다.";
const opsPreviewRecovery=["GitHub Actions → Promote approved Worker release에서 진행 중인 배포나 승인 대기 요청을 먼저 확인하세요. 완료 후 두 버전을 다시 비교합니다.","계속 불일치하면 최신 main의 자동 검사 및 Pages 배포 성공을 확인하세요. 두 Worker의 SHA가 다르면 자동 배포가 차단되므로 수동 복구가 필요합니다. Cloudflare에서 이전 정상 버전·SHA를 기록하고, 동일한 호환 Worker 소스인지 확인한 뒤 Settings → Variables and Secrets → CODE_RELEASE_SHA를 동일한 검증 완료 SHA로 설정합니다.","version 자체가 다르면 해당 검증 SHA의 auth-worker.js 원본을 두 Worker에 먼저 호환 배포합니다. 기존 Secrets는 유지하고 CODE_RELEASE_SHA를 비우지 마세요. 두 버전 링크를 다시 확인합니다."];
// Pages calls the same validation workflow before deploying. Only an exact-main
// success can replace an older successful standalone validation; never hide a
// current failure or a running validation. No additional API request is needed.
function opsUsePagesValidation(rows){
 const check=rows.find(r=>r.label==='자동 코드·데이터 검사'),pages=rows.find(r=>r.label==='공개 홈페이지 배포');
 if(!check||!pages||check.state!=='확인 필요'||!check.detail.startsWith('최근 실행은 성공했으나 현재 main과의 일치 미확인')||pages.state!=='실행 성공')return rows;
 return rows.map(r=>r!==check?r:{...check,state:'실행 성공',detail:'최신 main 배포 검사 성공 (공개 홈페이지 배포 내부 검사)'+pages.detail.replace(/^최근 실행 성공/,''),link:pages.link,lastSuccess:pages.lastSuccess,action:'공개 홈페이지 배포 과정에서 변경 범위에 맞는 자동 검사를 통과했습니다. 별도의 검사 재실행은 필요하지 않습니다.'});
}
async function opsCollect(){
 const now=Date.now();
 const [version,session,ref,workflows]=await Promise.all([opsFetch('/version'),opsFetch('/session',false),opsFetch(opsApi+'/git/ref/heads/main'),opsFetch(opsApi+'/actions/workflows?per_page=100')]);
 const head=opsSha(ref.value?.object?.sha),release=opsSha(version.value?.codeRelease);
 const workerVersion=version.ok&&typeof version.value?.version==='string'&&/^anml-auth-v\d{1,4}(?:-[a-z0-9-]{1,80})?$/.test(version.value.version)?version.value.version:'미확인';
 const rows=[
  opsRow('공개 홈페이지','직접 확인','브라우저에서 실제 공개 페이지 열기',opsLinks.site,'페이지 표시와 최근 변경 반영을 확인하세요.'),
  opsRow('관리자 인증',session.ok?'응답 정상':session.status===401||session.status===403?'조치 필요':'미확인',session.ok?'현재 세션 응답 성공':opsFailure(session),opsLinks.auth,'필요 시 다시 로그인하세요. 저장·권한 회수 검증은 별도입니다.'),
  opsRow('Auth Worker 승인 버전',version.ok&&release&&version.value?.codeMode==='pinned'?'응답 정상':'미확인',release?'고정 버전 '+release:'승인 버전을 확인할 수 없음',opsLinks.auth,'버전 링크에서 codeMode와 codeRelease를 확인하세요.'),
  opsRow('Preview Worker','직접 확인','미리보기 버전은 직접 비교합니다.',opsLinks.preview,[opsPreviewNormal,'불일치 시 해결 방법: '+opsPreviewRecovery.join(' / '),'운영 승인 체크리스트: '+opsRepo+'/blob/main/README.md#v26-이후-운영-승인-체크리스트'].join(' ')),
  opsRow('GitHub 저장소',head?'응답 정상':'미확인',head?'현재 main '+head:opsFailure(ref),opsRepo,'저장소와 접근 상태를 확인하세요.')
 ];
 const available=Array.isArray(workflows.value?.workflows)?workflows.value.workflows:[];
 const runRows=await Promise.all(opsDefs.map(async ([label,pattern,exact])=>{
  const matches=available.filter(w=>typeof w?.name==='string'&&pattern.test(w.name)&&Number.isSafeInteger(w.id)&&w.id>0);
  if(matches.length!==1)return opsRow(label,'미확인',workflows.ok?'대상 워크플로를 유일하게 찾지 못함':opsFailure(workflows),opsLinks.actions,'GitHub 실행 기록에서 직접 확인하세요.');
  const id=matches[0].id;
  const runs=await opsFetch(opsApi+'/actions/workflows/'+id+'/runs?branch=main&per_page=20');
  if(!runs.ok||!Array.isArray(runs.value?.workflow_runs))return opsRow(label,'미확인',opsFailure(runs),opsLinks.actions,'GitHub 실행 기록에서 직접 확인하세요.');
  const entries=runs.value.workflow_runs.slice(0,20).filter(r=>r&&typeof r==='object'),run=entries[0];
  const failed=run?.status==='completed'&&opsFailed.has(run.conclusion);
  const jobs=failed&&Number.isSafeInteger(run.id)&&run.id>0?await opsFetch(opsApi+'/actions/runs/'+run.id+'/jobs?filter=latest&per_page=100'):null;
  const row=await opsDeploymentRun(label,run,head,exact,opsLinks.actions,version.ok&&version.value?.codeMode==='pinned'?release:'',jobs);
  const good=entries.filter(r=>r.status==='completed'&&r.conclusion==='success'&&opsCompletionTime(r)).sort((a,b)=>Date.parse(opsCompletionTime(b))-Date.parse(opsCompletionTime(a)))[0];
  row.lastSuccess=good?opsCompletionTime(good)+(Number.isSafeInteger(good.id)&&good.id>0?' · '+opsRepo+'/actions/runs/'+good.id:''):'최근 20건 내 확인되지 않음';
  if(failed)row.failure=opsJobFailures(jobs);
  const schedule=opsScheduleInfo(label,entries,now);
  if(schedule){
   row.schedule=schedule.detail;
   if(schedule.overdue){
    row.scheduleWarning='예정 시각과 유예 시간이 지났으나 최근 20건에서 해당 정기 실행 기록이 확인되지 않습니다. 수동 성공과 정기 실행은 별개입니다.';
    if(row.state==='실행 성공'){row.state='확인 필요';row.action='Actions에서 예약 실행 기록 및 활성화 여부를 확인하세요. 지연·조회 한도 가능성이 있으며 장애 확정은 아닙니다.'}
   }
  }
  return row;
 }));
 rows.push(...opsUsePagesValidation(runRows),opsRow('Drive 실제 파일·보조 백업','직접 확인','주 백업: ANML21-Backups-GitHub / 보조: ANML21-Backups (Apps Script)',opsLinks.drive,'필요할 때 실제 Drive 백업 파일과 Apps Script 실행 기록을 확인하세요. 주 백업: 주간·최근 12개 / 보조: 매월 1일 06~07시 KST·최근 3개. 보조 백업의 실행·실제 파일은 자동 조회하지 않습니다.'));
 return {checked:new Date(now).toISOString(),head,release,workerVersion,rows};
}
const opsFriendly={
 '공개 홈페이지':['공개 홈페이지 보기','홈페이지를 열어 최근 수정한 내용과 화면을 확인하세요.','홈페이지 열기'],
 '관리자 인증':['관리자 로그인','현재 로그인 상태를 확인합니다. 문제가 있으면 GitHub 계정을 확인하고 다시 로그인하세요.','인증 정보 보기'],
 'Auth Worker 승인 버전':['관리자 기능 적용 상태','관리자 기능에 적용된 승인 버전을 확인합니다.','버전 정보 보기'],
 'Preview Worker':['미리보기 상태','아래 두 링크를 열어 버전과 승인 SHA를 비교하세요.','미리보기 버전 보기'],
 'GitHub 저장소':['홈페이지 원본 연결','홈페이지 원본 저장소에서 정보를 읽어올 수 있는지 확인합니다.','원본 저장소 열기'],
 '자동 코드·데이터 검사':['홈페이지 오류 자동 검사','최근 수정한 홈페이지가 자동 검사를 통과했는지 확인합니다.','검사 결과 보기'],
 '공개 홈페이지 배포':['공개 홈페이지 반영','최근 수정 내용의 공개 홈페이지 배포 결과를 확인합니다.','반영 결과 보기'],
 '관리자 코드 승인·배포':['관리자 기능 변경 승인','관리자 기능 변경을 승인하거나 최근 승인 절차를 확인합니다.','승인·실행 화면 열기'],
 '논문 DOI 자동 갱신':['논문 정보 자동 갱신','논문 정보 자동 갱신의 최근 실행을 확인합니다.','갱신 결과 보기'],
 'OpenAlex 지표 자동 갱신':['인용 지표 자동 갱신','OpenAlex 인용 지표의 최근 갱신 실행을 확인합니다.','갱신 결과 보기'],
 '주 백업 (GitHub Actions)':['홈페이지·수정 이력 자동 백업','매주 일요일 03:15에 홈페이지 파일과 수정 이력을 Drive에 저장하고 복원 가능성을 검사합니다. 최근 검증된 복구 지점 12개를 보존합니다.','백업 실행 기록 보기'],
 'Drive 실제 파일·보조 백업':['Google Drive 백업 파일','ANML21-Backups-GitHub(주 백업)와 ANML21-Backups(Apps Script)의 실제 파일을 필요할 때 확인하세요.','Google Drive 열기']
};
function opsGroup(r){
 if(r.state==='조치 필요'||r.state==='대기·진행'||r.state==='확인 필요')return 'action';
 if(r.state==='직접 확인')return 'periodic';
 if(r.state==='미확인')return 'check';
 return 'ok';
}
function opsUserStatus(r){
 if(r.state==='적용 버전 확인')return '관리자 버전 적용 확인';
 if(r.state==='응답 정상')return '응답 확인';
 if(r.state==='실행 성공')return r.label==='관리자 코드 승인·배포'?'최근 절차 완료':'최근 실행 성공';
 if(r.state==='대기·진행')return r.detail.startsWith('승인 또는')?'승인 대기 가능':'진행 중';
 if(r.state==='조치 필요')return '오류 확인 필요';
 if(r.state==='확인 필요')return '결과 확인 필요';
 if(r.state==='직접 확인')return '수시 점검';
 return '자동 확인 불가';
}
function opsCard(r){
 const [name,description,linkLabel]=opsFriendly[r.label]||[r.label,r.action,'관련 화면 열기'];
 const card=el('div','ops-item');card.dataset.group=opsGroup(r);
 const head=el('div','ops-item-head'),label=el('strong','',name),status=el('span','ops-state',opsUserStatus(r));head.append(label,status);
 const link=el('a','ops-link',linkLabel+' ↗');link.href=r.link;link.target='_blank';link.rel='noopener noreferrer';
 let action=description;
 if(r.state==='적용 버전 확인')action='이전 자동 배포는 시작 전에 중단됐지만 해당 관리자 버전은 이미 적용되어 있습니다. 이전 실패 기록을 다시 실행할 필요는 없습니다. 미리보기 상태는 별도 점검 항목입니다.';
 else if(r.state==='대기·진행')action=r.detail.startsWith('승인 또는')?'승인 요청이 있을 수 있습니다. 실행 화면에서 Review deployments 버튼을 확인하세요.':'작업이 진행 중입니다. 잠시 후 다시 확인하세요.';
 else if(r.state==='조치 필요')action=r.label==='관리자 인증'?'현재 로그인 권한을 확인하고 다시 로그인하세요.':r.label==='주 백업 (GitHub Actions)'?'자동 백업이 완료되지 않았습니다. 실행 기록에서 Drive 인증 또는 검증 오류를 확인하세요. 실패가 지속되면 보조 백업의 주간 실행을 임시 복구할 수 있습니다.':'최근 실행에 문제가 있습니다. 아래 실행 화면을 확인하거나 AI 상담용 정보를 복사하세요.';
 else if(r.state==='확인 필요')action=r.scheduleWarning?'정기 실행 기록을 확인하세요. 예정 시각과 유예 시간이 지났지만 최근 기록에서 찾을 수 없습니다. 장애가 확정된 것은 아닙니다.':'최근 실행이 현재 수정본과 다르거나 종료되었습니다. 최신 실행 결과를 확인하세요.';
 else if(r.state==='미확인')action='자동으로 확인하지 못했습니다. 관련 화면에서 직접 확인하세요. 이것만으로 장애라고 판단하지 않습니다.';
 const detail=el('details','ops-detail');detail.append(el('summary','','기술 정보 및 상세 안내'),el('p','',r.detail));
 if(r.lastSuccess)detail.append(el('p','','최근 성공: '+r.lastSuccess));
 if(r.failure)detail.append(el('p','','실패 단계: '+r.failure));
 if(r.schedule)detail.append(el('p','','실행 주기: '+r.schedule));
 if(r.scheduleWarning)detail.append(el('p','',r.scheduleWarning));
 if(r.label==='Preview Worker'){
  detail.append(el('p','',opsPreviewNormal),el('strong','','불일치 시 해결 방법'));
  const steps=el('ol');for(const text of opsPreviewRecovery)steps.append(el('li','',text));detail.append(steps);
  const recoveryLinks=el('p');for(const [label,url] of [['관리자 코드 승인·배포',opsRepo+'/actions/workflows/promote-worker.yml'],['Cloudflare', 'https://dash.cloudflare.com/'],['운영 승인 체크리스트',opsRepo+'/blob/main/README.md#v26-이후-운영-승인-체크리스트']]){if(recoveryLinks.childElementCount)recoveryLinks.append(document.createTextNode(' · '));const a=el('a','ops-link',label+' ↗');a.href=url;a.target='_blank';a.rel='noopener noreferrer';recoveryLinks.append(a)}detail.append(recoveryLinks);
  const authLink=el('a','ops-link','관리자 버전 보기 ↗');authLink.href=opsLinks.auth;authLink.target='_blank';authLink.rel='noopener noreferrer';
  const links=el('div','ops-preview-links');links.append(authLink,document.createTextNode(' · '),link);
  card.append(head,el('p','ops-description',action),links,detail);
 }else{detail.append(el('p','',r.action));card.append(head,el('p','ops-description',action),link,detail)}
 return card;
}
function opsRender(s){
 const root=$('opsRows');root.replaceChildren();
 const groups={action:[],check:[],ok:[],periodic:[]};for(const r of s.rows)groups[opsGroup(r)].push(r);
 const count=groups.action.length,manual=groups.check.length;
 const msg=$('opsMessage');msg.dataset.state=count||manual?'action':'ok';msg.textContent=count?'확인할 일이 '+count+'개 있습니다. 아래 항목부터 확인하세요.':manual?'즉시 조치할 문제는 확인되지 않았습니다. 자동 조회가 완료되지 않은 항목이 있습니다.':'자동 확인 결과에서 우선 조치가 필요한 항목은 없습니다.';
 msg.append(el('small','', '마지막 확인: '+new Date(s.checked).toLocaleString('ko-KR')+' · 전체 서비스 정상 보장은 아닙니다.'));
 const metrics=el('div','ops-metrics');
 for(const [n,v,key] of [['확인·조치',count,'action'],['자동 조회 불가',manual,'check'],['응답·실행 확인',groups.ok.length,'ok']]){const box=el('div','ops-metric');box.dataset.group=key;box.append(el('strong','',String(v)),el('span','',n));metrics.append(box)}
 root.append(metrics);
 if(count){const action=el('section','ops-group');action.append(el('h4','','먼저 확인할 일'));for(const r of groups.action)action.append(opsCard(r));root.append(action)}
 for(const [key,title,desc] of [['check','자동 조회가 안 된 항목','조회 제한 또는 응답 문제입니다. 실패로 판정된 것은 아닙니다.'],['ok','확인된 항목','최근 응답 또는 실행이 확인되었습니다.'],['periodic','가끔 확인하면 좋은 항목','평소에는 확인하지 않아도 됩니다. 필요할 때 홈페이지, 미리보기, 실제 백업을 점검하세요. 이미지 참조 검사는 아래 필요시 유지보수에서만 실행합니다. 위 조치 건수에는 포함되지 않습니다.']]){
  if(!groups[key].length)continue;const section=el('details','ops-group ops-fold');section.append(el('summary','',title+' ('+groups[key].length+')'),el('p','hint',desc));for(const r of groups[key])section.append(opsCard(r));root.append(section);
 }
}
function opsText(s){
 const docs=opsRepo+'/blob/main/';
 return [
  'ANML21 운영 진단 (읽기 전용) · v2','조회 시각(UTC): '+s.checked,
  'main: '+(s.head||'미확인'),'Auth 승인 SHA: '+(s.release||'미확인'),'Auth Worker 버전: '+s.workerVersion,
  '','[시스템 구성]','GitHub main: 홈페이지 코드와 데이터 원본. GitHub Pages: 공개 서비스. GitHub Actions: 검사·배포·자동 갱신·주 백업.',
  'Cloudflare Auth Worker: GitHub OAuth 로그인, 권한, 저장 API 및 관리자 화면. Preview Worker: 격리된 미리보기. 두 승인 SHA는 별도 확인.',
  '연구실 공용 Google Drive: 주 백업(검증된 ZIP+Git bundle, 주 1회·12개) 및 독립 실행 방식의 Apps Script 보조 ZIP(월 1회·3개). 같은 계정 장애에는 동시에 취약.',
  '총괄 관리자: GitHub Admin / 일반 편집자: Write 또는 Maintain / Read·Triage: 편집 불가. 일반 콘텐츠 저장과 Worker 승인 배포는 별개.',
  '','[운영·복구 문서]','비전문가용 인수인계: '+docs+'docs/operations-handover.md','운영 규정·복원 절차: '+docs+'README.md','백업 및 인증 복구: '+docs+'docs/primary-drive-backup.md','GitHub Actions: '+opsLinks.actions,'Cloudflare: https://dash.cloudflare.com/','Apps Script: '+opsLinks.script,
  '','[조회 결과]','최근 실행·성공 시각은 UTC입니다. 최근 20건 기준이며 원본 로그·인증 정보·임의 응답 본문은 포함하지 않습니다. 공개 화면·미리보기·Drive 실제 파일 및 보조 백업은 별도 확인.',
  ...s.rows.flatMap(r=>[r.label+' | '+r.state+' | '+r.detail+' | '+r.link+' | '+r.action,...(r.lastSuccess?['  최근 성공: '+r.lastSuccess]:[]),...(r.failure?['  실패 단계: '+r.failure]:[]),...(r.schedule?['  실행 주기: '+r.schedule]:[]),...(r.scheduleWarning?['  일정 확인: '+r.scheduleWarning]:[])]),
  '','[AI 상담 요청]','사용자는 프로그래밍 전문 지식이 없는 연구실 홈페이지 관리자입니다. 위 상태 및 실제 증상에 근거해 다음 원칙으로 진단해 주세요.',
  '1. 먼저 정상 기능, 현재 조치 필요, 직접 확인, 자동 조회 불가를 구분하세요. 과거 오류·일시적 지연·현재 지속 장애를 구분하고 조회 불가를 장애로 단정하지 마세요.',
  '2. 제공된 저장소, 운영 문서, 실행 링크 및 실패 단계에서 실제 원인을 확인하세요. 접근 불가 또는 근거 부족이면 추정과 확인된 사실을 구분하고 필요한 정보와 확인 방법을 안내하세요.',
  '3. 조치는 접속 링크, 화면·버튼 이름, 순서, 예상 결과를 포함해 한 단계씩 설명하세요. 필요한 경우에만 별도 브랜치와 PR을 만들고 자동 검사 후 병합·승인하세요.',
  '4. 기존 안전장치와 기능을 유지하세요. 운영 main 직접 변경, 강제 push, 운영 데이터 덮어쓰기, 비밀키 노출, 보안검사 우회, 불필요한 재구축 금지.',
  '5. 실제 문제가 없다면 수정이나 재배포를 권장하지 마세요. 인증 정보·비밀번호·전체 설정 파일을 요청하지 마세요.',
  '','추가 증상(필요 시 사용자가 입력): 어떤 화면에서 어떤 동작을 했고 무엇이 발생했는지, 오류 문구 및 시각.'
 ].join('\n');
}
async function opsRefresh(){
 if(opsRunning||sessionRole!=='owner')return;
 opsRunning=true;opsSnapshot=null;$('opsRefresh').disabled=true;$('opsCopy').disabled=true;$('opsRows').replaceChildren();$('opsDiagnostic').value='';$('opsDiagnostic').hidden=$('opsDiagnosticLabel').hidden=true;$('opsMessage').dataset.state='';$('opsMessage').textContent='운영 상태 확인 중…';
 try{const s=await opsCollect();if(sessionRole!=='owner')return;opsSnapshot=s;opsRender(s);$('opsCopy').disabled=false}
 catch{$('opsMessage').textContent='조회 실패. GitHub 실행 기록에서 직접 확인하세요.'}
 finally{opsRunning=false;$('opsRefresh').disabled=false}
}
$('opsRefresh').addEventListener('click',opsRefresh);
$('opsCopy').addEventListener('click',async()=>{
 if(sessionRole!=='owner'||!opsSnapshot)return;
 const value=opsText(opsSnapshot);
 try{await navigator.clipboard.writeText(value);notify('AI 상담용 진단 정보 복사 완료 · 인증 정보 및 원본 로그 제외','success')}
 catch{const field=$('opsDiagnostic');field.value=value;field.hidden=$('opsDiagnosticLabel').hidden=false;field.focus();field.select();notify('자동 복사가 제한되었습니다. 선택된 내용을 직접 복사하세요.')}
});


function boardValues(){const v=Object.fromEntries(Object.entries(boardFields).map(([k,id])=>[k,$(id).value.trim()]));if(module==='gallery'){delete v.time;delete v.speaker;delete v.affiliation;delete v.venue;v.images=boardPhotos.map(p=>p.path)}return v}
function boardChanged(){return boardBaseline!==null&&(JSON.stringify(boardValues())!==boardBaseline||boardPhotos.some(p=>p.data))}
function clearBoard(){boardSelected=null;boardBaseline=null;boardPhotos=[];$('boardPhotos').value='';$('boardEditor').hidden=true;$('boardEmpty').hidden=false;$('boardPhotoList').replaceChildren()}
function renderBoardList(){if(!records||!isBoard(module))return;const missing=module==='gallery'?records.gallery.filter(r=>String(r.id).startsWith('legacy-')&&r.images?.length&&!safeCover(r.thumbnail)).length:0;$('galleryThumbWrap').hidden=missing===0;$('galleryThumbs').disabled=!missing;$('galleryThumbProgress').textContent='썸네일 미생성 기존 앨범: '+missing+'개';const q=normalize($('boardSearch').value);const all=records[module].slice().sort((a,b)=>b.date.localeCompare(a.date)||String(a.id).localeCompare(String(b.id)));const filtered=all.filter(r=>(!q||adminSearchText(r,()=>JSON.stringify(r)).includes(q)));$('stats').textContent='전체 '+all.length+'건';$('boardCount').textContent=filtered.length+'건';const frag=adminListRows('boardList');for(const r of filtered){frag.row(recordKey(module,r.id),r,boardSelected===r.id,()=>{const btn=el('button','paper-row');btn.type='button';btn.append(el('span','muted',r.date+(r.time?' · '+r.time:'')),el('span','name',r.titleKo||r.titleEn),el('span','muted',module==='gallery'?(r.images||[]).length+'장':[r.speaker,r.venue].filter(Boolean).join(' · ')));btn.dataset.draftKey=recordKey(module,r.id);btn.addEventListener('click',()=>boardChoose(r.id));return btn})}appendNewDraftRows(frag,module);frag.finish()}
function boardChoose(id,force=false){if(busy||!isBoard(module)||(!force&&!beginRecordSelection(id==='new'||id===null?'':recordKey(module,id))))return;activeRecordDraftKey=id===null?'':id==='new'?module+':new:'+crypto.randomUUID():recordKey(module,id);clearBoard();if(id===null){renderBoardList();return}const r=records[module].find(x=>x.id===id);if(id!=='new'&&!r){renderBoardList();return}boardSelected=id;for(const [k,input] of Object.entries(boardFields))$(input).value=r?.[k]|| (k==='date'?todaySeoul():'');boardPhotos=module==='gallery'?(r?.images||[]).filter(safeCover).map(path=>({path})):[];$('boardTimeField').hidden=module==='gallery';$('boardSeminarFields').hidden=module==='gallery';$('boardGalleryFields').hidden=module!=='gallery';$('boardHeading').textContent=(id==='new'?'신규 ':'')+(module==='gallery'?'앨범 편집':'세미나 편집');$('boardEditor').hidden=false;$('boardEmpty').hidden=true;$('boardDelete').disabled=id==='new';boardBaseline=JSON.stringify(boardValues());renderBoardPhotos();renderBoardList();updateBoard()}
function updateBoard(){if(boardSelected===null)return;$('boardDirty').textContent=boardChanged()?'저장되지 않은 변경사항':'';$('boardSave').disabled=busy||(boardSelected!=='new'&&!boardChanged())}
function renderBoardPhotos(){const frag=document.createDocumentFragment();boardPhotos.forEach((p,i)=>{const box=el('div','board-photo'),im=el('img');im.src=p.data||previewAsset(p.path);im.alt='사진 '+(i+1);const buttons=el('div','row');for(const [label,action,disabled] of [['←',()=>{[boardPhotos[i-1],boardPhotos[i]]=[boardPhotos[i],boardPhotos[i-1]]},i===0],['→',()=>{[boardPhotos[i+1],boardPhotos[i]]=[boardPhotos[i],boardPhotos[i+1]]},i===boardPhotos.length-1],['삭제',()=>boardPhotos.splice(i,1),false]]){const b=el('button','',label);b.type='button';b.disabled=disabled;b.setAttribute('aria-label',label==='←'?'앞으로 이동':label==='→'?'뒤로 이동':'사진 삭제');b.addEventListener('click',()=>{if(busy)return;action();renderBoardPhotos();updateBoard()});buttons.append(b)}box.append(im,el('small','',(i===0?'대표 사진':'사진 '+(i+1))+(p.data?' · '+Math.ceil(imageByteLength(p.data)/1000)+'KB':'')),buttons);bindAdminReorder(box,boardPhotos,i,()=>{renderBoardPhotos();updateBoard()},{grid:true});frag.append(box)});$('boardPhotoList').replaceChildren(frag)}
function imageByteLength(data){const b=data.split(',')[1]||'';return Math.floor(b.length*3/4)-(b.endsWith('==')?2:b.endsWith('=')?1:0)}
async function addBoardPhotos(incoming){
 const files=Array.from(incoming||$('boardPhotos').files);$('boardPhotos').value='';
 if(!files.length||busy||module!=='gallery'||boardSelected===null)return;
 if(boardPhotos.length+files.length>30){notify('한 앨범당 사진은 최대 30장입니다.','error');return}
 setBusy(true);try{const additions=[];for(const f of files){const data=await optimizeUpload(f,'gallery');additions.push({path:'covers/gallery-'+crypto.randomUUID()+'.webp',data})}boardPhotos.push(...additions);notify('WebP 사진 '+additions.length+'장 준비 완료. 저장 시 반영됩니다.','success')}catch(e){notify(e.message,'error')}finally{setBusy(false);renderBoardPhotos();updateBoard()}
}

async function makeGalleryThumb(path,dataUrl=''){
 if(!safeCover(path))throw Error('잘못된 사진 경로');
 let blob;if(dataUrl){const [header,base64]=dataUrl.split(',');blob=new Blob([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],{type:header.split(':')[1].split(';')[0]})}else{const resp=await fetch(adminAsset(path),{cache:'no-cache'});if(!resp.ok)throw Error('사진 불러오기 실패: '+path);blob=await resp.blob()}
 const bmp=await createImageBitmap(blob);try{const scale=Math.min(1,480/Math.max(bmp.width,bmp.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bmp.width*scale));canvas.height=Math.max(1,Math.round(bmp.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bmp,0,0,canvas.width,canvas.height);let data=canvas.toDataURL('image/webp',.8),ext='webp';if(!data.startsWith('data:image/webp;base64,')){data=canvas.toDataURL('image/jpeg',.8);ext='jpg'}return {path:'covers/thumb-'+path.split('/').pop().replace(/\.[^.]+$/,'')+'.'+ext,data}}finally{bmp.close()}
}
async function backfillGalleryThumbs(){
 if(busy||module!=='gallery'||!records)return;if(parkedAdminDrafts.size){notify('다른 메뉴의 변경사항을 먼저 저장하거나 취소하세요.','error');return}if(!discardOK())return;const count=records.gallery.filter(r=>String(r.id).startsWith('legacy-')&&r.images?.length&&!safeCover(r.thumbnail)).length;if(!count||!confirm('기존 '+count+'개 앨범의 목록용 썸네일을 생성할까요? 원본 사진은 변경하지 않습니다.'))return;setBusy(true);let commit='';const progress=$('galleryThumbProgress');try{const latest=await readLatest();if(latest.sha!==sourceSha)throw Error('최신 데이터를 다시 불러오세요.');const next=latest.data,rows=next.gallery.filter(r=>String(r.id).startsWith('legacy-')&&r.images?.length&&!safeCover(r.thumbnail)),images=[];let i=0;for(const r of rows){progress.textContent='썸네일 생성 '+(++i)+' / '+rows.length;const thumb=await makeGalleryThumb(r.images[0]);r.thumbnail=thumb.path;images.push(thumb)}progress.textContent='GitHub에 썸네일 저장 중…';commit=await commitData(next,latest,'Generate '+images.length+' gallery thumbnails',images);install(await readLatest());setBusy(false);boardChoose(null,true);notify('썸네일 '+images.length+'개 생성 완료.','success',commit)}catch(e){notify(e.message,'error',commit);progress.textContent=batchRefresh?.direct?'저장 결과 확인 중 · 최신 데이터 불러오기':e.message}finally{setBusy(false);updateBoard()}}
$('galleryThumbs').addEventListener('click',backfillGalleryThumbs);

async function saveBoard(remove=false,preparation=null){const {prep,report}=savePreparationContext(preparation);if(remove&&!prep&&parkedAdminDrafts.size){notify('다른 메뉴에 작성 중인 변경사항을 먼저 저장 또는 취소한 뒤 삭제하세요.','error');return;}if(busy||!isBoard(module)||boardSelected===null)return;const kind=module,id=boardSelected,v=boardValues(),fresh=id==='new';if(remove&&fresh)return;if(!remove&&(!validNewsDate(v.date)||v.date.length!==10||(!v.titleKo&&!v.titleEn)||(kind==='gallery'&&!v.images.length))){report('정확한 날짜와 한글 또는 영문 제목을 입력하세요. 갤러리는 사진이 한 장 이상 필요합니다.','error');return}if(!prep&&!confirm(remove?'선택한 항목을 공개 홈페이지에서 삭제할까요?':'공개 홈페이지에 반영할까요?'))return;if(!prep){publishBegin();publishJob.writing=true;setBusy(true);}report('GitHub에 저장 중…');let committed='';try{const latest=prep?prep.latest:await readLatest();assertAdminWriteScope(latest);const next=latest.data,key=fresh?crypto.randomUUID():id,uploads=remove?[]:boardPhotos.filter(p=>p.data);if(remove)next[kind]=next[kind].filter(r=>r.id!==id);else{const entry={id:key,...v};if(kind==='gallery'){const old=next.gallery.find(r=>r.id===id),first=boardPhotos[0];if(first&&(!old||old.images?.[0]!==first.path||!safeCover(old.thumbnail))){const thumb=await makeGalleryThumb(first.path,first.data||'');entry.thumbnail=thumb.path;uploads.push(thumb)}}if(fresh)next[kind].unshift(entry);else{const i=next[kind].findIndex(r=>r.id===id);if(i<0)throw Error('항목이 존재하지 않습니다.');next[kind][i]={...next[kind][i],...entry}}}if(recordPreparedSave(prep,latest.data,uploads))return;committed=await commitData(next,latest,(remove?'Delete':fresh?'Add':'Update')+' '+kind+' entry',uploads);install(await readLatest());setBusy(false);boardChoose(remove?null:key,true);report('저장 완료. GitHub Pages 배포 후 반영됩니다.','success',committed)}catch(e){report(committed?'커밋은 생성됐지만 재조회하지 못했습니다. 최신 데이터를 불러오세요. '+e.message:e.message,'error',committed)}finally{if(!prep)setBusy(false);updateBoard()}}



$('boardSearch').addEventListener('input',renderBoardList);$('boardAdd').addEventListener('click',()=>boardChoose('new'));$('boardReset').addEventListener('click',()=>{if(discardOK())boardChoose(boardSelected,true)});$('boardPhotos').addEventListener('change',()=>addBoardPhotos());
const photoDrop=$('boardPhotoDrop');let photoDragDepth=0;
function acceptsPhotoDrop(){return !busy&&module==='gallery'&&boardSelected!==null&&!$('boardEditor').hidden}
function fileDrag(e){return Array.from(e.dataTransfer?.types||[]).includes('Files')}
function resetPhotoDrop(){photoDragDepth=0;photoDrop.classList.remove('drag-active')}
photoDrop.addEventListener('dragenter',e=>{if(!fileDrag(e))return;e.preventDefault();if(!acceptsPhotoDrop())return;photoDragDepth++;photoDrop.classList.add('drag-active')});
photoDrop.addEventListener('dragover',e=>{if(!fileDrag(e))return;e.preventDefault();e.dataTransfer.dropEffect=acceptsPhotoDrop()?'copy':'none';if(acceptsPhotoDrop())photoDrop.classList.add('drag-active')});
photoDrop.addEventListener('dragleave',e=>{if(!fileDrag(e)&&!photoDragDepth)return;photoDragDepth=Math.max(0,photoDragDepth-1);if(!photoDragDepth||!photoDrop.contains(e.relatedTarget))resetPhotoDrop()});
photoDrop.addEventListener('drop',e=>{if(!fileDrag(e)&&!e.dataTransfer?.files?.length)return;e.preventDefault();resetPhotoDrop();if(acceptsPhotoDrop())addBoardPhotos(e.dataTransfer.files)});
document.addEventListener('dragover',e=>{if(module==='gallery'&&fileDrag(e)&&!photoDrop.contains(e.target)){e.preventDefault();e.dataTransfer.dropEffect='none'}});
document.addEventListener('drop',e=>{if(module==='gallery'&&(fileDrag(e)||e.dataTransfer?.files?.length)&&!photoDrop.contains(e.target)){e.preventDefault();resetPhotoDrop()}});
$('boardSave').addEventListener('click',()=>saveBoard());$('boardDelete').addEventListener('click',()=>saveBoard(true));for(const id of Object.values(boardFields))$(id).addEventListener('input',updateBoard);


const homeSectionNames={research:'연구단 및 연구 분야',featured:'대표 연구 성과',updates:'공지·소식 / 최근 논문',impact:'연구 실적 지표',people:'구성원 및 갤러리'};
const homeDefaultOrder=Object.keys(homeSectionNames);
let homeDraft=null,homeBaseline='',homeImages=new Map(),homeGalleryAlbum='',homeGalleryImage='';
const homeNewsKey=r=>String(r.id||r.legacyId||'');
const homePapers=()=>records.publications.filter(p=>['published','in press'].includes(p.status)).sort((a,b)=>b.num-a.num);
const homeNews=()=>records.news.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date)));
const homeAlbums=()=>records.gallery.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date)));
function clearHome(){homeDraft=null;homeBaseline='';homeImages.clear();homeGalleryAlbum='';homeGalleryImage='';$('homeFields').replaceChildren()}
const homeHeroDefaults={"eyebrowEn":"YONSEI UNIVERSITY","eyebrowKo":"연세대학교","titleEn":"Advanced Nano-energy Materials Laboratory 21","titleKo":"나노에너지신소재연구실","introEn":"Our research focuses on the design of functional nanomaterials through precise control of their atomic and electronic structures. By understanding structure–property relationships, we develop advanced materials for energy storage and conversion.","introKo":"원자 및 전자구조의 정밀한 제어를 기반으로 기능성 나노소재를 설계합니다. 소재의 구조–물성 상관관계에 대한 이해를 바탕으로 에너지 저장 및 전환을 위한 차세대 소재를 개발합니다.","taglineEn":"Engineering materials at the atomic scale.","taglineKo":"원자 수준의 구조 제어로 에너지 소재를 설계합니다.","linkEn":"Explore our research","linkKo":"연구 분야 살펴보기","image":"covers/hero-defectronics.webp"},homeResearchDefaults={"kickerEn":"LEADING RESEARCH PROGRAM","kickerKo":"리더연구과제 수행 연구단","title":"Research Institute for Defectronics Energy Materials","titleKo":"디펙트로닉스 에너지소재 연구단","leadEn":"Investigating how lattice defects govern catalytic reactivity and selectivity.","leadKo":"격자결함이 촉매 반응성과 선택성을 결정하는 원리를 탐구합니다.","descriptionEn":"From the design of low-dimensional nanomaterials and the understanding of structure–property relationships to materials for energy storage and conversion.","descriptionKo":"저차원 나노소재의 설계와 구조–물성 상관관계 규명을 기반으로 에너지 저장 및 전환 소재를 개발합니다.","areas":[{"titleEn":"Energy Storage","titleKo":"에너지 저장 소재","descriptionEn":"Electrode and interfacial materials for rechargeable batteries and other electrochemical energy storage systems.","descriptionKo":"이차전지 및 전기화학 에너지 저장 시스템을 위한 전극·계면 소재를 연구합니다."},{"titleEn":"Energy Conversion","titleKo":"에너지 전환 소재","descriptionEn":"Photocatalytic and electrocatalytic materials for sustainable chemical transformations and energy conversion.","descriptionKo":"지속 가능한 화학 반응과 에너지 전환을 위한 광촉매 및 전기화학 촉매 소재를 연구합니다."},{"titleEn":"Functional Nanomaterials","titleKo":"기능성 나노소재","descriptionEn":"Two-dimensional nanosheets, hybrid materials, and structure–property relationships in functional nanostructures.","descriptionKo":"이차원 나노시트, 나노혼성체 및 기능성 나노구조체의 구조–물성 상관관계를 연구합니다."}]},homeFontGroups=[["display","페이지 대제목"],["heading","섹션 제목·주요 숫자"],["item","개별 항목 제목"],["body","본문·설명"],["meta","저자·서지정보·보조 정보"],["nav","메뉴·링크·버튼"]];
function homeTextDefaults(base,saved){return Object.fromEntries(Object.entries(base).filter(([,v])=>typeof v==='string').map(([k,v])=>[k,typeof saved?.[k]==='string'&&saved[k].trim()?saved[k]:v]))}
const homeFontBasePx={display:43.2,heading:28.8,item:18,body:17.1,meta:15.3,nav:14.4};
const homeFontLegacy={display:['display',49.68],heading:['heading',28.8],item:['item',15.84],body:['body',14.4],meta:['meta',14.4],nav:['link',14.4]};
const homeFontReferences={display:'상세 페이지 대제목 · 메인 배너 연동',heading:'PC 섹션 제목 · 교수 이름·연도·실적 숫자',item:'PC 논문·특허·학회·저서·카드·강의 제목',body:'PC 상세 페이지 본문 · 메인 설명',meta:'PC 저자·서지정보 · 날짜·직함·표·캡션',nav:'PC 상단·사이드 메뉴 · 이동 링크·검색·버튼'};
function homeContentDefaults(saved){const hero=homeTextDefaults(homeHeroDefaults,saved.hero),research=homeTextDefaults(homeResearchDefaults,saved.research);hero.image=safeCover(hero.image)||homeHeroDefaults.image;research.areas=(Array.isArray(saved.research?.areas)&&saved.research.areas.length?saved.research.areas:homeResearchDefaults.areas).slice(0,6).map(v=>homeTextDefaults({titleEn:'',titleKo:'',descriptionEn:'',descriptionKo:''},v));const fontSitePx=Object.fromEntries(homeFontGroups.map(([k])=>{const base=homeFontBasePx[k],px=saved.fontSitePx?.[k],[oldKey,oldBase]=homeFontLegacy[k],oldPx=saved.fontPx?.[oldKey],legacy=saved.font?.[oldKey];return [k,Number.isFinite(px)&&px>=8&&px<=100?px:Number.isFinite(oldPx)&&oldPx>=8&&oldPx<=100?Number((base*oldPx/oldBase).toFixed(4)):Number.isInteger(legacy)&&legacy>=85&&legacy<=115?Number((base*legacy/100).toFixed(4)):base]}));return {hero,research,fontSitePx}}
const homeLogoDefaults={lab:'anml21-logo-refined.svg',dem:'dem-logo-raleway.svg',symbol:'dem-logo-raleway.svg'};
function homeLogoSettings(saved){return Object.fromEntries(Object.keys(homeLogoDefaults).map(k=>[k,{img:safeCover(saved?.[k]?.img)||(k==='symbol'?safeCover(saved?.homeSymbol?.img):'')||''}]))}
function homeDefaults(saved={}){
 const order=[...new Set([...(Array.isArray(saved.order)?saved.order.filter(x=>homeDefaultOrder.includes(x)):[]),...homeDefaultOrder])];
 const list=(c={},isNews=false)=>{
  const count=Math.max(1,Math.min(6,Number.isInteger(c?.count)?c.count:3));
  const modes=isNews?['balanced','auto','highlight','lab','manual','pinned']:['auto','manual','pinned'];
  return {mode:modes.includes(c?.mode)?c.mode:isNews?'balanced':'auto',count,ids:Array.isArray(c?.ids)?[...new Set(c.ids.map(String))]:[],enabled:c?.enabled!==false,...(isNews?{highlightCount:Math.max(0,Math.min(count,Number.isInteger(c?.highlightCount)?c.highlightCount:1))}:{})}
 };
 return {version:1,...homeContentDefaults(saved),logos:homeLogoSettings(saved.logos),order,hidden:Array.isArray(saved.hidden)?saved.hidden.filter(x=>homeDefaultOrder.includes(x)):[],featured:Array.isArray(saved.featured)?saved.featured.slice(0,3).map(x=>({num:Number(x.num),image:x.image||'',titleEn:x.titleEn||'',titleKo:x.titleKo||'',noteEn:x.noteEn||'',noteKo:x.noteKo||'',show:homeFeatureVisibility(x.show)})):null,news:list(saved.news,true),recent:list(saved.recent),gallery:{enabled:saved.gallery?.enabled!==false,photos:Array.isArray(saved.gallery?.photos)?saved.gallery.photos.slice(0,10).map(r=>({albumId:String(r.albumId||''),image:r.image||''})):saved.gallery?.albumId?[{albumId:String(saved.gallery.albumId),image:saved.gallery.image||homeAlbums().find(a=>String(a.id)===String(saved.gallery.albumId))?.images?.[0]||''}]:[]}}
}
function homeSectionLabels(saved={}){return Object.fromEntries(siteLabelCatalog.filter(([group])=>group==='메인 페이지').map(([,key,en,ko])=>{const v=saved?.[key];return [key,{en:typeof v?.en==='string'&&v.en.trim()?v.en:en,ko:typeof v?.ko==='string'&&v.ko.trim()?v.ko:ko}]}))}
// Citation settings belong to the professor record, never to homepage JSON.
function homeSettingsDraft(p){const d={...homeDefaults(p.homepage||{}),sectionLabels:homeSectionLabels(p.siteLabels)};if(p.citationMetrics!==undefined)d.citationMetrics=draftCopy(p.citationMetrics);return d}
function renderHomeSectionLabels(parent,items){const section=adminRolePanel(parent,'edit','섹션 제목 및 문구','home-section-labels'),fields=el('div','fields');section.append(el('p','hint','이 메인페이지 섹션에 표시되는 한글·영문 제목을 편집합니다.'),fields);for(const [key,label] of items){const v=homeDraft.sectionLabels[key];for(const [lang,name] of [['ko','한글'],['en','영문']]){const input=homeInput(fields,label+' ('+name+')',v[lang],x=>v[lang]=x);input.dataset.adminRequired='1';input.maxLength=240}}}
function homeChanged(){return !!homeDraft&&JSON.stringify(homeDraft)!==homeBaseline}
function homeStatus(){if(module!=='home')return;$('homeDirty').textContent=homeChanged()?'저장되지 않은 변경사항':'';$('homeSave').disabled=busy||!homeChanged()}
function homeButton(text,fn,disabled=false){const b=el('button',/^(제거|삭제|전용 이미지 연결 해제)$/.test(text)?'admin-danger-action':'',text);b.type='button';b.disabled=disabled;b.addEventListener('click',()=>{if(!busy)fn()});return b}
function homeBlock(root,title,hint){const d=el('details','home-config-block'),b=el('div','admin-accordion-body');d.append(adminAccordionSummary(title),b);if(hint)b.append(el('p','hint',hint));root.append(d);const key=({'홈페이지 공통 로고':'logos','메인 배너':'hero','연구단 및 연구 분야':'research','전체 홈페이지 글자 크기 (px)':'font','섹션 표시 및 순서':'order','대표 연구 성과':'featured','공지 및 소식':'news','최근 논문':'recent','연구실 사진 슬라이드쇼':'gallery','구성원 및 갤러리':'gallery','연구 실적 지표':'impact'})[title];if(key)bindVisualTarget(d,'home:'+key);return b}
function homeCheck(parent,label,checked,fn){const l=el('label','home-config-inline'),input=el('input');input.type='checkbox';input.checked=checked;l.append(input,document.createTextNode(label));input.addEventListener('change',()=>{fn(input.checked);homeStatus()});parent.append(l);return input}
function homeSelect(parent,label,opts,value,fn){const w=el('div'),l=el('label','',label),sel=el('select');for(const [v,t] of opts){const o=el('option','',t);o.value=String(v);sel.append(o)}sel.value=String(value);if(sel.selectedIndex<0)sel.selectedIndex=0;l.append(sel);w.append(l);parent.append(w);sel.addEventListener('change',()=>fn(sel.value));return sel}
function homeInput(parent,label,value,fn,area=false){const w=el('div'),l=el('label','',label),input=el(area?'textarea':'input');input.value=value||'';if(!label.includes('선택')&&/^(대학명|연구실 명칭|연구 소개|연구단 유형|리더연구과제 핵심 소개|연구단 명칭|제목|설명)/.test(label))input.dataset.adminRequired='1';if(area)input.rows=2;l.append(input);w.append(l);parent.append(w);input.addEventListener('input',()=>{fn(input.value);homeStatus()});if(!/URL|파일 경로/.test(label))attachInlineEditor(input,area);return input}
function homeMove(arr,i,delta){const j=i+delta;if(j<0||j>=arr.length)return;[arr[i],arr[j]]=[arr[j],arr[i]];renderHome()}
function homeRow(parent,arr,i,title,remove=true){const row=el('div','home-config-row');row.append(el('strong','',title),homeButton('↑',()=>homeMove(arr,i,-1),i===0),homeButton('↓',()=>homeMove(arr,i,1),i===arr.length-1));if(remove)row.append(homeButton('제거',()=>{arr.splice(i,1);renderHome()}));parent.append(row);bindAdminReorder(parent.classList.contains('home-config-feature')?parent:row,arr,i,renderHome);return row}
function homePicker(parent,rows,key,label,onAdd,excluded=[],maxed=false){const w=el('div','home-config-pick'),q=el('input'),select=el('select');q.type='search';q.placeholder='제목·연도·저널 검색';q.setAttribute('aria-label','항목 검색');select.setAttribute('aria-label','상세 페이지 목록');const add=homeButton('+ 선택',()=>{if(select.value)onAdd(select.value)},maxed);function fill(){const term=normalize(q.value),current=select.value;select.replaceChildren();const placeholder=el('option','','목록에서 선택');placeholder.value='';select.append(placeholder);for(const r of rows){const id=String(key(r)),name=label(r);if(!id||excluded.map(String).includes(id)||!normalize(name).includes(term))continue;const o=el('option','',name);o.value=id;select.append(o)}if([...select.options].some(o=>o.value===current))select.value=current;add.disabled=maxed||!select.value}q.addEventListener('input',fill);select.addEventListener('change',()=>add.disabled=maxed||!select.value);w.append(q,select,add);parent.append(w);fill()}
const homeFeatureFields=[['title','논문 제목',true],['authors','저자',true],['journal','저널명',true],['impact','Impact Factor',true],['date','출판일',true],['publisher','출판사',false],['citation','권·호·페이지 / Article number',false],['note','핵심 성과 설명',true],['link','논문 보기 링크',true]];
function homeFeatureVisibility(saved){const show=Object.fromEntries(homeFeatureFields.map(([key,,def])=>[key,typeof saved?.[key]==='boolean'?saved[key]:def]));if(show.date&&saved?.dateYearOnly===true)show.dateYearOnly=true;return show}
function homePaperLabel(p){return '#'+p.num+' · '+p.year+' · '+p.journal+' · '+p.title}
/* BEGIN FEATURED PUBLICATION METADATA */
function featuredPublicationMetadata(p, options) {
 const enabled = key => typeof options?.[key] !== 'boolean' || options[key];
 const value = key => enabled(key) ? String(p[key] ?? '').trim() : '';
 const journal = value('journal');
 const impact = value('impact');
 let date = '';
 if (enabled('date')) {
  date = String(p.date || p.dateLabel || p.year || '').replace(/[-/]/g, '.').trim();
  if (options?.dateYearOnly === true) {
   date = date.match(/(?:^|\D)((?:19|20)\d{2})(?!\d)/)?.[1]
    || String(p.year ?? '').match(/^(?:19|20)\d{2}$/)?.[0] || '';
  }
 }
 const impactLabel = impact ? 'IF=' + impact : '';
 const journalLine = journal && impactLabel ? journal + ' (' + impactLabel + ')' : journal || impactLabel;
 return {journalLine, date};
}
/* END FEATURED PUBLICATION METADATA */
function homeFeatureLink(p){try{const u=new URL(p.url);if(['http:','https:'].includes(u.protocol))return u.href}catch{}return adminPublicOrigin()+'/section.html?view=paper#paper-'+p.num}
function homeFeatureSource(box,p){
 const panel=el('section','home-feature-source'),dl=el('dl');panel.append(el('h4','','원본 논문 정보 · 자동 연동'),dl);
 function add(label,value,render){const dd=el('dd');if(render)render(dd);else dd.textContent=String(value||'미등록');dl.append(el('dt','',label),dd)}
 add('논문 제목','',dd=>renderTitle(dd,p));add('저자',p.authors);add('저널명',p.journal);add('IF',p.impact);add('출판일',featuredPublicationMetadata(p).date);add('출판사',p.publisher);add('서지 정보',p.citation);add('원본 비고',p.note);
 add('논문 링크','',dd=>{const a=el('a','','원문 또는 논문 목록 열기 ↗');a.href=homeFeatureLink(p);a.target='_blank';a.rel='noopener noreferrer';dd.append(a)});
 panel.append(el('p','hint','논문 관리에서 수정한 원본 정보는 대표 연구 성과에도 자동으로 반영됩니다.'));box.append(panel)
}
function homeFeaturePreview(box,p,r,data){
 const panel=el('section','home-feature-preview'),head=el('div','row'),lang=el('select'),img=el('img','preview-image'),meta=el('div','preview-meta'),title=el('div','preview-title'),authors=el('div','preview-authors'),note=el('p','preview-note'),bib=el('div','preview-bibliography'),a=el('a','','논문 보기 ↗');
 for(const [v,label] of [['en','English'],['ko','한국어']]){const o=el('option','',label);o.value=v;lang.append(o)}lang.setAttribute('aria-label','미리보기 언어');head.append(el('h4','','메인페이지 표시 미리보기'),lang);img.alt='대표 연구 이미지';img.hidden=!data;if(data)img.src=previewAsset(data);

 let pos=0;const names=String(p.authors||'');for(const m of names.matchAll(/(?<![\p{L}\p{N}])(?:S\.?\s*[-‐‑‒–—−]?\s*J\.?\s*Hwang|Seong\s*[-‐‑‒–—−]?\s*Ju\s+Hwang|황\s*성\s*주)(?![\p{L}\p{N}])/giu)){authors.append(document.createTextNode(names.slice(pos,m.index)),el('strong','',m[0]));pos=m.index+m[0].length}authors.append(document.createTextNode(names.slice(pos)));authors.hidden=!names;
 a.href=homeFeatureLink(p);a.target='_blank';a.rel='noopener noreferrer';const copy=el('div','preview-copy');copy.append(meta,title,authors,bib,note,a);panel.append(head,img,copy);box.append(panel);
 const refresh=()=>{const show=homeFeatureVisibility(r.show),{journalLine,date}=featuredPublicationMetadata(p,show);
 meta.replaceChildren();if(journalLine)meta.append(el('span','',journalLine));if(date)meta.append(el('span','preview-date',date));meta.hidden=!meta.childElementCount;
 bib.replaceChildren();for(const key of ['publisher','citation'])if(show[key]&&String(p[key]??'').trim())bib.append(el('span','',String(p[key]).trim()));bib.hidden=!bib.childElementCount;
 title.hidden=!show.title;authors.hidden=!show.authors||!names;a.hidden=!show.link;copy.hidden=!homeFeatureFields.some(([key])=>show[key]);
 const ko=lang.value==='ko',custom=ko?(r.titleKo.trim()||r.titleEn.trim()):r.titleEn.trim();if(custom)renderInline(title,custom);else renderTitle(title,p);const en=r.noteEn.trim(),kr=r.noteKo.trim(),value=ko?(kr||en||p.note||''):(en||kr||p.note||'');note.hidden=!show.note||!value;renderInline(note,value);a.textContent=ko?'논문 보기 ↗':'Read publication ↗'};lang.addEventListener('change',refresh);refresh();return refresh
}
function homeNewsLabel(n){return (n.category==='highlight'?'[주요 소식] ':'[연구실 소식] ')+n.date+' · '+(n.ko||n.title)}
function homeAlbumLabel(a){return a.date+' · '+(a.titleKo||a.titleEn||'앨범')}
function loadHome(){lastPreviewEdit=null;if(!records)return;homeImages.clear();homeGalleryAlbum='';homeGalleryImage='';homeDraft=homeSettingsDraft(records.professor);homeBaseline=JSON.stringify(homeDraft);$('stats').textContent='메인 페이지 표시 설정';$('homeFields').replaceChildren();renderHome()}
async function prepareLogo(file){
 if(!file||file.size>15*1024*1024)throw Error('로고 원본은 15MB 이하로 선택하세요.');
 const svg=/\.svg$/i.test(file.name)||file.type==='image/svg+xml';
 if(!svg&&!/\.(?:png|jpe?g|webp)$/i.test(file.name)&&!/^image\/(?:png|jpeg|webp)$/.test(file.type))throw Error('SVG, PNG, JPG, WebP 파일을 선택하세요.');
 let bitmap;
 const url=svg?URL.createObjectURL(new Blob([file],{type:'image/svg+xml'})):'';
 try{
  if(svg){bitmap=new Image();bitmap.src=url;await bitmap.decode()}else bitmap=await createImageBitmap(file);
  const w=bitmap.naturalWidth||bitmap.width,h=bitmap.naturalHeight||bitmap.height;
  if(!w||!h)throw Error('이미지의 크기 정보를 확인할 수 없습니다.');
  const canvas=document.createElement('canvas');
  for(const max of [2400,2000,1600,1200]){
   const scale=Math.min(svg?Math.max(1,2400/Math.max(w,h)):1,max/Math.max(w,h));
   canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('이미지 변환 실패');
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   const data=canvas.toDataURL('image/png');
   if(data.startsWith('data:image/png;base64,')&&imageByteLength(data)<=6000000)return data;
  }
  throw Error('로고를 6MB 이하로 변환할 수 없습니다.');
 }finally{if(url)URL.revokeObjectURL(url);bitmap?.close?.()}
}
function renderHomeLogos(root){
 const b=homeBlock(root,'홈페이지 공통 로고','상단 로고와 리더연구과제 공통 심볼을 개별 관리합니다. 메인 01 및 연구실 소개는 동일한 심볼을 사용합니다. SVG, PNG, JPG, WebP 파일을 고해상도 PNG로 변환하여 저장합니다. 투명 배경을 유지합니다. 원본 SVG는 별도로 보관하세요.');
 const logos=homeDraft.logos;
 for(const [key,label,hint] of [['lab','연구실 로고 (상단 왼쪽)','기존 가로형 로고와 비슷한 비율을 권장합니다.'],['dem','연구단 로고 (상단 오른쪽)','기존 가로형 심볼+문구 조합을 권장합니다.'],['symbol','리더연구과제 공통 심볼 (메인 01 · 연구실 소개)','두 위치에 동시에 적용되며 상단 로고와 독립적입니다. 투명 배경 정사각형 심볼을 권장합니다.']]){
  const card=el('div','home-config-feature');card.dataset.editorLocation=label;card.dataset.adminRole='edit';card.append(el('h3','admin-role-heading',label),el('p','hint',hint));b.append(card);
  const explicit=logos[key].img,source=explicit;
  if(source){
   const preview=el('img','home-config-preview');preview.alt=label+' 미리보기';preview.src=homeImages.get(source)?.data||previewAsset(source);
   preview.style.background='#fff';preview.style.width=key==='symbol'?'80px':'260px';preview.style.height=key==='symbol'?'80px':'88px';
   card.append(preview,el('p','hint',homeImages.has(source)?'새 이미지 · 저장 대기 중':'현재 등록된 이미지'));
  }else{
   const link=el('a','','현재 기본 로고 보기');link.href=adminPublicOrigin()+'/'+homeLogoDefaults[key];link.target='_blank';link.rel='noopener noreferrer';card.append(el('p','hint','현재 기본 SVG 사용'),link);
  }
  const file=el('input');file.type='file';file.accept='.svg,.png,.jpg,.jpeg,.webp';file.setAttribute('aria-label',label+' 변경');
  const lab=el('label','','이미지 교체');lab.append(file);card.append(lab);
  file.addEventListener('change',async()=>{const f=file.files[0];if(!f||busy)return;setBusy(true);try{const data=await prepareLogo(f),path='covers/research-admin-'+crypto.randomUUID()+'.png';homeImages.set(path,{path,data});logos[key].img=path;notify('로고 PNG 준비 완료 · '+Math.ceil(imageByteLength(data)/1000)+'KB','success')}catch(e){notify(e.message,'error')}finally{setBusy(false);renderHome()}});
  card.append(homeButton('기본 로고 복원',()=>{logos[key].img='';renderHome()},!explicit));
 }
}
function renderHomeContent(root){
 const h=homeDraft.hero,b=homeBlock(root,'메인 배너','풀스크린 배너의 대학명, 연구실 영문 명칭 및 짧은 연구 소개를 편집합니다. 연구 분야와 논문 목록 버튼은 고정됩니다.');
 const heroCopy=adminRolePanel(b,'edit','배너 문구'),fields=el('div','fields');heroCopy.append(fields);
 for(const [key,label,area] of [['eyebrow','대학명',false],['title','연구실 명칭',false],['intro','연구 소개',true]]){if(key==='title'){homeInput(fields,'연구실 명칭 (영문 공통)',h.titleEn,v=>h.titleEn=v,false);continue}for(const [lang,langName] of [['Ko','한글'],['En','영문']])homeInput(fields,label+' ('+langName+')',h[key+lang],v=>h[key+lang]=v,area);}
 const heroImage=adminRolePanel(b,'edit','배경 이미지'),img=el('img','home-config-preview');img.alt='메인 배너 배경 미리보기';img.src=homeImages.get(h.image)?.data||previewAsset(h.image);heroImage.append(img);
 const file=el('input');file.type='file';file.accept='image/*';const lab=el('label','','배경 이미지 변경 (WebP 자동 변환)');lab.append(file);heroImage.append(lab);
 file.addEventListener('change',async()=>{const f=file.files[0];if(!f||busy)return;setBusy(true);try{const data=await optimizeUpload(f,'facility'),path='covers/research-admin-'+crypto.randomUUID()+'.webp';homeImages.set(path,{path,data});h.image=path;notify('배너 WebP 이미지 준비 완료','success')}catch(e){notify(e.message,'error')}finally{setBusy(false);renderHome()}});
 b.append(homeButton('배너 기본값 복원',()=>{if(confirm('배너 문구와 이미지를 기본값으로 되돌릴까요?')){homeDraft.hero={...homeHeroDefaults};renderHome()}}));
 const r=homeDraft.research,rb=homeBlock(root,'연구단 및 연구 분야','리더연구과제 연구단의 명칭·핵심 연구 목표와 연구 분야별 짧은 소개를 편집합니다. 상세 연구 페이지와 연구단 심볼은 변경하지 않습니다.'),rf=el('div','fields');renderHomeSectionLabels(rb,[['home.researchKicker','상단 소제목'],['home.research','연구 분야 제목'],['home.programLink','연구과제 소개 링크 문구']]);const researchCopy=adminRolePanel(rb,'edit','연구단 소개 문구');researchCopy.append(rf);
 for(const [key,label,area] of [['kicker','연구단 유형',false],['lead','리더연구과제 핵심 소개',true]])for(const [lang,langName] of [['Ko','한글'],['En','영문']])homeInput(rf,label+' ('+langName+')',r[key+lang],v=>r[key+lang]=v,area);
 homeInput(rf,'연구단 명칭 (한글)',r.titleKo,v=>r.titleKo=v);homeInput(rf,'연구단 명칭 (영문)',r.title,v=>r.title=v);
 r.areas.forEach((v,i)=>{const box=el('div','home-config-feature');box.dataset.editorLocation='연구 분야 '+(i+1);box.editorLocationRow=v;box.dataset.adminRole='edit';rb.append(box);homeRow(box,r.areas,i,'연구 분야 '+(i+1),r.areas.length>1);const f=el('div','fields');box.append(f);for(const [k,label,area] of [['titleKo','제목 (한글)',false],['titleEn','제목 (영문)',false],['descriptionKo','설명 (한글)',true],['descriptionEn','설명 (영문)',true]])homeInput(f,label,v[k],x=>v[k]=x,area)});
 rb.append(homeButton('+ 연구 분야 추가',()=>{if(r.areas.length<6){r.areas.push({titleKo:'',titleEn:'',descriptionKo:'',descriptionEn:''});renderHome()}},r.areas.length>=6),homeButton('연구 비전 기본값 복원',()=>{if(confirm('연구 비전과 분야를 기본값으로 되돌릴까요?')){homeDraft.research=JSON.parse(JSON.stringify(homeResearchDefaults));renderHome()}}));
 const fb=homeBlock(root,'전체 홈페이지 글자 크기 (px)','메인 및 모든 상세 페이지에 공통 적용합니다. 동일 위계는 동일한 PC px 값과 공통 모바일 규격을 사용합니다. 메인 배너 대제목(PC ×1.38, 모바일 ×1.15), 메인 배너 소개글(PC ×1.08), 메인 실적 숫자(×1.55), 아이콘·윗첨자·아래첨자는 예외입니다. 굵기·색상·자간은 유지됩니다.');
 const fontOptions=adminRolePanel(fb,'options','글자 크기 설정');
 for(const [key,label] of homeFontGroups){
  const row=el('div','home-config-row'),desc=el('div','home-grow');desc.append(el('strong','',label),el('p','hint',homeFontReferences[key]+' · 기본 '+homeFontBasePx[key]+' px (PC)'));row.append(desc);
  const input=el('input');input.type='number';input.min='8';input.max='100';input.step='any';input.style.width='90px';input.value=String(homeDraft.fontSitePx[key]);input.setAttribute('aria-label',label+' 글자 크기 (px)');
  const preview=el('span','','Aa 가나');preview.style.fontSize=homeDraft.fontSitePx[key]+'px';preview.style.overflowWrap='anywhere';
  input.addEventListener('input',()=>{const v=input.valueAsNumber;homeDraft.fontSitePx[key]=Number.isFinite(v)?v:null;if(Number.isFinite(v)&&v>=8&&v<=100)preview.style.fontSize=v+'px';homeStatus()});
  row.append(input,el('span','','px'),homeButton('초기화',()=>{homeDraft.fontSitePx[key]=homeFontBasePx[key];renderHome()}),preview);fontOptions.append(row);
 }
 fb.append(homeButton('글자 크기 전체 초기화',()=>{homeDraft.fontSitePx={...homeFontBasePx};renderHome()}));
}
function renderHome(){
 if(!homeDraft)return;const root=$('homeFields'),opened=captureAccordionState(root);root.replaceChildren();renderHomeLogos(root);renderHomeContent(root);
 const orderBlock=homeBlock(root,'섹션 표시 및 순서','메인 배너 위치는 고정입니다. 소식과 최근 논문은 한 섹션 안에서 각각 표시 여부를 설정합니다.');
 const orderOptions=adminRolePanel(orderBlock,'options','표시 여부 및 순서');homeDraft.order.forEach((key,i)=>{const row=homeRow(orderOptions,homeDraft.order,i,homeSectionNames[key],false);homeCheck(row,'표시',!homeDraft.hidden.includes(key),checked=>{homeDraft.hidden=homeDraft.hidden.filter(x=>x!==key);if(!checked)homeDraft.hidden.push(key)})});
 const feature=homeBlock(root,'대표 연구 성과','출판 완료 및 In press 논문 중 최대 3개를 선택합니다. 첫 번째 논문이 왼쪽 대표 영역에 표시됩니다. 논문 정보는 원본과 자동 연동되며, 제목·설명만 필요에 따라 별도 지정할 수 있습니다. 전용 연구 이미지는 표지 이미지와 별도로 저장됩니다.');
 renderHomeSectionLabels(feature,[['home.featureKicker','상단 소제목'],['home.feature','섹션 제목']]);
 if(homeDraft.featured===null){feature.append(el('p','hint','현재: 기존 자동 표시(표지 이미지 등록 논문). 직접 설정을 시작하면 전용 이미지로 변경할 수 있습니다.'),homeButton('직접 선택 시작',()=>{homeDraft.featured=[];renderHome()}))}
 else{
  const rows=homeDraft.featured;
  homePicker(feature,homePapers(),p=>p.num,homePaperLabel,id=>{rows.push({num:Number(id),image:'',titleEn:'',titleKo:'',noteEn:'',noteKo:'',show:homeFeatureVisibility()});renderHome()},rows.map(r=>r.num),rows.length>=3);
  if(!rows.length)feature.append(el('p','hint','선택한 대표 논문이 없습니다. 저장 시 대표 연구 성과 영역이 숨겨집니다.'));
  rows.forEach((r,i)=>{
   const p=homePapers().find(x=>x.num===r.num),box=el('div','home-config-feature'),slot=i===0?'대표 연구':'보조 연구 '+i;
   box.dataset.featureSlot=String(i);box.dataset.editorLocation=slot+(p?' · #'+p.num+' '+p.title:' · 원본 없음');feature.append(box);
   box.append(el('h3','home-feature-slot-heading',slot));
   homeRow(box,rows,i,p?homePaperLabel(p):'원본 없음 #'+r.num);
   if(!p)box.append(el('p','home-config-warning','원본 논문이 삭제되었거나 출판 상태가 변경되었습니다. 제거 후 다시 선택하세요.'));
   if(p)homeFeatureSource(box,p);
   const imageGroup=el('section','home-feature-image-group');imageGroup.append(el('h4','','메인 전용 연구 이미지'));box.append(imageGroup);
   const data=homeImages.get(r.image)?.data||safeCover(r.image);
   if(data){const img=el('img','home-config-preview');img.alt='메인 전용 연구 이미지 미리보기';img.src=previewAsset(data);imageGroup.append(img)}
   const file=el('input');file.type='file';file.accept='image/*';file.setAttribute('aria-label','메인 전용 연구 이미지');const lab=el('label','','이미지 업로드 *');lab.append(file);imageGroup.append(lab);
   file.addEventListener('change',async()=>{const f=file.files[0];if(!f||busy)return;setBusy(true);try{const data=await optimizeUpload(f,'facility'),path='covers/research-admin-'+crypto.randomUUID()+'.webp';homeImages.set(path,{path,data});r.image=path;notify('전용 WebP 이미지 준비 완료 · '+Math.ceil(imageByteLength(data)/1000)+'KB','success')}catch(e){notify(e.message,'error')}finally{setBusy(false);renderHome()}});
   if(r.image)imageGroup.append(homeButton('전용 이미지 연결 해제',()=>{r.image='';renderHome()}));else imageGroup.append(el('p','home-config-warning','전용 이미지를 업로드해야 저장할 수 있습니다.'));
   const overrides=el('details','home-feature-overrides'),fields=el('div','fields');overrides.open=!!(r.titleEn||r.titleKo||r.noteEn||r.noteKo);overrides.append(el('summary','','메인 전용 제목·성과 설명 설정 (선택)'),el('p','hint','비워 두면 원본 제목과 비고를 사용합니다. 한글 제목이 비어 있으면 영문 표시 제목 또는 원본 제목을 사용합니다. 설명을 한 언어만 작성하면 양쪽 언어에 표시됩니다.'),fields);box.append(overrides);
   const display=el('section','home-feature-display'),checks=el('div','home-feature-checks');display.append(el('h4','','메인페이지 표시 항목'),el('p','hint','정보별 표시 여부와 출판일 형식을 선택합니다. 원본 논문 정보와 전용 이미지에는 영향을 주지 않습니다.'),checks);box.insertBefore(display,overrides);
   r.show=homeFeatureVisibility(r.show);
   const refresh=p?homeFeaturePreview(box,p,r,data):()=>{};
   for(const [key,label] of homeFeatureFields){
    if(key==='date'){
     homeSelect(checks,'출판일',[['full','전체 날짜'],['year','연도만'],['hidden','숨김']],r.show.date?(r.show.dateYearOnly?'year':'full'):'hidden',mode=>{r.show.date=mode!=='hidden';if(mode==='year')r.show.dateYearOnly=true;else delete r.show.dateYearOnly;refresh();homeStatus()});
    }else homeCheck(checks,label,r.show[key],checked=>{r.show[key]=checked;refresh()});
   }
   for(const [key,label,area] of [['titleEn','표시 제목 (영문, 선택)',false],['titleKo','표시 제목 (한글, 선택)',false],['noteEn','핵심 성과 설명 (영문, 선택)',true],['noteKo','핵심 성과 설명 (한글, 선택)',true]])homeInput(fields,label,r[key],v=>{r[key]=v;refresh()},area);
   overrides.append(homeButton('별도 입력 초기화 · 원본 연동으로 복귀',()=>{for(const key of ['titleEn','titleKo','noteEn','noteKo'])r[key]='';renderHome()}));
  });
 }
 for(const [key,title,source,id,label] of [['news','공지 및 소식',homeNews(),homeNewsKey,homeNewsLabel],['recent','최근 논문',homePapers(),p=>p.num,homePaperLabel]]){
  const c=homeDraft[key],isNews=key==='news',b=homeBlock(root,title,isNews?'주요 소식과 연구실 소식의 비율, 최신순 또는 고정·직접 선택 방식을 설정합니다.':'자동 최신순 또는 상세 페이지 목록에서 직접 선택할 수 있습니다.');
  renderHomeSectionLabels(b,isNews?[['home.newsKicker','상단 소제목'],['home.news','섹션 제목']]:[['home.paperKicker','상단 소제목'],['home.paper','섹션 제목']]);
  const display=adminRolePanel(b,'options','표시 설정'),displayFields=el('div','admin-role-fields');display.append(displayFields);
  homeCheck(displayFields,'메인에 표시',c.enabled,v=>c.enabled=v);
  const modes=isNews?[['balanced','주요 소식과 연구실 소식 혼합'],['auto','전체 최신순 자동 표시'],['highlight','주요 소식만 자동 표시'],['lab','연구실 소식만 자동 표시'],['pinned','선택한 소식 고정 + 나머지 최신순'],['manual','직접 선택한 항목만 표시']]:[['auto','최신순 자동 표시'],['manual','직접 선택한 항목만 표시']];
  homeSelect(displayFields,'표시 방식',modes,c.mode,v=>{c.mode=v;renderHome()});
  if(c.mode!=='manual')homeSelect(displayFields,'표시 개수',Array.from({length:6},(_,i)=>[i+1,i+1+'개']),c.count,v=>{c.count=Number(v);if(isNews)c.highlightCount=Math.min(c.highlightCount,c.count);renderHome()});
  if(isNews&&c.mode==='balanced'){
   homeSelect(displayFields,'주요 소식 개수',Array.from({length:c.count+1},(_,i)=>[i,i+'건']),c.highlightCount,v=>{c.highlightCount=Number(v);renderHome()});
   displayFields.append(el('p','hint','주요 소식 '+c.highlightCount+'건 + 연구실 소식 '+(c.count-c.highlightCount)+'건 · 각 분류 최신순. 한 분류에 소식이 부족하면 다른 분류로 채웁니다.'));
  }
  if(c.mode==='manual'||c.mode==='pinned'){
   const selection=adminRolePanel(b,'options','표시 항목 선택 및 순서');
   homePicker(selection,source,id,label,v=>{c.ids.push(v);renderHome()},c.ids,c.ids.length>=6||(c.mode==='pinned'&&c.ids.length>=c.count));
   c.ids.forEach((v,i)=>{const r=source.find(x=>String(id(x))===v);homeRow(selection,c.ids,i,r?label(r):'원본 삭제 또는 상태 변경 · '+v)});
   if(!c.ids.length)selection.append(el('p','hint','선택된 항목이 없습니다.'));
  }
  if(c.enabled){
   const isHighlight=r=>r.category==='highlight',chosen=c.ids.map(v=>source.find(r=>String(id(r))===v)).filter(Boolean);
   let preview;
   if(c.mode==='manual')preview=chosen.slice(0,6);
   else if(c.mode==='pinned')preview=[...chosen,...source.filter(r=>!chosen.includes(r))].slice(0,c.count);
   else if(c.mode==='highlight')preview=source.filter(isHighlight).slice(0,c.count);
   else if(c.mode==='lab')preview=source.filter(r=>!isHighlight(r)).slice(0,c.count);
   else if(c.mode==='balanced'){const mix=[...source.filter(isHighlight).slice(0,c.highlightCount),...source.filter(r=>!isHighlight(r)).slice(0,c.count-c.highlightCount)];preview=[...mix,...source.filter(r=>!mix.includes(r))].slice(0,c.count)}
   else preview=source.slice(0,c.count);
   const result=adminRolePanel(b,'preview','표시 예정 '+(isNews?'소식':'논문'));
   result.append(el('p','hint','현재 데이터와 표시 설정을 기준으로 한 목록입니다.'));
   const ordered=el('ol','');for(const r of preview)ordered.append(el('li','',label(r)));result.append(ordered);
   if(!preview.length)result.append(el('p','hint','표시할 항목이 없습니다.'));
  }
 }
 const impact=homeBlock(root,'연구 실적 지표','메인페이지의 연구 실적 제목과 인용 지표를 관리합니다. 출판 논문 수는 등록 논문에서 자동 집계하며, 피인용수와 h-index 설정은 PI 관리와 공유합니다.');
 renderHomeSectionLabels(impact,[['home.impactKicker','상단 소제목'],['home.impact','섹션 제목']]);
 renderCitationMetricsEditor(impact,homeDraft,homeStatus,'home');
 const g=homeDraft.gallery,gb=homeBlock(root,'구성원 및 갤러리','구성원 영역 제목과 연구실 사진 슬라이드쇼를 관리합니다. 여러 앨범에서 최대 10장의 사진을 선택할 수 있습니다.');
 renderHomeSectionLabels(gb,[['home.peopleKicker','상단 소제목'],['home.people','섹션 제목']]);
 const galleryOptions=adminRolePanel(gb,'options','슬라이드 표시 및 사진 선택');
 homeCheck(galleryOptions,'갤러리 사진 표시',g.enabled,v=>g.enabled=v);
 const albums=homeAlbums(),photos=g.photos;
 const picker=el('div','home-gallery-picker');galleryOptions.append(picker);
 const albumSelect=homeSelect(picker,'앨범',[['','앨범 선택'],...albums.map(a=>[a.id,homeAlbumLabel(a)])],homeGalleryAlbum,v=>{homeGalleryAlbum=v;homeGalleryImage='';renderHome()});
 const album=albums.find(a=>String(a.id)===String(homeGalleryAlbum)),images=(album?.images||[]).filter(safeCover);
 const choices=images.filter(path=>!photos.some(r=>r.image===path));
 const available=choices.includes(homeGalleryImage)?homeGalleryImage:choices[0]||'';
 homeGalleryImage=available;
 if(album){
  homeSelect(picker,'사진',[['','사진 선택'],...choices.map(path=>[path,'사진 '+(images.indexOf(path)+1)])],available,v=>{homeGalleryImage=v;renderHome()});
  if(available){const img=el('img','home-config-preview');img.src=previewAsset(available);img.alt='선택할 사진';picker.append(img)}
  picker.append(homeButton('+ 슬라이드에 추가',()=>{if(!homeGalleryImage||photos.length>=10||photos.some(r=>r.image===homeGalleryImage))return;photos.push({albumId:String(album.id),image:homeGalleryImage});homeGalleryImage='';renderHome()},!available||photos.length>=10));
  if(!choices.length)picker.append(el('p','hint','이 앨범에서 추가 가능한 사진이 없습니다.'));
 }
 const galleryOrder=adminRolePanel(gb,'options','선택한 사진 및 순서');
 galleryOrder.append(el('p','hint',photos.length+' / 10장 선택됨 · 5초 간격 자동 전환'));
 if(!photos.length)galleryOrder.append(el('p','hint','선택한 사진이 없으면 기존 워크샵 사진을 유지합니다.'));
 photos.forEach((r,i)=>{
  const a=albums.find(x=>String(x.id)===String(r.albumId)),valid=a?.images?.includes(r.image)&&safeCover(r.image);
  const row=homeRow(galleryOrder,photos,i,(i+1)+' · '+(a?homeAlbumLabel(a):'삭제된 앨범')+(valid?' · 사진 '+(a.images.indexOf(r.image)+1):' · 원본 사진 없음'));
  if(valid){const img=el('img','home-gallery-thumb');img.src=previewAsset(r.image);img.alt='슬라이드 사진 '+(i+1);row.prepend(img)}else row.classList.add('home-config-warning');
 });
 restoreAccordionState(root,opened);homeStatus();syncEditorLocation()
}
async function saveHome(preparation=null){const {prep,report}=savePreparationContext(preparation);
 if(busy||module!=='home'||!homeChanged())return;
 const draft=JSON.parse(JSON.stringify(homeDraft));
 try{
  if(!validCitationMetricsSettings(draft.citationMetrics))throw Error('인용 지표 관리: 출처, 피인용수, h-index, 선택 i10-index 및 확인일을 확인하세요.');
  const checkText=(obj,keys,label)=>{for(const k of keys){obj[k]=String(obj[k]||'').trim();if(!obj[k])throw Error(label+'의 한글·영문 필수 문구를 입력하세요.');if(obj[k].length>1200)throw Error(label+' 문구는 1200자 이내로 입력하세요.')}};
  for(const [key,v] of Object.entries(draft.sectionLabels||{}))for(const lang of ['en','ko']){v[lang]=String(v[lang]||'').trim();if(!plainInline(v[lang]).trim()||plainInline(v[lang]).length>240)throw Error('메인페이지 섹션 제목을 확인하세요. (1~240자)')}
  checkText(draft.hero,Object.keys(homeHeroDefaults).filter(k=>k!=='image'),'메인 배너');
  if(!safeCover(draft.hero.image))throw Error('배너 이미지를 확인하세요.');
  checkText(draft.research,Object.keys(homeResearchDefaults).filter(k=>k!=='areas'&&!['descriptionEn','descriptionKo'].includes(k)),'연구 비전');
  if(!draft.research.areas.length||draft.research.areas.length>6)throw Error('연구 분야는 1~6개로 설정하세요.');
  for(const v of draft.research.areas)checkText(v,['titleKo','titleEn','descriptionKo','descriptionEn'],'연구 분야');
  for(const [key] of homeFontGroups)if(!Number.isFinite(draft.fontSitePx[key])||draft.fontSitePx[key]<8||draft.fontSitePx[key]>100)throw Error('글자 크기는 8~100px 범위에서 입력하세요.');

  if(Array.isArray(draft.featured))for(const r of draft.featured){if(!homePapers().some(p=>p.num===r.num))throw Error('대표 연구의 원본 논문을 다시 선택하세요.');if(!safeCover(r.image)||!r.image.startsWith('covers/research-admin-'))throw Error('선택한 대표 연구마다 메인 전용 이미지를 업로드하세요.');for(const k of ['titleEn','titleKo','noteEn','noteKo'])r[k]=r[k].trim();r.show=homeFeatureVisibility(r.show)}
  for(const [key,source,id] of [['news',homeNews(),homeNewsKey],['recent',homePapers(),p=>p.num]]){const c=draft[key];if(['manual','pinned'].includes(c.mode)&&c.ids.some(v=>!source.some(r=>String(id(r))===v)))throw Error('삭제되거나 상태가 변경된 '+(key==='news'?'소식':'논문')+' 선택을 제거하세요.');if(c.mode==='pinned'&&c.ids.length>c.count)throw Error('고정 소식 수가 표시 개수보다 많습니다.')}
  if(draft.gallery.photos.length>10||new Set(draft.gallery.photos.map(r=>r.image)).size!==draft.gallery.photos.length)throw Error('슬라이드 사진은 중복 없이 최대 10장 선택하세요.');for(const r of draft.gallery.photos){const album=homeAlbums().find(a=>String(a.id)===String(r.albumId));if(!album||!safeCover(r.image)||!album.images.includes(r.image))throw Error('삭제된 갤러리 사진을 제거하거나 다시 선택하세요.')}
 }catch(e){report(e.message,'error');return}
 if(!prep&&!confirm('메인 페이지 및 공통 로고 설정을 공개 홈페이지에 반영할까요?'))return;
 const used=new Set([draft.hero.image,...(draft.featured||[]).map(r=>r.image),...Object.values(draft.logos).map(r=>r.img)]),images=[...homeImages.values()].filter(x=>used.has(x.path));
 let commit='';if(!prep){publishBegin();publishJob.writing=true;setBusy(true);}
 try{
  const latest=prep?prep.latest:await readLatest();assertAdminWriteScope(latest);
  const sectionLabels=draft.sectionLabels;delete draft.sectionLabels;
  const baseline=JSON.parse(homeBaseline),original=baseline.sectionLabels||{};
  const citation=draft.citationMetrics;delete draft.citationMetrics;
  // Apply only an explicitly changed shared setting; never overwrite a newer PI edit.
  if(!draftEqual(citation,baseline.citationMetrics)){
   const current=latest.data.professor.citationMetrics;
   if(!draftEqual(current,baseline.citationMetrics)&&!draftEqual(current,citation))throw Error('다른 메뉴 또는 관리자가 인용 지표를 변경했습니다. 최신 데이터를 다시 불러오고 확인하세요.');
   if(citation===undefined)delete latest.data.professor.citationMetrics;else latest.data.professor.citationMetrics=citation;
  }
  latest.data.professor.siteLabels={...latest.data.professor.siteLabels};
  for(const [key,v] of Object.entries(sectionLabels||{}))if(JSON.stringify(v)!==JSON.stringify(original[key]))latest.data.professor.siteLabels[key]=v;
  latest.data.professor.homepage=draft;
  if(recordPreparedSave(prep,latest.data,images))return;commit=await commitData(latest.data,latest,'Update homepage display settings',images);
  install(await readLatest());setBusy(false);loadHome();report('메인 페이지 저장 완료.','success',commit)
 }catch(e){const msg=commit?'커밋은 생성됐지만 재조회하지 못했습니다. '+e.message:e.message;report(msg,'error',commit)}finally{if(!prep)setBusy(false);homeStatus()}
}
$('homeReset').addEventListener('click',()=>{if(!busy&&discardOK())loadHome()});
$('homeSave').addEventListener('click',saveHome);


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
  $('systemGroup').hidden=sessionRole!=='owner';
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
})();
