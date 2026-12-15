
(async()=>{try{
// Resolve fonts before inserting the first content blocks, never after they are visible.
await Promise.all([window.ANMLContentReady,window.ANMLInitialFontsReady]);

(()=>{const {pages,id,key,page,main,group,title,translated,renderLeaderProgram,renderResearchApproach}=window.ANMLPageContext;
function renderPublicationAuthors(className, text = '') {
  const authors = document.createElement('p');
  authors.className = className;
  const piName = /(?<![\p{L}\p{N}])(?:S\.?\s*[-‐‑‒–—−]?\s*J\.?\s*Hwang|Seong\s*[-‐‑‒–—−]?\s*Ju\s+Hwang|황\s*성\s*주)(?![\p{L}\p{N}])/giu;
  let offset = 0;
  for (const match of text.matchAll(piName)) {
    authors.append(text.slice(offset, match.index));
    const name = document.createElement('strong');
    name.className = 'publication-pi-author';
    name.textContent = match[0];
    authors.append(name);
    offset = match.index + match[0].length;
  }
  authors.append(text.slice(offset));
  return authors;
}
function updateListURL(values,clearHash=false){const url=new URL(location.href);for(const [k,v] of Object.entries(values)){if(v===null||v===''||v===false)url.searchParams.delete(k);else url.searchParams.set(k,String(v))}if(clearHash)url.hash='';if(url.href!==location.href)history.replaceState(history.state,'',url.href)}
function pageFromURL(param='page'){const raw=(window.ANMLRouteParams?window.ANMLRouteParams():new URLSearchParams(location.search)).get(param);const n=Number(raw);return Number.isSafeInteger(n)&&n>=1?n:1}
function bindListFilters(fields){const params=(window.ANMLRouteParams?window.ANMLRouteParams():new URLSearchParams(location.search));for(const [name,field] of Object.entries(fields)){if(!field)continue;const saved=params.get(name);if(saved!==null){if(field.type==='checkbox')field.checked=saved==='1';else if(field.tagName!=='SELECT'||Array.from(field.options).some(o=>o.value===saved))field.value=saved}
 const sync=()=>{const value=field.type==='checkbox'?(field.checked?'1':''):field.value;updateListURL({[name]:value,page:null},true)};field.addEventListener(field.type==='search'?'input':'change',sync)}
}
function pager(anchor,size,onChange,param='page'){let page=pageFromURL(param),total=0,previewPageResolved=false;const nav=document.createElement('nav');nav.className='record-pagination';window.ANMLAccessibleLabel(nav,'Pagination','페이지 이동');const summary=document.createElement('span');summary.className='record-range';summary.setAttribute('aria-live','polite');const buttons=document.createElement('div');buttons.className='record-page-buttons';nav.append(summary,buttons);anchor.after(nav);
 function draw(){const max=Math.max(1,Math.ceil(total/size));page=Math.min(page,max);updateListURL({[param]:page>1?page:null});const start=total?(page-1)*size+1:0,end=Math.min(page*size,total);summary.textContent=start+'–'+end+' / '+total;buttons.replaceChildren();nav.hidden=total===0;function button(label,target,disabled=false,current=false,aria=''){const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=disabled;if(current)b.setAttribute('aria-current','page');if(aria)b.setAttribute('aria-label',aria);b.addEventListener('click',()=>{page=target;updateListURL({[param]:page>1?page:null},true);onChange();anchor.scrollIntoView({block:'start',behavior:'instant'});const active=buttons.querySelector('[aria-current=page]');if(active)active.focus({preventScroll:true})});buttons.append(b)}
 if(max<=1)return;button('«',1,page===1,false,'First page / 첫 페이지');button('‹',page-1,page===1,false,'Previous page / 이전 페이지');let ns=[...new Set([1,max,...Array.from({length:5},(_,i)=>page+i-2).filter(n=>n>=1&&n<=max)])].sort((a,b)=>a-b);ns.forEach((n,i)=>{if(i&&n>ns[i-1]+1){const x=document.createElement('span');x.textContent='…';buttons.append(x)}button(String(n),n,false,n===page)});button('›',page+1,page===max,false,'Next page / 다음 페이지');button('»',max,page===max,false,'Last page / 마지막 페이지')}
 return {reset(){page=1},setPage(n){page=Math.max(1,n)},slice(items){total=items.length;if(window.ANMLDraftPreview&&!previewPageResolved){previewPageResolved=true;const target=window.ANMLPreviewFocus;const i=items.findIndex(x=>{const node=x.card||x.tr;if(node?.dataset.previewFocus===target)return true;return anchor.classList.contains('album-grid')&&target==='gallery:'+x.id||anchor.classList.contains('weekly-table-wrap')&&target==='seminars:'+x.date});if(i>=0)page=Math.floor(i/size)+1}draw();return items.slice((page-1)*size,page*size)},nav};
}
function syncRowLanguage(node){for(const el of node.querySelectorAll('[data-ko]'))if(Object.hasOwn(el.dataset,'en'))renderInline(el,document.documentElement.lang==='ko'?el.dataset.ko:el.dataset.en);return node}
function revealImage(node){for(const img of node.querySelectorAll('img[data-deferred-src]')){if(!img.hasAttribute('src'))img.src=window.ANMLPreviewAsset(img.dataset.deferredSrc)}}

// Shared height-only disclosure motion. Native details retains its semantics.
// Automatic filtering/deep links settle immediately; user activation and bulk controls animate.
const accordionSetters=new WeakMap();
const accordionReduced=window.matchMedia('(prefers-reduced-motion: reduce)');
const activeAccordionSettlers=new Set();
accordionReduced.addEventListener?.('change',()=>{if(accordionReduced.matches)for(const finish of [...activeAccordionSettlers])finish()});
function installAccordionMotion(details,summary,load=()=>{}){
 let animation=null,destination=details.open;
 const notify=()=>details.dispatchEvent(new Event('anml-accordion-opening',{bubbles:true}));
 function settle(open){
  const previous=animation;animation=null;activeAccordionSettlers.delete(finish);
  if(previous){previous.onfinish=null;previous.cancel()}
  details.open=open;destination=open;
  if(open)load();
  delete details.dataset.accordionMotion;
 }
 function finish(){if(animation&&destination)notify();settle(destination)}
 function setOpen(open,animate=false){
  open=Boolean(open);
  if(!animate||accordionReduced.matches||typeof details.animate!=='function'||!details.getClientRects().length){
   settle(open);return;
  }
  if(animation?destination===open:details.open===open)return;
  const from=details.getBoundingClientRect().height;
  if(animation){const previous=animation;animation=null;previous.onfinish=null;previous.cancel();activeAccordionSettlers.delete(finish)}
  destination=open;
  if(!open&&details.contains(document.activeElement)&&!summary.contains(document.activeElement))summary.focus({preventScroll:true});
  details.dataset.accordionMotion=open?'opening':'closing';
  details.open=true;
  if(open){load();notify()}
  const style=getComputedStyle(details);
  const closedHeight=summary.getBoundingClientRect().height+
   ['borderTopWidth','borderBottomWidth','paddingTop','paddingBottom'].reduce((n,k)=>n+(parseFloat(style[k])||0),0);
  const to=open?details.getBoundingClientRect().height:closedHeight;
  if(Math.abs(from-to)<1){settle(open);return}
  animation=details.animate([{height:from+'px'},{height:to+'px'}],{duration:250,easing:'cubic-bezier(.22,.61,.36,1)',fill:'both'});
  activeAccordionSettlers.add(finish);
  animation.onfinish=finish;
 }
 summary.addEventListener('click',e=>{
  if(e.defaultPrevented||e.button!==0||(e.target instanceof Element&&e.target.closest('a,button,input,select,textarea')))return;
  e.preventDefault();setOpen(!(animation?destination:details.open),true);
 });
 accordionSetters.set(details,setOpen);
 return setOpen;
}
// Native details keep keyboard navigation and screen-reader disclosure behavior.
function makeAccordion(sec,open=false){
 let heading=sec.firstElementChild;
 if(!heading)return null;
 if(heading.tagName!=='H2'){
  const oldTitle=heading.querySelector('h2');
  if(oldTitle){const label=document.createElement('span');for(const [k,v] of Object.entries(oldTitle.dataset))label.dataset[k]=v;label.append(...oldTitle.childNodes);oldTitle.replaceWith(label)}
  const h=document.createElement('h2');h.className=heading.className;h.append(...heading.childNodes);heading.replaceWith(h);heading=h;
 }
 const details=document.createElement('details');details.className='section-accordion';details.open=open;
 const summary=document.createElement('summary');summary.append(heading);
 const body=document.createElement('div');body.className='section-accordion-body';body.append(...sec.childNodes);
 details.append(summary,body);sec.append(details);sec.classList.add('accordion-section');
 const load=()=>{if(details.open)body.querySelectorAll('.paper-item:not([hidden])').forEach(revealImage)};
 details.addEventListener('toggle',load);load();
 const entry={sec,details,heading,body,load};
 entry.setOpen=installAccordionMotion(details,summary,()=>entry.load());
 return entry;
}
function accordionControls(before,entries){
 if(!entries.length)return;
 const bar=document.createElement('div');bar.className='accordion-controls';
 const expand=translated('button','Expand all','전체 펼치기'),collapse=translated('button','Collapse all','전체 접기');
 expand.type=collapse.type='button';
 for(const [btn,open] of [[expand,true],[collapse,false]])btn.addEventListener('click',()=>{entries.filter(x=>!x.sec.hidden).forEach(x=>{x.setOpen(open,true)})});
 bar.append(expand,collapse);before.before(bar);
}
function prepareYearAccordions(list,groups){
 for(const g of groups.values()){
  g.accordion=makeAccordion(g.sec);
  if(!g.total){g.total=document.createElement('small');g.total.className='paper-year-count';g.accordion.heading.append(g.total);
   // Preserve translated labels when adding a count to a previously translated heading.
   const h=g.accordion.heading;if(Object.hasOwn(h.dataset,'ko')){const label=translated('span',h.dataset.en,h.dataset.ko);delete h.dataset.en;delete h.dataset.ko;h.replaceChildren(label,g.total)}
  }
 }
 accordionControls(list,[...groups.values()].map(g=>g.accordion));
}
// Keep the complete data index, construct visible rows first, then fill the
// remaining DOM in bounded idle chunks. Explicit find/print/preview can flush.
function progressiveYearRows(groups,create){
 const entries=[];
 for(const g of groups.values()){
  g.items.forEach((entry,index)=>{entry.group=g;entry.index=index;entries.push(entry)});
 }
 function materialize(entry){
  if(entry.card)return;
  const g=entry.group,body=g.accordion?.body||g.sec;
  const next=g.items.slice(entry.index+1).find(x=>x.card)?.card||null;
  entry.card=create(entry);entry.card.hidden=entry.visible===false;
  body.insertBefore(entry.card,next);
 }
 function materializeGroup(g,all=false){for(const entry of g.items)if(all||entry.visible!==false)materialize(entry)}
 function finish(){for(const g of groups.values())materializeGroup(g,true)}
 function attach(){
  for(const g of groups.values()){
   const a=g.accordion;if(!a)continue;const load=a.load;
   a.load=()=>{if(a.details.open)materializeGroup(g);load()};
   a.details.addEventListener('toggle',a.load);
  }
 }
 function start(){
  if(window.ANMLDraftPreview){finish();return}
  let cursor=0;
  function schedule(){
   const chunk=deadline=>{
    let built=0;
    while(cursor<entries.length&&built<24&&(built===0||!deadline||deadline.didTimeout||deadline.timeRemaining()>2)){
     const entry=entries[cursor++];if(!entry.card){materialize(entry);built++}
    }
    if(cursor<entries.length)schedule();
   };
   if(typeof window.requestIdleCallback==='function')window.requestIdleCallback(chunk,{timeout:120});
   else setTimeout(()=>chunk(null),16);
  }
  requestAnimationFrame(()=>requestAnimationFrame(schedule));
  window.addEventListener('beforeprint',finish);
  window.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f')finish()},{capture:true});
 }
 return {attach,start,finish,materializeGroup};
}
let materializeHashTarget=()=>{};
function syncYearAccordions(groups,filtered,includeReview=false){
 let firstYear=true;
 for(const [key,g] of groups){const x=g.accordion;if(!x)continue;
  const review=includeReview&&key==='under-review';
  x.setOpen(!g.sec.hidden&&(filtered||review||firstYear));
  if(!g.sec.hidden&&!review)firstYear=false;
 }
}
function setupSectionAccordions(selector,openIndexes=[0]){
 const sections=[...main.querySelectorAll(selector)],entries=sections.map((sec,i)=>makeAccordion(sec,openIndexes.includes(i))).filter(Boolean);
 if(sections.length)accordionControls(sections[0],entries);
}
function linkedId(prefix){
 if(!location.hash.startsWith('#'+prefix))return '';
 try{return decodeURIComponent(location.hash.slice(prefix.length+1))}catch{return ''}
}
const flashTimers=new WeakMap();
function markLinked(target,center=true){
 if(!target)return;
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(!target.isConnected||!target.getClientRects().length)return;
  if(center)target.scrollIntoView({block:'center',behavior:'instant'});
  target.classList.add('linked-record');
  clearTimeout(flashTimers.get(target));
  flashTimers.set(target,setTimeout(()=>target.classList.remove('linked-record'),2000));
 }));
}
function revealAccordionHash(){
 let id;try{id=decodeURIComponent(location.hash.slice(1))}catch{return}
 if(!id)return;materializeHashTarget(id);const target=document.getElementById(id);
 if(!target||!main.contains(target))return;
 const details=target.closest('details.section-accordion')||target.querySelector(':scope > details.section-accordion');
 if(details){const setOpen=accordionSetters.get(details);if(setOpen)setOpen(true);else details.open=true;details.querySelectorAll('.paper-item:not([hidden])').forEach(revealImage);markLinked(target)}
 else if(/^(?:professor-summary(?:-\d+)?|facility-item-\d+|lecture-(?:undergraduate|graduate)-[12])$/.test(id))markLinked(target);
}


if(['paper','leader-paper'].includes(key)&&window.ANMLContent?.publications){
document.querySelector('.detail-page').classList.add('paper-page');
const leaderOnly=key==='leader-paper';const papers=window.ANMLContent.publications.filter(p=>!leaderOnly||p.leaderProject===true);
if(leaderOnly&&!papers.length){const p=translated('p','No project publications have been registered yet.','아직 등록된 리더과제 논문이 없습니다.');p.className='section-empty-state';main.append(p);return}
const make=(tag,cls)=>{const e=document.createElement(tag);if(cls)e.className=cls;return e};
const statuses={'published':['Published','출판 완료'],'in press':['In press','게재 예정'],'accepted':['Accepted','게재 승인'],'revised':['Revised','수정본 제출'],'submitted':['Submitted','투고']};
const overview=make('div','paper-overview');
const addMetric=(value,en,ko)=>{const item=make('div','paper-metric');const n=make('strong');n.textContent=value;item.append(n,translated('span',en,ko));overview.append(item);return n};
addMetric(papers.filter(x=>x.status==='published').length.toLocaleString('en-US'),'Publications','출판 논문');let citationMetric,hMetric;if(leaderOnly){addMetric(papers.filter(x=>['in press','accepted'].includes(x.status)).length.toLocaleString('en-US'),'In press / accepted','게재 예정·승인');addMetric(papers.length.toLocaleString('en-US'),'Total records','전체 기록')}else{citationMetric=addMetric('—','Total citations','총 피인용 수');hMetric=addMetric('—','h-index','h-index')}
const years=Array.from(new Set(papers.map(x=>x.year))).sort((a,b)=>b-a);main.append(overview);
if(!leaderOnly)window.ANMLReadImpactMetrics().then(d=>{if(!window.ANMLValidateImpactMetrics(d))throw Error('Invalid metrics');citationMetric.textContent=d.citations.toLocaleString('en-US');hMetric.textContent=d.h_index.toLocaleString('en-US');const source=document.createElement('div');overview.after(source);window.ANMLShowScholarSource(source,d)}).catch(()=>{citationMetric.title=hMetric.title='Citation metrics not available';});
const bar=make('div','paper-controls');
const searchGroup=make('div','paper-control');const searchLabel=translated('label','Search publications','논문 검색');searchLabel.htmlFor='paper-search';const input=make('input');input.id='paper-search';input.type='search';input.autocomplete='off';searchGroup.append(searchLabel,input);
function selectField(id,en,ko,options){const wrap=make('div','paper-control');const label=translated('label',en,ko);label.htmlFor=id;const select=make('select');select.id=id;options.forEach(([value,en,ko])=>{const option=translated('option',en,ko);option.value=value;select.append(option)});wrap.append(label,select);bar.append(wrap);return select}
bar.append(searchGroup);const yearSelect=selectField('paper-year','Year','연도',[['','All years','전체 연도'],...years.map(y=>[String(y),String(y),String(y)])]);
const statusSelect=selectField('paper-status','Status','출판 상태',[['','All records','전체 기록'],['published','Published','출판 완료'],...Object.entries(statuses).filter(([k])=>k!=='published'&&papers.some(p=>p.status===k)).map(([k,v])=>[k,...v])]);
main.append(bar);
const list=make('div','paper-list');main.append(list);
const sections=new Map();const rendered=[];
const groupKey=p=>['published','in press','accepted'].includes(p.status)?String(p.year):'under-review';
const orderedPapers=papers.slice().sort((a,b)=>{const ga=groupKey(a),gb=groupKey(b);if(ga===gb)return 0;if(ga==='under-review')return -1;if(gb==='under-review')return 1;return Number(gb)-Number(ga)});
orderedPapers.forEach(p=>{const key=groupKey(p);if(!sections.has(key)){const sec=make('section','paper-year-group');if(key==='under-review')sec.classList.add('paper-review-group');const title=make('h2','paper-year-heading');const year=key==='under-review'?translated('span','Under Review','심사 중'):make('span');if(key!=='under-review')year.textContent=key;const total=make('small','paper-year-count');title.append(year,total);sec.append(title);list.append(sec);sections.set(key,{sec,total,count:0,items:[]})}
const entry={p,key,card:null,visible:true,search:paperSearchText(p)};sections.get(key).items.push(entry);rendered.push(entry)});
function paperBibliography(p){
 const dateLabel=window.ANMLContent.paperDate(p),publisher=String(p.publisher??'').trim(),prefix=p.citation?p.citation+'. · ':'';
 const publisherName=prefix&&publisher.startsWith(prefix)?publisher.slice(prefix.length).replace(/\.$/, ''):publisher;
 return [p.citation,dateLabel,publisherName].map(v=>String(v??'').trim()).filter(Boolean);
}
function paperSearchText(p){
 const journal=p.journal?(p.impact?p.journal+' (IF='+p.impact+')':p.journal):'';
 return [p.title,p.authors,p.journal,p.year,p.note,[journal,...paperBibliography(p),p.status,statuses[p.status]?.[1]].filter(Boolean).join(', ')].join(' ').normalize('NFKC').toLowerCase().replace(/\s+/g,' ').replace(/\.\s*-/g,'.-');
}
function makePaperCard(p){
const item=make('article','paper-item');item.id='paper-'+p.num;item.dataset.visualTarget='paper:'+p.num;
const num=make('span','paper-index');num.textContent=p.num;
const details=make('div','paper-details');const title=make('h3');if(p.url){const a=make('a','paper-title-link');ANMLContent.renderTitle(a,p);a.href=p.url;a.target='_blank';a.rel='noopener noreferrer';if(p.linkKind==='scholar-search'){a.title='Search Google Scholar';const hint=translated('span',' [Google Scholar]',' [Google Scholar 검색]');hint.className='paper-search-hint';a.append(hint)}title.append(a)}else{ANMLContent.renderTitle(title,p)}
const authors=renderPublicationAuthors('paper-authors',p.authors||'');
const citation=make('div','paper-citation');
if(p.journal){
  const journal=make('em');
  journal.textContent=p.impact?p.journal+' (IF='+p.impact+')':p.journal;
  citation.append(journal);
}
const bibliography=paperBibliography(p);
if(bibliography.length) citation.append((citation.childNodes.length?', ':'')+bibliography.join(', '));
if(p.status){
  const status=translated('span',p.status,statuses[p.status]?.[1]||p.status);
  status.className='paper-status';
  status.dataset.status=p.status;
  if(citation.childNodes.length) citation.append(', ');
  citation.append(status);
}
details.append(title,authors,citation);
if(p.note){const note=make('p','paper-note');note.textContent=p.note;details.append(note)}

item.append(num,details);if(p.cover){const cover=make('a','paper-cover');cover.href=p.cover;cover.target='_blank';cover.rel='noopener noreferrer';const img=make('img');img.dataset.deferredSrc=p.cover;img.alt='Journal cover: '+p.journal;img.loading='lazy';img.decoding='async';img.addEventListener('error',()=>{cover.remove();item.classList.remove('has-cover')});cover.append(img);item.classList.add('has-cover');item.append(cover)}return item}
const empty=translated('p',leaderOnly&&!papers.length?'No project publications have been registered yet.':'No matching publications.',leaderOnly&&!papers.length?'아직 등록된 리더과제 논문이 없습니다.':'검색 조건에 맞는 논문이 없습니다.');empty.className='paper-empty';empty.setAttribute('role','status');main.append(empty);
const summary=make('p','paper-results');summary.setAttribute('role','status');summary.setAttribute('aria-atomic','true');const resultNum=make('strong');const resultLabel=translated('span',' records','건');summary.append(resultNum,resultLabel);main.insertBefore(summary,list);
prepareYearAccordions(list,sections);const paperRows=progressiveYearRows(sections,entry=>makePaperCard(entry.p));paperRows.attach();updateListURL({page:null});
materializeHashTarget=id=>{const entry=rendered.find(row=>'paper-'+row.p.num===id);if(entry){const g=sections.get(entry.key);paperRows.materializeGroup(g,true);g.accordion.setOpen(true)}};
function update(){const query=input.value.trim().normalize('NFKC').toLowerCase().replace(/\s+/g,' ').replace(/\.\s*-/g,'.-');const matched=rendered.filter(({p,search})=>(!yearSelect.value||String(p.year)===yearSelect.value)&&(!statusSelect.value||p.status===statusSelect.value)&&search.includes(query));const shown=new Set(matched);sections.forEach(x=>x.count=0);rendered.forEach(row=>{const visible=shown.has(row);row.visible=visible;if(row.card)row.card.hidden=!visible;if(visible){sections.get(row.key).count++}});sections.forEach(x=>{x.sec.hidden=!x.count;x.total.textContent=x.count});resultNum.textContent=matched.length;empty.hidden=matched.length!==0;syncYearAccordions(sections,Boolean(query||yearSelect.value||statusSelect.value),true)}
bindListFilters({q:input,year:yearSelect,status:statusSelect});input.addEventListener('input',update);yearSelect.addEventListener('change',update);statusSelect.addEventListener('change',update);
if(location.hash.startsWith('#paper-')){input.value='';yearSelect.value='';statusSelect.value='';updateListURL({q:null,year:null,status:null});update(false);revealAccordionHash()}else update(false);
paperRows.start();
}else if(['patent','leader-patent','international-conference','local-conference','book'].includes(key)&&window.ANMLContent){
const category={'patent':'patent','leader-patent':'patent','international-conference':'international','local-conference':'local','book':'book'}[key],conference=category==='international'||category==='local',records=(window.ANMLContent[category]||[]).filter(r=>key!=='leader-patent'||r.leaderProject===true);
if(key==='leader-patent'&&!records.length){const p=translated('p','No project patents have been registered yet.','아직 등록된 리더과제 특허가 없습니다.');p.className='section-empty-state';main.append(p);return}
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
const tools=make('div','news-controls archive-tools'),searchBox=make('div'),yearBox=make('div'),search=make('input'),year=make('select');search.id='archive-search';search.type='search';year.id='archive-year';const sl=translated('label','Search records','실적 검색'),yl=translated('label','Year','연도');sl.htmlFor=search.id;yl.htmlFor=year.id;searchBox.append(sl,search);yearBox.append(yl,year);tools.append(searchBox,yearBox);
const all=translated('option','All years','전체 연도');all.value='';year.append(all);const years=[...new Set(records.map(r=>r.year||'?'))].sort((a,b)=>a==='?'?1:b==='?'?-1:b.localeCompare(a));for(const y of years){const op=y==='?'?translated('option','Year unspecified','연도 미기재'):make('option','',y);op.value=y;year.append(op)}
let invitedOnly=null;if(conference){const wrap=make('div','archive-invited-filter'),label=make('label');invitedOnly=make('input');invitedOnly.type='checkbox';label.append(invitedOnly,translated('span','Invited / Keynote / Plenary only','초청 발표만 보기'));wrap.append(label);tools.append(wrap)}
const overview=make('div','archive-summary');overview.append(make('strong','',String(records.length)),translated('span',' records',' 건'));if(conference)overview.append(make('span','archive-invited-total',' · '+records.filter(r=>r.invited===true).length+' '),translated('span','invited talks','초청 발표'));main.append(overview,tools);
const list=make('div','archive-records news-archive');const groups=new Map();const types={invited:['Invited Talk','초청 발표'],keynote:['Keynote Talk','기조 발표'],plenary:['Plenary Talk','전체회의 발표'],oral:['Oral','구두 발표'],poster:['Poster','포스터 발표']};
for(const y of years){const sec=make('section','news-year');sec.append(y==='?'?translated('h2','Year unspecified','연도 미기재'):make('h2','paper-year-heading',y));groups.set(y,{sec,items:[]});list.append(sec)}
function makeArchiveCard(r){const card=make('article','item news-record archive-entry'+(conference?' conference-entry':''));if(r.id)card.dataset.visualTarget='archive:'+category+':'+r.id;if(window.ANMLDraftPreview)card.dataset.previewFocus='archive:'+r.num;const num=make('span','archive-num',String(r.num));const body=make('div','archive-body'),h=make('h3');window.ANMLContent.renderTitle(h,r);body.append(h);if(r.authors)body.append(renderPublicationAuthors('archive-authors',r.authors));if(conference){const kinds=(r.legacyTypes||[r.type]).filter(k=>types[k]);if(r.conference){const suffix=kinds.length?' ('+kinds.map(k=>types[k][0]).join(', ').replace(/ /g,'\u00a0')+')':'';const suffixKo=kinds.length?' ('+kinds.map(k=>types[k][1]).join(', ').replace(/ /g,'\u00a0')+')':'';const label=translated('p',r.conference+suffix,r.conference+suffixKo);label.className='archive-details conference-name';body.append(label)}const date=window.ANMLContent.conferenceDate(r);const meta=[r.location,date].filter(Boolean).join(' · ');if(meta)body.append(make('p','archive-details conference-location-date',meta));}else if(category==='patent'){const meta=make('div','patent-meta');const patentLine=(en,ko,value)=>{if(!value)return;const line=make('p','archive-details');line.append(translated('strong',en+': ',ko+': '),document.createTextNode(value));meta.append(line)};const countries={'대한민국':'Republic of Korea','미국':'United States','PCT (국제출원)':'PCT (international application)'};if(r.filingCountry){const line=make('p','archive-details');line.append(translated('strong','Filing country: ','출원국: '),translated('span',countries[r.filingCountry]||r.filingCountry,r.filingCountry));meta.append(line)};patentLine('Application No.','출원번호',[r.applicationNumber,r.applicationDate?'('+window.ANMLContent.formatArchiveDate(r.applicationDate)+')':''].filter(Boolean).join(' '));patentLine('Registration No.','등록번호',[r.registrationNumber,r.registrationDate?'('+window.ANMLContent.formatArchiveDate(r.registrationDate)+')':''].filter(Boolean).join(' '));if(meta.childElementCount)body.append(meta);}else if(r.details)body.append(make('p','archive-details',window.ANMLContent.bookDetails(r)));card.append(num,body);return card}
const archiveEntries=records.slice().sort((a,b)=>b.num-a.num).map(r=>({r,card:null,visible:true}));
for(const entry of archiveEntries)groups.get(entry.r.year||'?').items.push(entry);
const archiveRows=progressiveYearRows(groups,entry=>makeArchiveCard(entry.r));

main.append(list);const searchStatus=make('p','sr-only');searchStatus.setAttribute('role','status');searchStatus.setAttribute('aria-atomic','true');main.append(searchStatus);const empty=translated('p',key==='leader-patent'&&!records.length?'No project patents have been registered yet.':'No matching records.',key==='leader-patent'&&!records.length?'아직 등록된 리더과제 특허가 없습니다.':'검색 결과가 없습니다.');empty.hidden=true;main.append(empty);
const foldYears=category!=='book';const archivePager=foldYears?null:pager(list,30,()=>filter(false));if(foldYears){prepareYearAccordions(list,groups);archiveRows.attach();updateListURL({page:null})}else archiveRows.finish();function filter(reset=true){if(reset)archivePager?.reset();const q=search.value.trim().toLocaleLowerCase();const matched=[];for(const [y,g] of groups)for(const entry of g.items){const r=entry.r;if((!year.value||year.value===y)&&(!invitedOnly?.checked||r.invited===true)&&[r.num,r.title,r.authors,r.year,r.conference,r.location,r.startDate,r.endDate,r.partialDate,r.legacyDateLabel,r.details,r.applicationNumber,r.applicationDate,r.filingCountry,r.registrationNumber,r.registrationDate,r.type,...(r.legacyTypes||[])].join(' ').toLocaleLowerCase().includes(q))matched.push(entry)}const shown=new Set(archivePager?archivePager.slice(matched):matched);for(const g of groups.values()){let visible=0;for(const entry of g.items){entry.visible=shown.has(entry);if(entry.card)entry.card.hidden=!entry.visible;if(entry.visible)visible++}g.sec.hidden=!visible;if(g.total)g.total.textContent=String(visible)}if(foldYears)syncYearAccordions(groups,Boolean(q||year.value||invitedOnly?.checked));empty.hidden=!!matched.length;searchStatus.textContent=document.documentElement.lang==='ko'?'검색 결과 '+matched.length+'건':matched.length+' matching records'}bindListFilters({q:search,year,invited:invitedOnly});search.addEventListener('input',filter);year.addEventListener('change',filter);invitedOnly?.addEventListener('change',filter);filter(false);
if(foldYears)archiveRows.start();

}else if(key==='gallery'||key==='seminar'){
 const make=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
 const bi=(tag,en,ko)=>translated(tag,en||ko||'',ko||en||'');
 const records=(key==='gallery'?window.ANMLContent.gallery:window.ANMLContent.seminars)||[];
 const empty=(en,ko)=>{const p=bi('p',en,ko);p.className='board-empty';p.setAttribute('role','status');return p};
 if(key==='gallery'){
  const tools=make('div','news-controls'),sw=make('div'),yw=make('div'),search=make('input'),year=make('select');search.type='search';search.id='gallery-search';year.id='gallery-year';const sl=bi('label','Search albums','앨범 검색'),yl=bi('label','Year','연도');sl.htmlFor=search.id;yl.htmlFor=year.id;const all=bi('option','All years','전체 연도');all.value='';year.append(all);for(const y of [...new Set(records.map(r=>r.date.slice(0,4)))].sort().reverse()){const op=make('option','',y);op.value=y;year.append(op)}sw.append(sl,search);yw.append(yl,year);tools.append(sw,yw);main.append(tools);
  const grid=make('div','album-grid'),message=empty('No matching albums.','검색 결과가 없습니다.');main.append(grid,message);const galleryPager=pager(grid,12,()=>render(false));const scrollRoom=make('div','gallery-scroll-room');scrollRoom.setAttribute('aria-hidden','true');main.append(scrollRoom);const sorted=records.slice().sort((a,b)=>b.date.localeCompare(a.date));const valid=p=>typeof p==='string'&&/^covers\/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$/i.test(p);
  // One native modal for every album: the original link remains a fallback.
  const lightbox=make('dialog','gallery-lightbox'),stage=make('div','gallery-lightbox-stage'),image=make('img','gallery-lightbox-image'),toolbar=make('div','gallery-lightbox-toolbar'),caption=make('span','gallery-lightbox-caption'),count=make('span','gallery-lightbox-count');
  const close=make('button','gallery-lightbox-close','×'),prev=make('button','gallery-lightbox-prev','‹'),next=make('button','gallery-lightbox-next','›');
  const language=()=>document.documentElement.lang==='ko';
  function labelButton(button,en,ko){button.type='button';button.setAttribute('aria-label',language()?ko:en);button.title=language()?ko:en}
  lightbox.id='gallery-lightbox';lightbox.setAttribute('aria-label',language()?'사진 확대 보기':'Photo viewer');
  caption.id='gallery-lightbox-caption';lightbox.setAttribute('aria-describedby',caption.id);
  count.setAttribute('aria-live','polite');count.setAttribute('aria-atomic','true');
  close.autofocus=true;image.decoding='async';
  toolbar.append(caption,count);stage.append(image);lightbox.append(close,prev,stage,next,toolbar);document.body.append(lightbox);
  let lightboxState=null;
  function showPhoto(index){
   const state=lightboxState;if(!state)return;
   const n=state.paths.length;state.index=(index+n)%n;
   const title=language()?(state.album.titleKo||state.album.titleEn):(state.album.titleEn||state.album.titleKo);
   image.alt=title||'';image.src=window.ANMLPreviewAsset(state.paths[state.index]);
   caption.textContent=title||'';count.textContent=(state.index+1)+' / '+n;
   prev.hidden=next.hidden=n<2;
  }
  function openPhoto(event,album,paths,index,trigger){
   if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||typeof lightbox.showModal!=='function')return;
   event.preventDefault();cancelAlbumAlignment(true);
   lightboxState={album,paths,index,trigger};
   labelButton(close,'Close photo viewer','사진 확대 닫기');labelButton(prev,'Previous photo','이전 사진');labelButton(next,'Next photo','다음 사진');
   lightbox.setAttribute('aria-label',language()?'사진 확대 보기':'Photo viewer');
   showPhoto(index);lightbox.showModal();document.documentElement.classList.add('gallery-lightbox-open');close.focus({preventScroll:true});
  }
  close.addEventListener('click',()=>lightbox.close());
  prev.addEventListener('click',()=>showPhoto(lightboxState.index-1));
  next.addEventListener('click',()=>showPhoto(lightboxState.index+1));
  lightbox.addEventListener('click',event=>{if(event.target===lightbox||event.target===stage)lightbox.close()});
  let swipeStart=null;
  stage.style.touchAction='pan-y pinch-zoom';
  stage.addEventListener('touchstart',event=>{
   const t=event.touches[0];
   swipeStart=event.touches.length===1&&lightboxState?.paths.length>1
    ?{x:t.clientX,y:t.clientY,id:t.identifier,state:lightboxState}:null;
  },{passive:true});
  stage.addEventListener('touchcancel',()=>{swipeStart=null},{passive:true});
  stage.addEventListener('touchend',event=>{
   const start=swipeStart,t=event.changedTouches[0];swipeStart=null;
   if(!start||start.state!==lightboxState||event.touches.length||t.identifier!==start.id)return;
   const dx=t.clientX-start.x,dy=t.clientY-start.y;
   if(Math.abs(dx)<44||Math.abs(dx)<1.5*Math.abs(dy))return;
   if(event.cancelable)event.preventDefault();
   showPhoto(lightboxState.index+(dx<0?1:-1));
  },{passive:false});
  lightbox.addEventListener('keydown',event=>{
   if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();showPhoto(lightboxState.index+(event.key==='ArrowLeft'?-1:1))}
  });
  lightbox.addEventListener('close',()=>{
   const trigger=lightboxState?.trigger;lightboxState=null;document.documentElement.classList.remove('gallery-lightbox-open');image.removeAttribute('src');
   if(trigger?.isConnected)trigger.focus({preventScroll:true});
  });
  // Keep gallery navigation deterministic even when a previous album collapses,
  // late image layout shifts occur, or the native smooth scroll is interrupted.
  let activeAlbum=null,alignment=null;
  function cancelAlbumAlignment(interrupt=false){
   if(!alignment)return;
   cancelAnimationFrame(alignment.frame);alignment=null;
   document.documentElement.classList.remove('gallery-aligning');
   if(interrupt)window.scrollTo({top:window.scrollY,behavior:'instant'});
  }
  function closeAlbum(card){
   card.open=false;
   if(activeAlbum===card){if(linkedId('album-'))updateListURL({},true);activeAlbum=null;cancelAlbumAlignment(true);scrollRoom.style.height='0px'}
  }
  function alignAlbum(card,summary){
   cancelAlbumAlignment(true);
   const job={card,frame:0};alignment=job;
   document.documentElement.classList.add('gallery-aligning');
   const title=summary.querySelector('small')||summary.querySelector('h3')||summary;
   const position=()=>{
    const header=document.querySelector('header.top'),mode=header&&getComputedStyle(header).position;
    const offset=mode==='sticky'||mode==='fixed'?header.getBoundingClientRect().height:0;
    return Math.max(0,window.scrollY+title.getBoundingClientRect().top-offset-16);
   };
   function target(){
    const top=position(),scroller=document.scrollingElement||document.documentElement;
    const room=scrollRoom.getBoundingClientRect().height;
    const maxWithoutRoom=Math.max(0,scroller.scrollHeight-scroller.clientHeight-room);
    const deficit=Math.max(0,Math.ceil(top-maxWithoutRoom));
    const height=deficit?deficit+4:0;
    if(Math.abs(room-height)>1)scrollRoom.style.height=height+'px';
    return position();
   }
   const valid=()=>alignment===job&&activeAlbum===card&&card.open&&card.isConnected;
   const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
   job.frame=requestAnimationFrame(()=>{
    if(!valid())return;
    job.frame=requestAnimationFrame(()=>{
     if(!valid())return;
     const started=performance.now(),from=window.scrollY;
     let stableSince=null;
     // Own the animation instead of relying on a native smooth scroll whose
     // destination can be clamped or cancelled by a collapsing grid or focus.
     function settle(now){
      if(!valid())return;
      const elapsed=now-started,desired=target();
      const progress=reduce.matches?1:Math.min(1,elapsed/360);
      const next=from+(desired-from)*(1-Math.pow(1-progress,3));
      if(Math.abs(window.scrollY-next)>1)window.scrollTo({top:next,behavior:'instant'});
      if(progress===1&&Math.abs(position()-window.scrollY)<=2){
       stableSince??=now;
      }else stableSince=null;
      // Keep the guard active after reaching the title: lazy images, fonts,
      // focus and scroll-height clamping can change the layout a little later.
      // Explicit user scrolling or interaction cancels it immediately.
      if(elapsed>=1400&&stableSince!==null&&now-stableSince>=250){
       cancelAlbumAlignment();return;
      }
      if(elapsed>=2500){
       window.scrollTo({top:target(),behavior:'instant'});
       cancelAlbumAlignment();return;
      }
      job.frame=requestAnimationFrame(settle);
     }
     job.frame=requestAnimationFrame(settle);
    });
   });
  }
  // Do not fight intentional scrolling or the user's next click.
  for(const event of ['wheel','touchstart','pointerdown'])window.addEventListener(event,()=>cancelAlbumAlignment(true),{passive:true,capture:true});
  window.addEventListener('keydown',event=>{if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key))cancelAlbumAlignment(true)},true);
  function cardFor(r){
   const paths=(r.images||[]).filter(valid),card=make('details','album-card'),summary=make('summary');if(r.id)card.dataset.visualTarget='gallery:'+r.id;if(window.ANMLDraftPreview)card.dataset.previewFocus='gallery:'+r.id;
   if(paths.length){const img=make('img');img.src=window.ANMLPreviewAsset(valid(r.thumbnail)?r.thumbnail:paths[0]);img.loading='lazy';img.decoding='async';img.alt=r.titleEn||r.titleKo||'';if(valid(r.thumbnail))img.addEventListener('error',()=>{if(img.getAttribute('src')!==paths[0])img.src=window.ANMLPreviewAsset(paths[0])},{once:true});summary.append(img)}
   const metadata=make('small');metadata.append(make('span','album-date',window.ANMLContent.formatArchiveDate(r.date)),' · '+paths.length);summary.append(metadata,bi('h3',r.titleEn,r.titleKo),bi('p','View album','앨범 보기'));card.append(summary);
   const body=make('div','album-body');if(r.descriptionEn||r.descriptionKo)body.append(bi('p',r.descriptionEn,r.descriptionKo));const photos=make('div','album-photos');body.append(photos);card.append(body);
   function openAlbum(){
    if(activeAlbum===card&&card.open)return;
    cancelAlbumAlignment(true);
    activeAlbum=card;
    if(r.id){const url=new URL(location.href);url.hash='album-'+encodeURIComponent(r.id);history.replaceState(history.state,'',url.href)}
    for(const other of grid.querySelectorAll('details.album-card[open]'))if(other!==card)other.open=false;
    card.open=true;
    // A reveal translation must not change the position of the selected heading.
    card.classList.add('is-visible');
    if(!photos.childElementCount)paths.forEach((p,index)=>{const a=make('a');a.href=p;a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('aria-haspopup','dialog');const img=make('img');img.src=window.ANMLPreviewAsset(p);img.loading='lazy';img.decoding='async';img.alt=r.titleEn||r.titleKo||'';a.append(img);a.addEventListener('click',event=>openPhoto(event,r,paths,index,a));photos.append(a)});
    alignAlbum(card,summary);
   }
   // Native toggle events are asynchronous; select the latest clicked album
   // synchronously. Retain toggle support for keyboard/programmatic state changes.
   summary.addEventListener('click',event=>{if(event.defaultPrevented)return;event.preventDefault();if(card.open)closeAlbum(card);else openAlbum()});
   card.addEventListener('toggle',()=>{if(!card.isConnected)return;if(card.open){if(activeAlbum!==card)openAlbum()}else if(activeAlbum===card)closeAlbum(card)});
   return card;
  }
  function matchingAlbums(){const q=search.value.trim().normalize('NFKC').toLowerCase();return sorted.filter(r=>(!year.value||r.date.startsWith(year.value))&&[r.titleKo,r.titleEn,r.descriptionKo,r.descriptionEn,r.date,window.ANMLContent.formatArchiveDate(r.date)].join(' ').normalize('NFKC').toLowerCase().includes(q));}
  function render(reset=true){if(reset)galleryPager.reset();const matched=matchingAlbums();cancelAlbumAlignment(true);activeAlbum=null;scrollRoom.style.height='0px';grid.replaceChildren(...galleryPager.slice(matched).map(cardFor));message.hidden=!!matched.length}
  bindListFilters({q:search,year});search.addEventListener('input',render);year.addEventListener('change',render);
  function visitAlbum(){
   const id=linkedId('album-');if(!id)return false;
   let i=matchingAlbums().findIndex(r=>String(r.id)===id);
   if(i<0){
    i=sorted.findIndex(r=>String(r.id)===id);if(i<0)return false;
    search.value='';year.value='';updateListURL({q:null,year:null});
   }
   galleryPager.setPage(Math.floor(i/12)+1);render(false);
   const card=grid.children[i%12];card.querySelector('summary').click();
   markLinked(card.querySelector('summary'),false);return true;
  }
  if(!visitAlbum())render(false);window.addEventListener('hashchange',visitAlbum);

 }else{
  main.classList.add('seminar-content');const now=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const rows=records.slice().sort((a,b)=>a.date.localeCompare(b.date));const slots=[['research1','Research I','연구발표 1'],['research2','Research II','연구발표 2'],['journal','Journal Review','논문소개']];
  function person(p){return typeof p==='string'?make('span','',p):bi('span',p?.en||p?.ko||'TBD',p?.ko||p?.en||'미정')}
  const intro=bi('p','Weekly seminar · Every Monday','주간 세미나 · 매주 월요일');intro.className='weekly-intro';main.append(intro);
  const next=rows.find(r=>r.date>=now&&r.status!=='off');const hero=make('section','weekly-next');hero.append(bi('small','NEXT SEMINAR','다음 세미나'));
  if(next){hero.dataset.visualTarget='seminars:'+next.date;hero.append(make('h2','weekly-next-date',window.ANMLContent.formatArchiveDate(next.date)),bi('p','Monday','월요일'));const speakers=make('div','weekly-speakers'),research=make('section','weekly-role-group weekly-research-group'),journal=make('section','weekly-role-group weekly-journal-group');research.append(bi('h3','Research Presentations','연구발표'));journal.append(bi('h3','Journal Review','논문소개 발표'));const researchPeople=make('div','weekly-research-people');for(const [i,slot] of ['research1','research2'].entries()){const item=make('div','weekly-speaker');item.append(make('span','weekly-slot-index',String(i+1).padStart(2,'0')),person(next[slot]));researchPeople.append(item)}research.append(researchPeople);const item=make('div','weekly-speaker');item.append(make('span','weekly-slot-index','03'),person(next.journal));journal.append(item);speakers.append(research,journal);hero.append(speakers);}else hero.append(bi('h2','No upcoming seminar scheduled.','예정된 세미나가 없습니다.'),bi('p','The next schedule will be posted here.','다음 일정이 등록되면 여기에 표시됩니다.'));main.append(hero);
  const cutoffDate=new Date(now+'T00:00:00Z'),day=cutoffDate.getUTCDate();cutoffDate.setUTCDate(1);cutoffDate.setUTCMonth(cutoffDate.getUTCMonth()-4);const lastDay=new Date(Date.UTC(cutoffDate.getUTCFullYear(),cutoffDate.getUTCMonth()+1,0)).getUTCDate();cutoffDate.setUTCDate(Math.min(day,lastDay));const cutoff=cutoffDate.toISOString().slice(0,10);
  const upcoming=rows.filter(r=>r.date>=now),recent=rows.filter(r=>r.date<now&&r.date>=cutoff).reverse();
  function renderSchedule(parent,filtered,emptyEn,emptyKo,param='page'){if(!filtered.length){updateListURL({[param]:null});parent.append(empty(emptyEn,emptyKo));return}const wrap=make('div','weekly-table-wrap'),table=make('table','weekly-schedule'),thead=make('thead'),header=make('tr');const dateHead=bi('th','Date','날짜');dateHead.scope='col';dateHead.rowSpan=2;const researchHead=bi('th','Research Presentations','연구발표');researchHead.className='weekly-research-head';researchHead.colSpan=2;researchHead.scope='colgroup';const journalHead=bi('th','Journal Review','논문소개 발표');journalHead.className='weekly-journal-head';journalHead.rowSpan=2;journalHead.scope='col';header.append(dateHead,researchHead,journalHead);const subheader=make('tr','weekly-subheader');for(const label of ['I','II']){const th=make('th','weekly-research-subhead',label);th.scope='col';subheader.append(th)}thead.append(header,subheader);const tbody=make('tbody');table.append(thead,tbody);wrap.append(table);parent.append(wrap);const schedulePager=pager(wrap,20,draw,param);
   function draw(){tbody.replaceChildren();for(const r of schedulePager.slice(filtered)){const tr=make('tr',r.status==='off'?'weekly-cancelled':r===next?'weekly-current':r.date<now?'weekly-past':'');tr.dataset.visualTarget='seminars:'+r.date;if(window.ANMLDraftPreview)tr.dataset.previewFocus='seminars:'+r.date;const date=make('th','weekly-date',window.ANMLContent.formatArchiveDate(r.date));date.scope='row';date.title=window.ANMLContent.formatArchiveDate(r.date);tr.append(date);if(r.status==='off'){const td=make('td','weekly-off-cell');td.colSpan=3;td.append(bi('span','No seminar','휴회'));tr.append(td)}else for(const [slot] of slots){const td=make('td',slot==='journal'?'weekly-journal-cell':'weekly-research-cell');td.append(person(r[slot]));tr.append(td)}tbody.append(tr)}}draw()
  }
  const upcomingSection=make('section','weekly-upcoming');upcomingSection.append(bi('h2','Upcoming Schedule','예정된 일정'));renderSchedule(upcomingSection,upcoming,'No upcoming schedule registered.','등록된 예정 일정이 없습니다.');main.append(upcomingSection);
  const past=make('details','weekly-history'),summary=bi('summary','Past Seminars · Last 4 Months','지난 일정 · 최근 4개월');past.append(summary);const pastBody=make('div','weekly-history-body');past.append(pastBody);renderSchedule(pastBody,recent,'No recent seminar records.','최근 세미나 기록이 없습니다.','pastPage');if(pageFromURL('pastPage')>1)past.open=true;main.append(past);installAccordionMotion(past,summary);


 }
}else if(key==='news'&&window.ANMLContent){
const news=window.ANMLContent.news.slice().sort((a,b)=>b.date.localeCompare(a.date));const make=(tag,cls)=>{const e=document.createElement(tag);if(cls)e.className=cls;return e};
document.querySelector('.detail-page').classList.add('news-page');
const categoryOf=r=>r.category==='highlight'?'highlight':'lab';
const newsTabs=make('div','news-category-tabs');newsTabs.setAttribute('role','group');window.ANMLAccessibleLabel(newsTabs,'News categories','소식 분류');
let category=(window.ANMLRouteParams?window.ANMLRouteParams():new URLSearchParams(location.search)).get('category')==='lab'?'lab':'highlight';
const categoryButtons=new Map();
for(const [value,en,ko] of [['highlight','Highlights','주요 소식'],['lab','Lab News','연구실 소식']]){
 const button=make('button','news-category-tab');button.type='button';button.append(translated('span',en,ko));
 const count=make('span','news-category-count');count.textContent=String(news.filter(r=>categoryOf(r)===value).length);button.append(count);
 button.setAttribute('aria-pressed',String(category===value));categoryButtons.set(value,button);
 button.addEventListener('click',()=>{if(category===value)return;category=value;for(const [v,b] of categoryButtons)b.setAttribute('aria-pressed',String(v===category));updateListURL({category:category==='highlight'?null:category},true);filter()});
 newsTabs.append(button)
}
main.append(newsTabs);
const toolbar=make('div','news-controls');const searchWrap=make('div');const searchLabel=translated('label','Search news','소식 검색');searchLabel.htmlFor='news-search';const search=make('input');search.type='search';search.id='news-search';searchWrap.append(searchLabel,search);
const yearWrap=make('div');const yearLabel=translated('label','Year','연도');yearLabel.htmlFor='news-year';const year=make('select');year.id='news-year';const all=translated('option','All years','전체 연도');all.value='';year.append(all);for(const y of [...new Set(news.map(r=>r.date.slice(0,4)))]){const opt=make('option');opt.value=opt.textContent=y;year.append(opt)}yearWrap.append(yearLabel,year);toolbar.append(searchWrap,yearWrap);main.append(toolbar);
const list=make('div','archive-records news-archive');const groups=new Map();for(const r of news){const y=r.date.slice(0,4);if(!groups.has(y)){const sec=make('section','news-year');const h=make('h2','paper-year-heading');h.textContent=y;sec.append(h);list.append(sec);groups.set(y,{sec,items:[]})}groups.get(y).items.push({r,card:null,visible:true})}
function makeNewsCard(r){const card=make('article','item news-record');if(r.id||r.legacyId)card.dataset.visualTarget='news:'+(r.id||r.legacyId);if(window.ANMLDraftPreview)card.dataset.previewFocus='news:'+(r.id||r.legacyId);const date=make('small');date.textContent=String(r.date).slice(0,7).replace(/-/g,'.');card.append(date,translated('h3',r.title,r.ko));if(r.category==='highlight'&&typeof r.img==='string'&&/^covers\/[A-Za-z0-9_.-]+\.(?:webp|png|jpe?g)$/i.test(r.img)){const hasSource=typeof r.url==='string'&&/^https?:\/\//i.test(r.url);const thumb=make(hasSource?'a':'div','news-thumb');if(hasSource){thumb.href=r.url;thumb.target='_blank';thumb.rel='noopener noreferrer';thumb.setAttribute('aria-label','View source / 관련 기사 보기')}const img=make('img');img.src=window.ANMLPreviewAsset(r.img);img.alt='';img.loading='lazy';img.addEventListener('error',()=>{thumb.remove();card.classList.remove('has-news-thumb')});thumb.append(img);card.append(thumb);card.classList.add('has-news-thumb')}if(typeof r.url==='string'&&/^https?:\/\//i.test(r.url)){const link=translated('a','View source','관련 기사 보기');link.className='news-source-link';link.href=r.url;link.target='_blank';link.rel='noopener noreferrer';card.append(link)}return card}main.append(list);
const empty=translated('p','No matching news.','검색 결과가 없습니다.');empty.hidden=true;main.append(empty);const newsStatus=make('p','sr-only');newsStatus.setAttribute('role','status');newsStatus.setAttribute('aria-atomic','true');main.append(newsStatus);
prepareYearAccordions(list,groups);const newsRows=progressiveYearRows(groups,entry=>makeNewsCard(entry.r));newsRows.attach();updateListURL({page:null});function filter(){const q=search.value.trim().toLocaleLowerCase();const matched=[];for(const [y,g] of groups)for(const entry of g.items){const r=entry.r;if(categoryOf(r)===category&&(!year.value||year.value===y)&&[r.title,r.ko,r.date,r.endDate||'',String(r.date).slice(0,7).replace(/-/g,'.')].join(' ').toLocaleLowerCase().includes(q))matched.push(entry)}const shown=new Set(matched);for(const g of groups.values()){let visible=0;for(const entry of g.items){entry.visible=shown.has(entry);if(entry.card)entry.card.hidden=!entry.visible;if(entry.visible)visible++}g.sec.hidden=!visible;g.total.textContent=String(visible)}syncYearAccordions(groups,category==='highlight'||Boolean(q||year.value));empty.hidden=!!matched.length;newsStatus.textContent=document.documentElement.lang==='ko'?'검색 결과 '+matched.length+'건':matched.length+' matching news items'}bindListFilters({q:search,year});search.addEventListener('input',filter);year.addEventListener('change',filter);filter(false);
function visitNotice(){
 const id=linkedId('notice-');if(!id)return;
 const record=news.find(r=>r.id===id)||news.find(r=>r.legacyId===id);if(!record)return;
 search.value='';year.value='';category=categoryOf(record);
 for(const [value,button] of categoryButtons)button.setAttribute('aria-pressed',String(category===value));
 updateListURL({q:null,year:null,category:category==='lab'?'lab':null});filter();
 const g=groups.get(record.date.slice(0,4));
 newsRows.materializeGroup(g);g.accordion.setOpen(true);
 markLinked(g.items.find(x=>x.r===record).card);
}
visitNotice();window.addEventListener('hashchange',visitNotice);
newsRows.start();
}else if(key==='facilities'){
document.querySelector('.detail-page').classList.add('facilities-page');
group.textContent='ANML21';delete group.dataset.ko;
const equipment=window.ANMLContent.professor.sitePages.facilities.equipment;const categories=window.ANMLContent.professor.sitePages.facilities.categories;
const make=(tag,cls)=>{const el=document.createElement(tag);if(cls)el.className=cls;return el};
const jump=make('nav','facility-jump');jump.setAttribute('aria-label','Equipment categories');const shortCategoryLabels=['Characterization','Electrochemistry','Synthesis & Thermal','Photocatalysis','General Equipment'];categories.forEach((c,i)=>{const a=translated('a',shortCategoryLabels[i],c.ko);a.href='#facility-category-'+(i+1);jump.append(a)});main.append(jump);
categories.forEach((c,i)=>{const section=make('section','facility-section');section.id='facility-category-'+(i+1);const header=make('div','facility-heading');const number=make('span','facility-number');number.textContent=String(i+1).padStart(2,'0');header.append(number,translated('h2',c.en,c.ko));section.append(header);const grid=make('div','facility-grid');
const grouped=new Map();for(const id of c.ids){const r=equipment.find(e=>e.id===id);if(!r)continue;const key=r.en.trim().replace(/\s+/g,' ').toLowerCase();if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(r)}
function facilityCard(r,showTitle){const card=make('article','facility-card');card.id='facility-item-'+r.id;card.dataset.visualTarget='facilities:item:'+r.id;const frame=make('div','facility-photo-frame');const fallback=translated('span','Equipment photo','장비 사진');fallback.className='facility-photo-fallback';fallback.setAttribute('aria-hidden','true');const img=make('img','facility-photo');if(r.img){img.src=window.ANMLPreviewAsset(r.img);img.alt=r.en;img.loading='lazy';img.decoding='async';img.addEventListener('error',()=>{img.hidden=true});frame.append(fallback,img)}else frame.append(fallback);const info=make('div','facility-info');if(showTitle)info.append(translated('h3',r.en,r.ko));r.spec.forEach(line=>{const p=make('div','facility-spec');renderInline(p,line);info.append(p)});card.append(frame,info);return card}
for(const rows of grouped.values()){if(rows.length===1){grid.append(facilityCard(rows[0],true));continue}const group=make('section','facility-model-group');group.dataset.span=String(Math.min(4,rows.length));const heading=translated('h3',rows[0].en,rows[0].ko);heading.className='facility-model-heading';const models=make('div','facility-model-grid');for(const r of rows)models.append(facilityCard(r,false));group.append(heading,models);grid.append(group)}
section.append(grid);main.append(section)});setupSectionAccordions('.facility-section');
}else if(['research-professor','postdoc','student','researcher','alumni'].includes(key)){
document.querySelector('.detail-page').classList.add('members-page');
const people=window.ANMLContent?.members||{};const alumni=people.alumni||[];
function visualMemberToken(r){let h=2166136261;for(const c of JSON.stringify([String(r.en||'').trim(),String(r.ko||'').trim()])){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return (h>>>0).toString(16).padStart(8,'0')}

const make=(tag,cls)=>{const el=document.createElement(tag);if(cls)el.className=cls;return el};
const labels={'Nation':'국적','E-mail':'이메일','Grade':'학기'};
const degrees={'PH.D':['Ph.D.','박사과정'],'Combined M.S & PH.D':['Combined M.S. & Ph.D.','석박사통합과정'],'M.S.':['M.S.','석사과정'],'Research Professor':['Research Professor','연구교수'],'Postdoctoral Fellow':['Postdoctoral Fellow','박사후연구원'],'Researcher':['Researcher','연구원']};
if(key==='alumni'){
main.classList.add('alumni-content');const alumniGroups=alumni;const historyDates=alumniGroups.flatMap(r=>(r.history||[]).map(h=>h.date.slice(0,4))).sort();const span=historyDates.length?historyDates[0]+'–'+historyDates.at(-1)+' · ':'';const note=translated('p','Alumni, '+span+alumniGroups.length+' members','졸업생 및 이전 구성원, '+span+alumniGroups.length+'명');note.className='members-note';main.append(note);
const table=make('table','alumni-table'),thead=make('thead'),head=make('tr');[['Name','이름'],['Completion / degree','졸업·수료 시기 / 과정'],['Affiliation / destination','소속 및 진로']].forEach(x=>{const th=translated('th',...x);th.scope='col';head.append(th)});thead.append(head);table.append(thead);const body=make('tbody');
const terms={'doctor':'박사','master':'석사','research professor':'연구교수','postdoctoral fellowship':'박사후연구원','postdoctoral fellow':'박사후연구원','researcher':'연구원'};
const historyLabels={master:'Master',doctor:'Doctor',combined:'Combined M.S. & Ph.D.',postdoc:'Postdoctoral Fellow','research professor':'Research Professor',researcher:'Researcher'};const historyKo={master:'석사',doctor:'박사',combined:'석박사통합과정',postdoc:'박사후연구원','research professor':'연구교수',researcher:'연구원'};
const alumniRows=[];alumniGroups.forEach((r,index)=>{const tr=make('tr');tr.dataset.visualTarget='alumni:person:'+visualMemberToken(r);if(window.ANMLDraftPreview)tr.dataset.previewFocus='member:'+index;const nameCell=translated('td',r.en?.trim()||r.ko||'',r.ko?.trim()||r.en||'');nameCell.className='alumni-name';const d=make('td');(r.history||[]).slice().sort((a,b)=>a.date.localeCompare(b.date)).forEach(h=>{const date=h.date+' ('+(h.label||historyLabels[h.role]||h.role)+')';const dateKo=h.date+' ('+(historyKo[h.role]||h.role)+')';d.append(translated('div',date,dateKo))});const j=make('td');j.textContent=r.destination||'—';const degreeLabel=translated('span','Completion / degree','졸업·수료 시기 / 과정'),destinationLabel=translated('span','Affiliation / destination','소속 및 진로');degreeLabel.className=destinationLabel.className='alumni-mobile-label';d.prepend(degreeLabel);j.prepend(destinationLabel);tr.append(nameCell,d,j);alumniRows.push({r,tr})});table.append(body);const wrap=make('div','alumni-table-wrap');wrap.append(table);const tools=make('div','news-controls'),sw=make('div'),yw=make('div'),search=make('input'),year=make('select');search.type='search';search.id='alumni-search';year.id='alumni-year';const sl=translated('label','Search alumni','졸업생 검색'),yl=translated('label','Year','졸업 연도');sl.htmlFor=search.id;yl.htmlFor=year.id;const all=translated('option','All years','전체 연도');all.value='';year.append(all);for(const y of [...new Set(historyDates)].reverse()){const opt=make('option');opt.value=opt.textContent=y;year.append(opt)}sw.append(sl,search);yw.append(yl,year);tools.append(sw,yw);main.append(tools,wrap);const noAlumni=translated('p','No matching alumni.','검색 결과가 없습니다.');main.append(noAlumni);const alumniPager=pager(wrap,20,()=>draw(false));function draw(reset=true){if(reset)alumniPager.reset();const q=search.value.trim().normalize('NFKC').toLowerCase(),filtered=alumniRows.filter(({r})=>(!year.value||(r.history||[]).some(h=>h.date.startsWith(year.value)))&&[r.ko,r.en,r.destination,...(r.history||[]).map(h=>h.date+' '+h.role+' '+(h.label||''))].join(' ').normalize('NFKC').toLowerCase().includes(q));body.replaceChildren(...alumniPager.slice(filtered).map(x=>syncRowLanguage(x.tr)));noAlumni.hidden=!!filtered.length}bindListFilters({q:search,year});search.addEventListener('input',draw);year.addEventListener('change',draw);draw(false);
}else{
const records=people[key]||[];const grid=make('div','member-grid');if(!records.length){const p=translated('p','No current members listed.','등록된 구성원이 없습니다.');p.className='section-empty-state';main.append(p)}
if(key==='student'){const filters=make('div','member-filters');filters.setAttribute('aria-label','Degree filters');[['','All','전체'],['PH.D','Ph.D.','박사과정'],['Combined M.S & PH.D','Combined M.S. & Ph.D.','석박사통합과정'],['M.S.','M.S.','석사과정']].forEach(([value,en,ko],i)=>{const b=translated('button',en,ko);b.type='button';b.dataset.filter=value;b.setAttribute('aria-pressed',String(i===0));b.addEventListener('click',()=>{filters.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));grid.querySelectorAll('.member-card').forEach(c=>c.hidden=!!value&&c.dataset.degree!==value)});filters.append(b)});main.append(filters)}
records.forEach((r,index)=>{const card=make('article','member-card');card.dataset.visualTarget='members:'+key+':person:'+visualMemberToken(r);if(window.ANMLDraftPreview)card.dataset.previewFocus='member:'+index;card.dataset.degree=r.role;
const frame=make('div','member-photo-frame');const placeholder=make('div','member-photo-placeholder');placeholder.setAttribute('aria-hidden','true');placeholder.innerHTML='<svg viewBox="0 0 64 64" width="48" height="48" fill="none" stroke="currentColor" stroke-width="2"><circle cx="32" cy="22" r="11"/><path d="M11 55c0-12 9-21 21-21s21 9 21 21"/></svg>';
const img=make('img','member-photo');img.alt=r.en;img.width=135;img.height=180;img.loading='lazy';img.decoding='async';img.addEventListener('error',()=>{img.hidden=true});if(r.img)img.src=window.ANMLPreviewAsset(r.img);else img.hidden=true;frame.append(placeholder,img);
const info=make('div','member-info');const name=translated('h2',r.en?.trim()||r.ko||'',r.ko?.trim()||r.en||'');info.append(name);
if(r.role){const d=degrees[r.role]||[r.role,r.role];info.append(Object.assign(translated('p',...d),{className:'member-degree'}))}
r.details.forEach(([label,value])=>{const row=make('div','member-detail');if(label==='E-mail'){const a=make('a');a.href='mailto:'+value;a.textContent=value;row.append(a)}else{const koValue=value==='China'?'중국':value==='4th term'?'4학기':value==='3rd term'?'3학기':value;row.append(translated('span',label+': '+value,(labels[label]||label)+': '+koValue))}info.append(row)});
card.append(frame,info);grid.append(card)});main.append(grid);
}
}else if(key==='professor'){
document.querySelector('.detail-page').classList.add('professor-page');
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
const p=window.ANMLContent.professor;const cv=[p.cv.education,p.cv.career,p.cv.awards];
const make=(tag,cls)=>{const e=document.createElement(tag);if(cls)e.className=cls;return e};
const profile=make('section','professor-profile');const photo=make('img','professor-photo');if(p.photo)photo.src=window.ANMLPreviewAsset(p.photo);else photo.hidden=true;photo.alt=p.name.en;photo.width=250;photo.height=333;photo.decoding='async';
const bio=make('div','professor-bio');const name=translated('h2',p.name.en,p.name.ko);name.className='professor-name';const position=translated('p',p.position.en,p.position.ko);position.className='professor-position';bio.append(name,position,translated('p',p.affiliation.en,p.affiliation.ko));
const contacts=make('dl','professor-contacts');function contact(en,ko,value,href){const dt=translated('dt',en,ko),dd=make('dd');if(href){const a=make('a');a.textContent=value;a.href=href;if(href.startsWith('https:')){a.target='_blank';a.rel='noopener noreferrer'}dd.append(a)}else dd.textContent=value;contacts.append(dt,dd)}
if(p.tel)contact('Tel.','전화',p.tel,'tel:'+p.tel.replace(/[^+0-9]/g,''));if(p.fax)contact('Fax','팩스',p.fax);if(p.email)contact('E-mail','이메일',p.email,'mailto:'+p.email);if(p.scholar)contact('Google Scholar','Google Scholar','View profile ↗',p.scholar);
bio.append(contacts);profile.append(photo,bio);main.append(profile);
const headings=[['Education','학력'],['Professional and Academic Careers','주요 경력'],['Honors and Awards','수상 및 영예'],['Research Interests','연구 관심 분야'],['Publications','연구 실적'],['Nonacademic Topics of Interest','기타 관심사']];
function section(i){const el=make('section','professor-section');el.id='professor-section-'+(i+1);el.append(translated('h2',...headings[i]));main.append(el);return el}
const pub=section(4);const stats=make('div','professor-stats');const statViews={paper:'paper',patent:'patent',international:'international-conference',local:'local-conference'};window.ANMLContent.professorMetrics().forEach(({key,value,en,ko,sub,subko,unavailable})=>{const card=make('div','professor-stat');const num=make('strong');if(Object.hasOwn(statViews,key)){const link=make('a','professor-stat-link');link.textContent=String(value);link.href='section.html?view='+statViews[key];link.setAttribute('aria-label',en+': '+(unavailable?'Unable to load':value)+' / '+ko+' '+(unavailable?'불러오지 못함':value));num.append(link)}else{num.textContent=value}card.append(num,translated('span',en,ko));if(sub||subko){card.append(translated('small',sub,subko))}stats.append(card)});pub.append(stats);
const summaryGrid=make('div','professor-summary-grid');summaryGrid.id='professor-summary';summaryGrid.dataset.visualTarget='professor:summary';
// Keep the editable bilingual string schema. Each line may be a topic: description pair.
function renderPIInterests(row){
 const parse=value=>String(value||'').split(/\r?\n|;/).map(s=>s.trim()).filter(Boolean).map(s=>{const i=s.indexOf(':');return i>0?[s.slice(0,i).trim(),s.slice(i+1).trim()]:null});
 const en=parse(row.en),ko=parse(row.ko);
 if(!en.length||en.length!==ko.length||[...en,...ko].some(pair=>!pair||!pair[0]||!pair[1])){
  const fallback=translated('p',row.en||row.ko||'',row.ko||row.en||'');fallback.className='professor-interest-fallback';return fallback;
 }
 const list=make('dl','professor-interest-list');
 en.forEach(([title,body],i)=>{const group=make('div','professor-interest-topic');group.append(translated('dt',title,ko[i][0]),translated('dd',body,ko[i][1]));list.append(group)});
 return list;
}
const catalog=new Map(piSummaryCatalog(p).map(x=>[x.id,x]));
piSummaryGroups(p).forEach((g,index)=>{
 const block=make('section','professor-summary-group');block.id='professor-summary-'+(index+1);block.dataset.summaryIndex=String(index);block.dataset.visualTarget='professor:summary:'+index;block.append(translated('h2',g.titleEn,g.titleKo));
 for(const id of g.items){const x=catalog.get(id);if(!x)continue;const r=x.row,item=make('div','professor-summary-item');
 if(g.showDate&&r.date){const date=translated('span',r.date,r.date.replace('Present','현재'));date.className='professor-date';item.append(date)}
 const body=x.kind==='interests'?renderPIInterests(r):translated('div',r.en||r.ko||'',r.ko||r.en||'');body.classList.add('professor-summary-copy');item.append(body);
 if(g.showThesis&&r.thesis){const thesis=make('p','professor-thesis');thesis.append(translated('span','Thesis: ','학위논문: '),document.createTextNode(r.thesis));item.append(thesis)}block.append(item)}
 summaryGrid.append(block);
});main.append(summaryGrid);
const full=translated('h2','Curriculum Vitae','전체 이력');full.className='professor-full-cv';main.append(full);
cv.forEach((entries,i)=>{const parent=section(i),list=make('div','professor-cv');entries.forEach(row=>{const item=make('div','professor-cv-row');const date=translated('span',row.date,row.date.includes('Present')?row.date.replace('Present','현재'):row.date);date.className='professor-date';const content=make('div','professor-cv-content');content.append(translated('div',row.en,row.ko));if(row.thesis){const thesis=make('p','professor-thesis');thesis.append(translated('span','Thesis: ','학위논문: '),document.createTextNode(row.thesis));content.append(thesis)}item.append(date,content);list.append(item)});parent.append(list)});
section(3).append(renderPIInterests(p.interests));
const personal=section(5);p.personal.forEach(row=>personal.append(translated('p',row.en,row.ko)));
const cvSections=[...main.querySelectorAll('.professor-section')].filter(sec=>sec!==pub);
accordionControls(cvSections[0],cvSections.map(sec=>makeAccordion(sec,false)).filter(Boolean));revealAccordionHash();
}else if(key==='research'){
 document.querySelector('.detail-page').classList.add('research-page');
 const research=window.ANMLContent.professor.sitePages.research,program=window.ANMLContent.professor.sitePages.introduction?.program;
 const panels={},buttons={};
 const tabs=document.createElement('div');tabs.className='research-tabs';tabs.setAttribute('role','tablist');window.ANMLAccessibleLabel(tabs,'Research categories','연구 분야 분류');
 function addTab(id,en,ko){const b=translated('button',en,ko);b.type='button';b.id='research-tab-'+id;b.setAttribute('role','tab');b.setAttribute('aria-controls','research-panel-'+id);tabs.append(b);buttons[id]=b;const panel=document.createElement('div');panel.id='research-panel-'+id;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',b.id);panel.tabIndex=0;panels[id]=panel;return panel}
 function topicId(r,i){return r.topicId||r.frameworkRole||'field-'+(i+1)}
 function topicURL(tab,r,i){return 'section.html?view=research&tab='+tab+'&topic='+encodeURIComponent(topicId(r,i))}
 function renderTopicPublications(papers,related){
  const box=document.createElement('div');
  box.className='research-topic-publications';
  box.append(translated(related?'h3':'h2',related?'Related Publications':'Selected Publications',related?'관련 논문':'대표 논문'));
  const list=document.createElement('ul');
  for(const p of papers){
   const li=document.createElement('li'),a=document.createElement('a');
   window.ANMLContent.renderTitle(a,p);
   a.href=p.url||'section.html?view=paper#paper-'+p.num;
   if(p.url){a.target='_blank';a.rel='noopener noreferrer'}
   const meta=document.createElement('small');
   meta.textContent=[p.journal,p.citation,p.year].filter(Boolean).join(' · ');
   li.append(a,meta);
   list.append(li);
  }
  box.append(list);
  return box;
 }
 async function loadTopicPublications(slots){
  if(!slots.length)return;
  const first=slots[0].placeholder;
  const status=translated('p','Loading publications…','논문을 불러오는 중입니다…');
  status.setAttribute('role','status');
  first.hidden=false;
  first.replaceChildren(status);

  let publications;
  try{publications=await window.ANMLContent.loadPublications()}
  catch{
   const error=translated('p','Unable to load publications.','논문을 불러오지 못했습니다.');
   error.setAttribute('role','status');
   const retry=translated('button','Try again','다시 시도');
   retry.type='button';
   retry.addEventListener('click',()=>loadTopicPublications(slots));
   first.replaceChildren(error,retry);
   return;
  }
  const papersByNumber=new Map();
  for(const p of publications){
   if(['published','in press'].includes(p.status)&&!papersByNumber.has(p.num))papersByNumber.set(p.num,p);
  }
  for(const {placeholder,paperNums,related} of slots){
   const papers=paperNums.map(num=>papersByNumber.get(Number(num))).filter(Boolean);
   if(papers.length)placeholder.replaceWith(renderTopicPublications(papers,related));
   else placeholder.remove();
  }
  window.ANMLApplySiteLabels?.();
 }
 function topicFigure(r,section,overview=false,allowDetailFallback=true){const src=overview?(r.overviewImg||(allowDetailFallback?r.img:'')):r.img;if(!src)return;const figure=document.createElement('figure');figure.className='research-field-image';const img=document.createElement('img');img.alt=r.en;img.loading='lazy';img.decoding='async';img.addEventListener('error',()=>{if(overview&&allowDetailFallback&&r.overviewImg&&r.img&&img.getAttribute('src')!==r.img){img.src=window.ANMLPreviewAsset(r.img);return}figure.hidden=true;section.classList.add('research-field-text-only')});img.src=window.ANMLPreviewAsset(src);figure.append(img);if((!overview||!r.overviewImg)&&(r.figureCreditEn||r.figureCreditKo)){const cap=translated('figcaption',r.figureCreditEn||r.figureCreditKo,r.figureCreditKo||r.figureCreditEn);figure.append(cap)}return figure}
 function addFields(panel,fields,prefix){if(!Array.isArray(fields))return;const tab=prefix==='leader-field-'?'leader':'general';
 const fieldList=document.createElement('div');fieldList.className='research-field-list';fields.forEach((r,i)=>{const section=document.createElement('section');section.className='research-field-block';section.id=prefix+(i+1);section.dataset.visualTarget='research:'+tab+':topic:'+topicId(r,i)+':list';const copy=document.createElement('div');copy.className='research-field-copy';const heading=document.createElement('div');heading.className='research-field-heading';const h=document.createElement('h2'),link=translated('a',r.en,r.ko);link.href=topicURL(tab,r,i);h.append(link);heading.append(h);copy.append(heading);if(r.summaryEn||r.summaryKo)copy.append(translated('p',r.summaryEn||r.summaryKo,r.summaryKo||r.summaryEn));const more=translated('a','Research details →','연구 상세 소개 →');more.className='research-topic-more';more.href=link.href;copy.append(more);section.append(copy);const figure=topicFigure(r,section,true,tab!=='leader');if(figure){const a=document.createElement('a');a.href=link.href;a.className='research-topic-image-link';a.append(figure);section.append(a)}else section.classList.add('research-field-text-only');fieldList.append(section)});panel.append(fieldList)}
 function renderTopic(r,tab){
  title.dataset.en=r.en;
  title.dataset.ko=r.ko;
  renderInline(title,document.documentElement.lang==='ko'?r.ko:r.en);
  const leader=tab==='leader';
  const label=document.getElementById('detail-group');
  label.dataset.en=leader?'Leader Research Program':'Laboratory Research';
  label.dataset.ko=leader?'리더연구과제':'연구실 연구 분야';
  label.textContent=document.documentElement.lang==='ko'?label.dataset.ko:label.dataset.en;
  document.querySelector('.research-page').dataset.branch=tab;
  const back=translated('a',leader?'← Leader Research Program':'← Laboratory Research',leader?'← 리더연구과제 목록':'← 연구실 연구 분야 목록');
  back.className='research-topic-back';
  back.href='section.html?view=research&tab='+tab;

  const article=document.createElement('article');
  article.className='research-topic-detail';
  const section=document.createElement('section');
  section.className='research-topic-description';
  const body=translated('p',r.enText,r.koText);
  body.className='research-topic-body';
  section.append(translated('h2','Research Overview','연구 소개'),body);
  article.append(section);
  const figure=topicFigure(r,article);
  if(figure)article.append(figure);

  const slots=[];
  function reservePublications(parent,numbers,related){
   const paperNums=[...new Set(numbers||[])];
   if(!paperNums.length)return;
   const placeholder=document.createElement('div');
   placeholder.hidden=true;
   parent.append(placeholder);
   slots.push({placeholder,paperNums,related});
  }
  const detailSections=Array.isArray(r.detailSections)?r.detailSections.filter(v=>v&&v.en&&v.ko&&v.bodyEn&&v.bodyKo):[];
  const linked=new Set();
  for(const entry of detailSections){
   const block=document.createElement('section');
   block.className='research-topic-subsection';
   block.dataset.visualSub=String(r.detailSections.indexOf(entry));
   const body=translated('p',entry.bodyEn,entry.bodyKo);
   body.className='research-topic-subsection-body';
   block.append(translated('h2',entry.en,entry.ko),body);
   reservePublications(block,entry.paperNums,true);
   (entry.paperNums||[]).forEach(num=>linked.add(num));
   article.append(block);
  }
  reservePublications(article,(r.paperNums||[]).filter(num=>!linked.has(num)),false);
  main.append(back,article);
  loadTopicPublications(slots);
 }
 const topicParams=(window.ANMLRouteParams?window.ANMLRouteParams():new URLSearchParams(location.search)),requestedTab=topicParams.get('tab')==='leader'?'leader':'general';
 const legacyLeaderTopics={'hybrid-interfaces':'lattice-defects','mechanisms':'lattice-defects','radicals':'chirality-spin'};
 const oldTopic=topicParams.get('topic'),requestedTopic=requestedTab==='leader'&&Object.hasOwn(legacyLeaderTopics,oldTopic)?legacyLeaderTopics[oldTopic]:oldTopic;
 if(requestedTopic!==oldTopic){topicParams.set('topic',requestedTopic);history.replaceState(history.state,'',location.pathname+'?'+topicParams.toString()+location.hash);window.dispatchEvent(new Event('research-tab-change'))}
 const requestedFields=requestedTab==='leader'?research.leader?.fields:research.fields;
 const topic=requestedTopic&&requestedFields?.find((r,i)=>topicId(r,i)===requestedTopic);
 if(requestedTopic&&!topic){const url=new URL(location.href);if(document.documentElement.dataset.anmlRoute)url.pathname='/section.html';url.searchParams.set('view','research');url.searchParams.delete('topic');url.searchParams.set('tab',requestedTab==='leader'&&!research.leader?'general':requestedTab);url.hash='';history.replaceState(history.state,'',url.href);window.ANMLRouteNotice='topic';window.dispatchEvent(new Event('research-tab-change'))}
 if(topic){
 const side=document.getElementById('detail-side');side.replaceChildren();side.classList.add('research-topic-sidebar');side.hidden=false;
 for(const [tab,en,ko,fields] of [['general','Laboratory Research','연구실 연구 분야',research.fields],['leader','Leader Research Program','리더연구과제',research.leader?.fields]]){
  if(!Array.isArray(fields)||!fields.length)continue;
  const heading=translated('h2',en,ko);heading.id=tab==='general'?'detail-side-title':'detail-side-research-leader';side.append(heading);
  fields.forEach((f,i)=>{const link=translated('a',f.en,f.ko);link.href=topicURL(tab,f,i);if(tab===requestedTab&&f===topic)link.setAttribute('aria-current','page');side.append(link)});
 }
 renderTopic(topic,requestedTab)
 }else{
 function renderLabFramework(fields){
  const roles=[["materials","Functional Nanomaterials","기능성 나노소재"],["storage","Energy Storage","에너지 저장 소재"],["photo","Photocatalysis","광촉매 소재"],["electro","Electrocatalysis","전기화학 촉매 소재"],["analysis","Advanced Characterization","첨단 소재 분석"]];
  const entries=roles.map(([role,en,ko])=>{const index=fields.findIndex(f=>f.frameworkRole===role||(!f.frameworkRole&&(f.en===en||f.ko===ko)));return index<0?null:{field:fields[index],index,role}});
  if(entries.some(e=>!e))return null;
  const create=(tag,cls)=>{const e=document.createElement(tag);e.className=cls;return e};
  const box=create('section','lab-framework');const kicker=translated('p','RESEARCH FRAMEWORK','연구 체계');kicker.className='defect-approach-kicker';const title=translated('h2','Materials Design, Applications & Mechanistic Understanding','소재 설계·응용·메커니즘 규명');box.append(kicker,title);
  const graph=create('div','lab-framework-graph');
  const ns='http://www.w3.org/2000/svg';
  const paths={materials:['M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5','M7 4.5l10 5M12 2v10M7 9.5l10-5'],storage:['M3 4h4v16H3zM17 4h4v16h-4zM9 7h6M13 5l2 2-2 2M15 17H9m2-2-2 2 2 2','M7 12h10'],photo:['M2 16h20v5H2zM3 4l5 6m-1-5 1 5-5-1M11 4l5 6m-1-5 1 5-5-1','M6 16v-3h4v3m4 0v-3h4v3'],electro:['M3 3h5v15H3zM16 3h5v15h-5zM2 21h20M8 7h8m-2-2 2 2-2 2','M10 14a2 2 0 1 0 4 0a2 2 0 1 0-4 0'],analysis:['M2 20h20M3 20V4M5 16l3-2 2-7 2 10 3-5 2-2 2 4 3-1','M7 5h2M14 5h2']};
  function icon(role){const v=document.createElementNS(ns,'svg');v.setAttribute('viewBox','0 0 24 24');v.setAttribute('aria-hidden','true');v.classList.add('lab-framework-icon');for(const d of paths[role]){const q=document.createElementNS(ns,'path');q.setAttribute('d',d);q.setAttribute('fill','none');q.setAttribute('stroke','currentColor');q.setAttribute('stroke-width','1.35');q.setAttribute('stroke-linecap','round');q.setAttribute('stroke-linejoin','round');v.append(q)}return v}
  function node(entry,cls,en,ko){const link=create('div','lab-framework-node '+cls);link.append(icon(entry.role));const copy=create('span','lab-framework-copy');if(en){const label=translated('span',en,ko);label.className='lab-framework-role';copy.append(label)}const label=translated('span',entry.field.en,entry.field.ko);label.className='lab-framework-name';copy.append(label);link.append(copy);return link}
  graph.append(node(entries[0],'lab-framework-design','MATERIALS DESIGN','소재 설계'));
  const split=create('div','lab-framework-connector lab-framework-split');split.setAttribute('aria-hidden','true');graph.append(split);
  const apps=create('div','lab-framework-apps');for(const e of entries.slice(1,4))apps.append(node(e,'lab-framework-app'));graph.append(apps);
  const merge=create('div','lab-framework-connector lab-framework-merge');merge.setAttribute('aria-hidden','true');graph.append(merge);
  graph.append(node(entries[4],'lab-framework-analysis','MECHANISTIC UNDERSTANDING','메커니즘 규명'));
  box.append(graph);return box
 }
 function overview(panel,data){const p=translated('p',data.en,data.ko);p.className='research-overview';panel.append(p)}
 if(research.leader){const panel=addTab('leader','Leader Research Program','리더연구과제');
 const header=document.createElement('section');header.className='research-leader-heading';const meta=document.createElement('div');meta.className='research-leader-meta';meta.append(translated('span','DEFECTRONICS RESEARCH','디펙트로닉스 연구'));if(program?.period){const period=document.createElement('span');period.className='research-leader-period';period.textContent=program.period;meta.append(period)}header.append(meta);if(program?.name){const name=document.createElement('h2');renderInline(name,program.name);name.lang='en';header.append(name)}overview(header,research.leader.overview);panel.append(header);const outcomes=document.createElement('nav');outcomes.className='intro-next';const outcomeLink=translated('a','Leader Project Outcomes →','리더과제 성과 →');outcomeLink.className='textlink';outcomeLink.href='section.html?view=leader-paper';outcomes.append(outcomeLink);panel.append(outcomes);if(research.approach)panel.append(renderResearchApproach(research.approach));const heading=translated('h2','Research Themes','주요 연구 주제');heading.className='research-topic-heading';panel.append(heading);addFields(panel,research.leader.fields,'leader-field-')}
 const general=addTab('general','Laboratory Research','연구실 연구 분야');const generalIntro=document.createElement('section');generalIntro.className='research-general-heading';overview(generalIntro,research.overview);general.append(generalIntro);if(Array.isArray(research.fields)){const framework=renderLabFramework(research.fields);if(framework)general.append(framework)}const topicHeading=translated('h2','Research Areas','주요 연구 분야');topicHeading.className='research-topic-heading';general.append(topicHeading);addFields(general,research.fields,'research-field-');
 if(buttons.leader)tabs.prepend(buttons.general);
 main.append(tabs,panels.general,...(panels.leader?[panels.leader]:[]));if(!research.leader)tabs.hidden=true;
 const select=(id,update=false)=>{if(!panels[id])id='general';document.querySelector('.research-page').dataset.branch=id;for(const k of Object.keys(panels)){panels[k].hidden=k!==id;buttons[k].setAttribute('aria-selected',String(k===id));buttons[k].tabIndex=k===id?0:-1}if(update){const url=new URL(location.href);if(document.documentElement.dataset.anmlRoute){url.pathname='/section.html';url.searchParams.set('view','research')}url.searchParams.set('tab',id);url.searchParams.delete('topic');url.hash='';if(url.href!==location.href){history.pushState(history.state,'',url.href);window.dispatchEvent(new Event('research-tab-change'))}}};
 const initial=()=>location.hash.startsWith('#research-field-')?'general':location.hash.startsWith('#leader-field-')?'leader':(window.ANMLRouteParams?window.ANMLRouteParams():new URLSearchParams(location.search)).get('tab')||'general';
 for(const [id,b] of Object.entries(buttons)){b.addEventListener('click',()=>select(id,true));b.addEventListener('keydown',e=>{const keys=['general','leader'].filter(k=>buttons[k]);if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const i=keys.indexOf(id),next=e.key==='Home'?keys[0]:e.key==='End'?keys.at(-1):keys[(i+(e.key==='ArrowRight'?1:-1)+keys.length)%keys.length];select(next,true);buttons[next].focus()})}
 select(initial());window.addEventListener('popstate',()=>select(initial()));window.addEventListener('hashchange',()=>select(initial()));if(location.hash.match(/^#(?:leader|research)-field-\d+$/)){const target=document.getElementById(location.hash.slice(1));if(target)requestAnimationFrame(()=>target.scrollIntoView())}
 const next=document.createElement('div');next.className='intro-next';const a=translated('a','View our publications →','연구 논문 보기 →');a.href='section.html?view=paper';a.className='textlink';next.append(a);main.append(next);
 }
}else if(key==='introduction'){
 const make=(tag,cls,txt)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el};
 document.querySelector('.detail-page').classList.add('introduction-page');
 group.textContent='ANML21';delete group.dataset.ko;
 const intro=window.ANMLContent.professor.sitePages.introduction;
 const lead=make('div','intro-lead intro-editorial-lead');
 const leadKicker=translated('p','RESEARCH VISION','연구 비전');leadKicker.className='intro-editorial-kicker';
 lead.append(leadKicker,translated('h2',intro.lead.en,intro.lead.ko));
 const overview=make('div','intro-editorial-overview');overview.append(lead);
 const bannerData=intro.banner;
 if(typeof bannerData?.img==='string'&&/^covers\/[A-Za-z0-9_.-]+\.(?:png|jpe?g|webp)$/i.test(bannerData.img)){
  const figure=make('figure','intro-campus-figure'),banner=make('div','intro-campus-banner'),copy=make('div','intro-campus-copy'),mark=make('strong','','ANML21'),university=make('div','intro-campus-university','Yonsei University'),department=make('p','intro-campus-department','Department of Materials Science and Engineering'),photo=make('img','intro-campus-photo');
  copy.lang='en';copy.append(mark,university,department);photo.src=window.ANMLPreviewAsset(bannerData.img);photo.alt=document.documentElement.lang==='ko'?'연세대학교 캠퍼스':'Yonsei University campus';photo.addEventListener('error',()=>figure.remove(),{once:true});banner.append(copy,photo);figure.append(banner);
  if(bannerData.creditEn||bannerData.creditKo){const credit=translated('figcaption',bannerData.creditEn||bannerData.creditKo,bannerData.creditKo||bannerData.creditEn);credit.className='intro-campus-credit';figure.append(credit)}
  overview.append(figure);
 }
 if(intro.program)overview.append(renderLeaderProgram(intro.program));
 main.append(overview);
 const chapters=make('div','intro-editorial-chapters');
 intro.sections.forEach((part,i)=>{
  const section=make('section','intro-section intro-editorial-chapter'),heading=make('div','intro-chapter-heading'),number=make('span','intro-chapter-number',String(i+1).padStart(2,'0'));
  number.setAttribute('aria-hidden','true');heading.append(number,translated('h3',part.en,part.ko));
  const content=make('div','intro-chapter-copy');content.append(translated('p',part.bodyEn,part.bodyKo));
  if(Array.isArray(part.cards)&&part.cards.length){
   const cards=make('div','intro-application-grid');
   part.cards.forEach(c=>{const card=make('div','intro-application');card.append(translated('h4',c.en,c.ko),translated('p',c.bodyEn,c.bodyKo));cards.append(card)});
   content.append(cards);
  }
  section.append(heading,content);chapters.append(section);
 });
 main.append(chapters);
 const next=make('div','intro-next intro-editorial-next');
 const a=translated('a','Explore our research →','연구 분야 자세히 보기 →');a.href='section.html?view=research';a.className='textlink';next.append(a);main.append(next);
}else if(key==='lecture'){
 document.querySelector('.detail-page').classList.add('lecture-page');
 const courses=window.ANMLContent.professor?.lectures||[];
 for(const [level,ko,en] of [['undergraduate','학부 강의','Undergraduate Courses'],['graduate','대학원 강의','Graduate Courses']]){
 const group=document.createElement('section');group.className='lecture-level';group.dataset.level=level;const title=translated('h2',en,ko);title.className='lecture-level-title';group.append(title);const grid=document.createElement('div');grid.className='lecture-grid';
 for(const [semester,semesterKo,semesterEn] of [[1,'1학기','Spring Semester'],[2,'2학기','Fall Semester']]){const section=document.createElement('section');section.className='lecture-card';section.id='lecture-'+level+'-'+semester;section.dataset.level=level;section.dataset.visualTarget='lectures:group:'+level+':'+semester;section.append(translated('h3',semesterEn,semesterKo));const rows=courses.filter(r=>r.level===level&&r.semester===semester);if(rows.length){const list=document.createElement('ul');list.className='lecture-list';for(const r of rows){const li=document.createElement('li');const name=translated('span',r.en||r.ko,r.ko||r.en);name.className='lecture-name';li.append(name);if(r.code){const code=document.createElement('small');code.className='lecture-code';code.textContent=r.code;li.append(code)}list.append(li)}section.append(list)}else{const p=translated('p','No courses listed.','등록된 강의 없음');p.className='lecture-empty';section.append(p)}grid.append(section)}group.append(grid);main.append(group)}
}else{main.append(translated('h2',page.en,page.ko));if((key==='paper'||key==='news')&&window.ANMLContent){const list=document.createElement('div');list.className='archive-records';window.ANMLContent.render(list,key==='paper'?'publications':'news');main.append(list);}else if(page.description){main.append(translated('p',page.description.en,page.description.ko));const a=translated('a','Explore the homepage →','메인 페이지 둘러보기 →');a.className='textlink';a.href='index.html#'+(key==='research'?'research':'about');main.append(a);}else{const note=document.createElement('div');note.className='detail-note';note.append(translated('p','No information has been published for this section yet.','아직 등록된 정보가 없습니다.'));main.append(note);}}
if(['paper','leader-paper','professor','facilities','lecture'].includes(key)){window.addEventListener('hashchange',revealAccordionHash);main.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(a&&a.getAttribute('href')===location.hash)revealAccordionHash()});revealAccordionHash()}
})();

}catch(error){
 console.error(error);
 const {main,translated}=window.ANMLPageContext;
 main.replaceChildren(translated('p','Unable to load records. Please refresh.','자료를 불러오지 못했습니다. 새로고침해 주세요.'));
}finally{if(window.ANMLRouteNotice&&window.ANMLPageContext){const {main,translated}=window.ANMLPageContext;const notice=translated('p','The requested address was not found. Showing the closest available page.','요청한 주소를 찾을 수 없어 관련 페이지를 표시합니다.');notice.className='route-notice';notice.setAttribute('role','status');main.prepend(notice)}window.ANMLApplySiteLabels?.();document.documentElement.removeAttribute('data-research-topic-pending');window.ANMLDetailRendered=true;document.dispatchEvent(new Event('anml-detail-rendered'));window.ANMLFocusDraftPreview?.()}

})();

