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