;(()=>{
function drawResearchIcons(doc){
 const lab=[
 'M3 10 16 4 29 10 16 16Z M3 16 16 22 29 16 M3 22 16 28 29 22 M10 7 23 13 M9 13 22 7',
 'M10 6V3h4v3 M18 6V3h4v3 M7 6h18v22H7Z M17 10l-6 8h5l-1 6 6-9h-5Z',
 'M3 23h26v5H3Z M12 12l7 7m-5 0h5v-5 M4 5l2 2 M10 2v2 M2 11h2 M4 17l2-2 M16 5l-2 2 @10,11,4',
 'M3 12v13q0 3 3 3h20q3 0 3-3V12 M3 17h26 M9 21V5h5 M23 21V5h-5 M14 2v6 M18 3v4 @14,23,1.5 @18,13,2',
 'M5 28h23 M12 6l5-3 8 13-5 3Z M12 4l4-2 M22 18l2 3 M13 22h15 M7 28l3-4 M9 11A8 8 0 0 0 15 26 @11,12,3'
 ];
 const strategy=[
 'M3 10l12-6 13 6-12 6Z M3 22l13 6 12-6 M4 14v4 M16 20v4 M28 14v4 @10,17,1.6 @22,17,1.6',
 'M18 2 8 17h7l-1 12 10-16h-7Z M5 6l3 3 M2 13h3 M24 22l3 3 M27 16h3',
 'M9 3c19 7 19 19 0 26 M23 3c-6 2-10 5-12 8 M9 15c-1 6 5 11 14 14 M18 3h5l-2 5 M14 29H9l2-5',
 'M6 12v8l7 4 7-4v-8l-7-4Z M10 14v4 M20 12l4-3 M20 20l5 3 @27,6,1.5 @27,25,1.5'
 ];
 function paint(svg,spec){
  if(!spec||svg.querySelector('.review-symbol'))return;
  const make=(tag,attrs)=>{const e=doc.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e};
  const group=make('g',{class:'review-symbol',transform:'scale(.75)',fill:'none',stroke:'currentColor','stroke-width':1.9,'stroke-linejoin':'round','stroke-linecap':'round',display:'none'});
  const [d,...points]=spec.split('@');
  group.append(make('path',{d}));
  for(const point of points){const [cx,cy,r]=point.split(',');group.append(make('circle',{cx,cy,r,fill:r<=1.6?'currentColor':'none'}))}
  svg.append(group);
 }
 function apply(){
  doc.querySelectorAll('.lab-framework-icon').forEach((s,i)=>paint(s,lab[i]));
  doc.querySelectorAll('.framework-strategy-icon').forEach((s,i)=>paint(s,strategy[i]));
 }
 apply();
 const root=doc.querySelector('.detail-content');
 if(root)new MutationObserver(apply).observe(root,{childList:true,subtree:true});
}
if(window.ANMLPageContext?.key==='research')drawResearchIcons(document);

})();
