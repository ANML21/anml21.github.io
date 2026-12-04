(()=>{
function inlineTokens(value){
 const src=String(value??''),out=[],stack=[];let pos=0;
 const re=/<\/?(?:sub|sup|i)>/g;let m;
 const add=t=>{if(t)out.push({text:t.replace(/&(?:amp|lt|gt);/g,v=>({'&amp;':'&','&lt;':'<','&gt;':'>'}[v])),tags:[...new Set(stack)]})};
 while((m=re.exec(src))){add(src.slice(pos,m.index));const tag=m[0].replace(/[<>/]/g,'');if(m[0][1]==='/'){const k=stack.lastIndexOf(tag);if(k>=0)stack.splice(k,1);else add(m[0])}else stack.push(tag);pos=re.lastIndex}add(src.slice(pos));return out
}
function renderInline(target,value){if(!target)return;const src=String(value??'');if(!/<\/?(?:sub|sup|i)>|&(?:amp|lt|gt);/.test(src)){if(target.childElementCount===0&&target.textContent===src)return;target.textContent=src;return}const fragment=document.createDocumentFragment();for(const r of inlineTokens(src)){let parent=fragment;for(const tag of ['sub','sup','i'])if(r.tags.includes(tag)){const e=document.createElement(tag);parent.append(e);parent=e}parent.append(document.createTextNode(r.text))}const old=target.childNodes,next=fragment.childNodes;if(old.length===next.length&&Array.from(old).every((n,i)=>n.isEqualNode(next[i])))return;target.replaceChildren(fragment)}
function plainInline(value){return inlineTokens(value).map(r=>r.text).join('')}

window.ANMLRenderInline=renderInline;window.ANMLPlainInline=plainInline;})();
/* Bind the public header as soon as its markup is available. */
(()=>{
 const menu=document.querySelector('.menu'),nav=document.getElementById('nav-links');
 if(!menu||!nav)return;
 const groups=[...nav.querySelectorAll('.nav-group')];
 const veil=document.createElement('div');
 veil.className='nav-veil';
 veil.setAttribute('aria-hidden','true');
 nav.before(veil);
 Array.from(nav.children).forEach((el,i)=>el.style.setProperty('--nav-index',i));
 nav.inert=true;

 function setGroup(group,open){
  group.querySelector('.nav-parent').setAttribute('aria-expanded',String(open));
  group.querySelector('.submenu').hidden=!open;
 }
 function closeGroups(except){
  groups.forEach(group=>{if(group!==except)setGroup(group,false)});
 }
 function setMenu(open,restore=false){
  if(!open&&(restore||nav.contains(document.activeElement)))menu.focus();
  nav.classList.toggle('open',open);
  veil.classList.toggle('open',open);
  menu.setAttribute('aria-expanded',String(open));
  nav.inert=!open;
  if(open)nav.scrollTop=0;
  else closeGroups();
 }

 groups.forEach(group=>{
  const button=group.querySelector('.nav-parent');
  button.addEventListener('click',()=>{
   const open=button.getAttribute('aria-expanded')!=='true';
   closeGroups(group);
   setGroup(group,open);
  });
 });
 menu.addEventListener('click',()=>setMenu(!nav.classList.contains('open')));
 veil.addEventListener('click',()=>setMenu(false,true));
 nav.addEventListener('click',event=>{if(event.target.closest('a'))setMenu(false)});
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&nav.classList.contains('open'))setMenu(false,true);
 });
 window.addEventListener('pageshow',()=>setMenu(false));

 document.querySelectorAll('[data-language]').forEach(button=>button.addEventListener('click',()=>{
  const lang=button.dataset.language;
  document.documentElement.lang=lang;
  window.ANMLLanguage.initialize();
  window.ANMLSEO?.apply(lang);
  try{localStorage.setItem('anml21-language',lang)}catch{}
 }));
})();

/* ANML21 public data loader: read only the published site's own files.
   Never combine unpublished main-branch data with deployed assets. */
(()=>{
 const requests=new Map();
 window.ANMLReadPublishedJSON=path=>{
  if(!/^(?:data\/[a-z-]+\.json|scholar-metrics\.json)$/.test(path))return Promise.reject(Error('Invalid public data path'));
  if(requests.has(path))return requests.get(path);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
  const request=fetch(path,{cache:'no-cache',credentials:'omit',signal:controller.signal}).then(r=>{
   if(!r.ok)throw Error('Unable to load '+path+' (HTTP '+r.status+')');
   return r.json();
  }).catch(error=>{requests.delete(path);throw error}).finally(()=>clearTimeout(timer));
  requests.set(path,request);
  return request;
 };
})();
/* Public branding: optional local, versioned raster assets; built-in SVGs remain the fallback. */
(()=>{
 const safe=path=>typeof path==='string'&&/^covers\/[A-Za-z0-9_.-]+\.(?:png|webp|jpe?g)$/i.test(path)?path:'';
 window.ANMLApplyBrandLogo=(img,logos={})=>{
  const key=img.dataset.brandLogo==='homeSymbol'?'symbol':img.dataset.brandLogo;
  if(!['lab','dem','symbol'].includes(key))return;
  const original=img.dataset.brandFallback||img.getAttribute('src');
  const explicit=key==='symbol'?(safe(logos?.symbol?.img)||safe(logos?.homeSymbol?.img)):safe(logos?.[key]?.img);
  const path=explicit||(img.dataset.brandFallback?original:'');
  if(!path||img.dataset.brandApplied===path)return;
  img.dataset.brandApplied=path;
  if(key==='symbol'&&explicit)img.classList.add('custom-brand-symbol');
  if(original&&path!==original)img.addEventListener('error',()=>{img.classList.remove('custom-brand-symbol');img.src=original},{once:true});
  img.src=path;
 };
 const bases={display:43.2,heading:28.8,item:18,body:17.1,meta:15.3,nav:14.4};
 const legacy={display:['display',49.68],heading:['heading',28.8],item:['item',15.84],body:['body',14.4],meta:['meta',14.4],nav:['link',14.4]};
 const readSettings=async()=>{
  try{const data=await window.ANMLReadPublishedJSON('data/professor.json');if(data&&typeof data==='object'&&!Array.isArray(data))return data}catch{}
  return {};
 };
 const professorSettings=readSettings();
 const settings=professorSettings.then(data=>data.homepage||{});
 window.ANMLProfessorSettingsReady=professorSettings;
 window.ANMLTypographyReady=settings.then(config=>{
  const root=document.documentElement,computed=getComputedStyle(root),values={};
  for(const [key,base] of Object.entries(bases)){
   const v=config.fontSitePx?.[key], [oldKey,oldBase]=legacy[key],oldPx=config.fontPx?.[oldKey],oldPercent=config.font?.[oldKey];
   const scale=Number.isFinite(v)&&v>=8&&v<=100?v/base:Number.isFinite(oldPx)&&oldPx>=8&&oldPx<=100?oldPx/oldBase:Number.isInteger(oldPercent)&&oldPercent>=85&&oldPercent<=115?oldPercent/100:1;
   const prop='--site-px-'+key,px=Number((base*scale).toFixed(4)),value=px+'px';values[key]=px;
   if(computed.getPropertyValue(prop).trim()!==value)root.style.setProperty(prop,value);
  }
  try{localStorage.setItem('anml21-font-px-v1',JSON.stringify(values))}catch(e){}
 });
 window.ANMLLatinFontsReady=document.fonts?Promise.allSettled([400,500,600,650,700,750,800].map(weight=>document.fonts.load(weight+' 16px "Manrope Refined"','Aa0123'))):Promise.resolve();
 window.ANMLBrandReady=settings.then(config=>config.logos||{});
 window.ANMLBrandReady.then(logos=>document.querySelectorAll('img[data-brand-logo]').forEach(img=>window.ANMLApplyBrandLogo(img,logos)));
})();
(()=>{const files={"publications":"data/papers.json","patent":"data/patents.json","international":"data/international-conferences.json","local":"data/local-conferences.json","book":"data/books.json","members":"data/members.json","professor":"data/professor.json","news":"data/news.json","gallery":"data/gallery.json","seminars":"data/seminars.json"};
const isHome=document.currentScript?.dataset.page==='home';const view=new URLSearchParams(location.search).get('view')||'introduction';const pageKeys={'leader-paper':['publications'],'leader-patent':['patent'],'paper':['publications'],'patent':['patent'],'international-conference':['international'],'local-conference':['local'],'book':['book'],'professor':['professor','publications','patent','international','local'],'news':['news'],'gallery':['gallery'],'seminar':['seminars'],'lecture':['professor'],'introduction':['professor'],'research':['professor'],'facilities':['professor'],'research-professor':['members'],'postdoc':['members'],'student':['members'],'researcher':['members'],'alumni':['members']};const keys=isHome?['publications','news']:(pageKeys[view]||[]);const records={};
/* Automation requests a Pages build after updating publication or Scholar data. */
function formatPaperCitation(value){return String(value??'').replace(/^(\d+)\s+\(/,'$1(').replace(/(^|,\s*)pp?(?:\.\s*|\s+)(?=\d)/gi,'$1')}
async function readPublicData(k){
 const data=await window.ANMLReadPublishedJSON(files[k]);
 if(k==='publications'&&(!Array.isArray(data)||!data.every(p=>p&&Number.isInteger(p.num))))throw Error('Invalid publications');
 return data;
}
async function loadPublications(){
 const papers=await readPublicData('publications');
 if(!Array.isArray(papers))throw Error('Invalid data: '+files.publications);
 return papers.map(p=>({...p,citation:formatPaperCitation(p.citation)}));
}
const layoutReady=!isHome&&view==='research'?[]:[window.ANMLTypographyReady,window.ANMLLatinFontsReady];
const dataReady=keys.map(async k=>{
 const value=k==='publications'?await loadPublications():await readPublicData(k);
 if(['members','professor'].includes(k)?!value||typeof value!=='object'||Array.isArray(value):!Array.isArray(value))throw Error('Invalid data: '+files[k]);
 records[k]=value;
});
window.ANMLContentReady=Promise.all([...layoutReady,...dataReady]).then(()=>{function ordered(items){return items.slice().sort((a,b)=>b.date.localeCompare(a.date))}
function node(tag,text,ko){const e=document.createElement(tag);e.textContent=text;if(ko)e.dataset.ko=ko;return e}
const titleScriptChars=new Map();
for(const [tag,chars,plain] of [['sub','₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₒₓₔₕₖₗₘₙₚₛₜᵢⱼᵣᵤᵥ','0123456789+-=()aeoxəhklmnpstijruv'],['sup','⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁱⁿ','0123456789+-=()in']]){Array.from(chars).forEach((ch,i)=>titleScriptChars.set(ch,{tag,text:Array.from(plain)[i]}))}
function normalizedTitleRuns(p){
 const plain=String(p.title||''),runs=p.titleRuns,source=Array.isArray(runs)&&runs.every(r=>r&&typeof r.text==='string'&&Array.isArray(r.tags))&&runs.map(r=>r.text).join('')===plain?runs:[{text:plain,tags:[]}],out=[];
 for(const r of source)for(const ch of r.text){const mapped=titleScriptChars.get(ch),vert=r.tags.includes('sub')?'sub':r.tags.includes('sup')?'sup':mapped?.tag;const tags=[...(vert?[vert]:[]),...(r.tags.includes('i')?['i']:[])],last=out.at(-1),text=mapped?.text||ch;if(last&&last.tags.join(',')===tags.join(','))last.text+=text;else out.push({text,tags})}return out
}
function renderTitle(target,p){target.replaceChildren();for(const r of normalizedTitleRuns(p)){let parent=target;for(const tag of ['sub','sup','i'])if(r.tags.includes(tag)){const n=document.createElement(tag);parent.append(n);parent=n}parent.append(document.createTextNode(r.text))}}
function formatArchiveDate(value){const raw=String(value??'').trim();const m=raw.match(/^(\d{4})(?:[-./](\d{1,2})(?:[-./](\d{1,2}))?)?$/);if(!m)return raw;const [,y,month,day]=m;if(month&&(Number(month)<1||Number(month)>12)||day&&(Number(day)<1||Number(day)>31))return raw;return [y,month?.padStart(2,'0'),day?.padStart(2,'0')].filter(Boolean).join('.')}
function formatArchiveRange(start,end){const a=formatArchiveDate(start),b=formatArchiveDate(end);if(!a)return b;if(!b||a===b)return a;const x=a.match(/^(\d{4})\.(\d{2})\.(\d{2})$/),y=b.match(/^(\d{4})\.(\d{2})\.(\d{2})$/);if(x&&y&&x[1]===y[1])return a+'–'+(x[2]===y[2]?y[3]:y[2]+'.'+y[3]);return a+' – '+b}
function paperDate(p){return formatArchiveDate(p.date||p.dateLabel||(p.status==='published'?p.year:''))}
function conferenceDate(r){if(r.startDate)return formatArchiveRange(r.startDate,r.endDate);if(r.partialDate)return formatArchiveDate(r.partialDate);const raw=String(r.legacyDateLabel||'').trim();const months={jan:'01',feb:'02',mar:'03',apr:'04',may:'05',jun:'06',jul:'07',aug:'08',sep:'09',oct:'10',nov:'11',dec:'12'};const m=raw.match(/^([a-z]+)\.?\s*(\d{1,2})(?:\s*[-–]\s*(?:([a-z]+)\.?\s*)?(\d{1,2}))?$/i);if(m){const a=months[m[1].slice(0,3).toLowerCase()],b=m[3]?months[m[3].slice(0,3).toLowerCase()]:a;if(a&&b){const year=/^\d{4}$/.test(String(r.year))?String(r.year):'';const first=a+'.'+m[2].padStart(2,'0'),last=m[4]?b+'.'+m[4].padStart(2,'0'):'';if(year){return formatArchiveRange(year+'.'+first,last?(b<a?String(Number(year)+1):year)+'.'+last:'')}return first+(last&&last!==first?'–'+(a===b?last.slice(3):last):'')}}return raw||formatArchiveDate(r.year)}
function bookDetails(r){return String(r.details||'').replace(/\b\d{4}[-./]\d{1,2}(?:[-./]\d{1,2})?\b/g,formatArchiveDate)}
function render(target,type,limit){if(!target)return;let list=type==='publications'?records.publications.filter(r=>r.status==='published'||r.status==='in press').sort((a,b)=>b.num-a.num):ordered(records[type]);if(limit)list=list.slice(0,limit);const fragment=document.createDocumentFragment();for(const r of list){const item=document.createElement('article');item.className='item';const h=node('h3','');if(type==='publications'){const a=node('a','');renderTitle(a,r);a.href=r.url||('section.html?view=paper#paper-'+r.num);a.target='_blank';a.rel='noopener noreferrer';h.append(a);item.append(h,node('small',[r.journal,r.citation,r.status==='in press'?'In press':null,paperDate(r)||String(r.year)].filter(Boolean).join(' · ')));}else{item.append(node('small',formatArchiveRange(r.date,r.endDate)));window.ANMLRenderInline(h,r.title);h.dataset.en=r.title;h.dataset.ko=r.ko;item.append(h);}fragment.append(item)}target.replaceChildren(fragment)}
function professorMetrics(){return records.professor.stats.map(r=>{if(r.key==='paper')return {...r,value:String(records.publications.filter(p=>p.status==='published').length)};const entries=records[r.key];if(!Array.isArray(entries))return r;const count=entries.length;if(r.key==='international'||r.key==='local'){const invited=entries.filter(p=>p.invited===true).length;return {...r,value:String(count),sub:invited+' invited talks',subko:'초청 발표 '+invited+'건'}}return {...r,value:String(count)}})}
window.ANMLContent={professorMetrics,render,renderTitle,loadPublications,formatArchiveDate,formatArchiveRange,paperDate,conferenceDate,bookDetails,publications:records.publications,members:records.members,news:records.news,professor:records.professor,patent:records.patent,international:records.international,local:records.local,book:records.book,gallery:records.gallery,seminars:records.seminars};
return window.ANMLContent});})();


/* Shared bilingual classification labels. Stable routes and record data are unaffected. */
(()=>{
 const defaults={"introduction":{"en":"Introduction","ko":"연구실 소개"},"research":{"en":"Research Fields","ko":"연구 분야"},"members":{"en":"Members","ko":"구성원"},"facilities":{"en":"Facilities","ko":"연구 시설"},"publication":{"en":"Publication","ko":"연구 실적"},"lecture":{"en":"Teaching","ko":"강의"},"board":{"en":"Board","ko":"게시판"},"professor":{"en":"Professor","ko":"교수"},"research-professor":{"en":"Research professor","ko":"연구교수"},"postdoc":{"en":"Postdoc","ko":"박사후연구원"},"student":{"en":"Student","ko":"학생"},"researcher":{"en":"Researcher","ko":"연구원"},"alumni":{"en":"Alumni","ko":"졸업생"},"paper":{"en":"Paper","ko":"논문"},"patent":{"en":"Patent","ko":"특허"},"international-conference":{"en":"International conference","ko":"국제 학회"},"local-conference":{"en":"Local conference","ko":"국내 학회"},"book":{"en":"Book","ko":"저서"},"outcomes":{"en":"Leader Project Outcomes","ko":"리더과제성과"},"leader-paper":{"en":"Paper","ko":"논문"},"leader-patent":{"en":"Patent","ko":"특허"},"under-review":{"en":"Under Review","ko":"심사 중"},"news":{"en":"News","ko":"공지 및 소식"},"gallery":{"en":"Gallery","ko":"갤러리"},"seminar":{"en":"Seminar schedule","ko":"세미나 일정"},"news.highlight":{"en":"Highlights","ko":"주요 소식"},"news.lab":{"en":"Lab News","ko":"연구실 소식"},"seminar.next":{"en":"NEXT SEMINAR","ko":"다음 세미나"},"seminar.research":{"en":"Research Presentations","ko":"연구발표"},"seminar.journal":{"en":"Journal Review","ko":"논문소개 발표"},"seminar.upcoming":{"en":"Upcoming Schedule","ko":"예정된 일정"},"seminar.past":{"en":"Past Seminars · Last 4 Months","ko":"지난 일정 · 최근 4개월"},"research.leader":{"en":"Leader Research Program","ko":"리더연구과제"},"research.general":{"en":"Laboratory Research","ko":"연구실 연구 분야"},"research.framework":{"en":"Research Framework","ko":"연구 체계"},"research.frameworkTitle":{"en":"Materials Design, Applications & Mechanistic Understanding","ko":"소재 설계·응용·메커니즘 규명"},"research.frameworkDesign":{"en":"MATERIALS DESIGN","ko":"소재 설계"},"research.frameworkAnalysis":{"en":"MECHANISTIC UNDERSTANDING","ko":"메커니즘 규명"},"research.leaderThemes":{"en":"Research Themes","ko":"주요 연구 주제"},"research.areas":{"en":"Research Areas","ko":"주요 연구 분야"},"research.overview":{"en":"Research overview","ko":"연구 소개"},"research.related":{"en":"Related publications","ko":"관련 논문"},"research.selected":{"en":"Selected publications","ko":"대표 논문"},"research.other":{"en":"Other research areas","ko":"다른 연구 분야"},"pi.education":{"en":"Education","ko":"학력"},"pi.career":{"en":"Professional and Academic Careers","ko":"주요 경력"},"pi.awards":{"en":"Honors and Awards","ko":"수상 및 영예"},"pi.interests":{"en":"Research Interests","ko":"연구 관심 분야"},"pi.publications":{"en":"Publications","ko":"연구 실적"},"pi.personal":{"en":"Nonacademic Topics of Interest","ko":"기타 관심사"},"lecture.undergraduate":{"en":"Undergraduate Courses","ko":"학부 강의"},"lecture.graduate":{"en":"Graduate Courses","ko":"대학원 강의"},"lecture.spring":{"en":"Spring Semester","ko":"1학기"},"lecture.fall":{"en":"Fall Semester","ko":"2학기"},"home.researchKicker":{"en":"01 / RESEARCH","ko":"01 / 연구단 및 연구 분야"},"home.research":{"en":"Research Areas","ko":"연구 분야"},"home.featureKicker":{"en":"02 / SELECTED RESEARCH","ko":"02 / 대표 연구"},"home.feature":{"en":"Research Highlights","ko":"대표 연구 성과"},"home.newsKicker":{"en":"03 / UPDATES","ko":"03 / 소식"},"home.news":{"en":"Latest news","ko":"연구실 소식"},"home.paperKicker":{"en":"04 / PUBLICATIONS","ko":"04 / 논문"},"home.paper":{"en":"Recent publications","ko":"최근 논문"},"home.impactKicker":{"en":"RESEARCH IMPACT","ko":"연구 실적"},"home.impact":{"en":"Research in Numbers","ko":"연구 실적"},"home.peopleKicker":{"en":"05 / OUR PEOPLE","ko":"05 / 구성원"},"home.people":{"en":"Our People","ko":"연구실 구성원"},"home.programLink":{"en":"Explore the research program →","ko":"리더연구과제 소개 →"},"footer.contact":{"en":"Contact","ko":"연락처"},"footer.related":{"en":"Related Links","ko":"관련 사이트"}};
 let data={},labels=defaults,ready=false;
 const pair=(key)=>labels[key]||defaults[key];
 const applyPair=(node,value)=>{if(!node||!value||typeof value.en!=='string'||typeof value.ko!=='string'||!value.en.trim()||!value.ko.trim())return;node.dataset.en=value.en;node.dataset.ko=value.ko;const text=document.documentElement.lang==='ko'?value.ko:value.en;window.ANMLRenderInline(node,text)};
 const set=(selector,key)=>{const v=pair(key);if(v)document.querySelectorAll(selector).forEach(n=>applyPair(n,v))};
 const linked=(selector,key,suffix='')=>{const p=pair(key);if(p)document.querySelectorAll(selector).forEach(n=>applyPair(n,{en:p.en+suffix,ko:p.ko+suffix}))};
 const navGroups={'submenu-research':'research','submenu-2':'members','submenu-4':'publication','submenu-6':'board'};
 function rebuildResearchNav(){
  const research=data.sitePages?.research;if(!research)return;
  const nav=document.getElementById('submenu-research');if(!nav)return;
  const children=[];
  for(const [tab,fields,key] of [['general',research.fields,'research.general'],['leader',research.leader?.fields,'research.leader']]){
   if(!Array.isArray(fields))continue;
   const cat=document.createElement('div');cat.className='research-nav-category';
   const overview=document.createElement('a');overview.className='research-nav-overview';overview.href='section.html?view=research&tab='+tab;applyPair(overview,pair(key));
   const topics=document.createElement('div');topics.className='research-nav-topics';
   fields.forEach((f,i)=>{const a=document.createElement('a');a.href='section.html?view=research&tab='+tab+'&topic='+encodeURIComponent(f.topicId||f.frameworkRole||'field-'+(i+1));applyPair(a,f);topics.append(a)});
   cat.append(overview,topics);children.push(cat)
  }
  if(children.length)nav.replaceChildren(...children);
 }
 function syncResearchCurrent(){
  const q=new URLSearchParams(location.search);if(q.get('view')!=='research')return;
  const tab=q.get('tab')||(location.hash.startsWith('#research-field-')?'general':'leader'),topic=q.get('topic')||'';
  document.querySelectorAll('#submenu-research a,.research-topic-sidebar a').forEach(a=>{const p=new URL(a.href,location.href).searchParams;if(p.get('tab')===tab&&(p.get('topic')||'')===topic)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
 }
 function apply(){
  if(!ready)return;
  const q=new URLSearchParams(location.search),ctx=window.ANMLPageContext,view=ctx?.key||q.get('view')||'introduction';
  for(const [id,key] of Object.entries(navGroups))set('#nav-links [aria-controls="'+id+'"] > span',key);
  document.querySelectorAll('#nav-links a,.detail-side a').forEach(a=>{const p=new URL(a.href,location.href).searchParams,k=p.get('view');if(k==='research'&&p.has('topic'))return;if(k==='research'&&p.has('tab'))applyPair(a,pair('research.'+p.get('tab')));else applyPair(a,pair(k))});
  set('.publication-outcomes-label','outcomes');
  const groupKey=ctx?.page?.groupKo==='구성원'?'members':ctx?.page?.groupKo==='연구 실적'?'publication':ctx?.page?.groupKo==='게시판'?'board':view;
  if(ctx){set('#detail-side-title',view==='research'?'research.general':groupKey);set('#detail-side-research-leader','research.leader');if(!['introduction','research','facilities'].includes(view))set('#detail-group',['leader-paper','leader-patent'].includes(view)?'outcomes':groupKey);if(view==='research'&&q.has('topic')){const tab=q.get('tab')==='leader'?'leader':'general';const fs=tab==='leader'?data.sitePages?.research?.leader?.fields:data.sitePages?.research?.fields;const f=fs?.find((r,i)=>(r.topicId||r.frameworkRole||'field-'+(i+1))===q.get('topic'));if(f)applyPair(ctx.title,f)}else set('#detail-title',view)}
  set('#research-tab-leader','research.leader');set('#research-tab-general','research.general');
  set('#research-panel-leader .research-topic-heading','research.leaderThemes');set('#research-panel-general .research-topic-heading','research.areas');
  set('.lab-framework .defect-approach-kicker','research.framework');set('.lab-framework > h2','research.frameworkTitle');set('.lab-framework-design .lab-framework-role','research.frameworkDesign');set('.lab-framework-analysis .lab-framework-role','research.frameworkAnalysis');
  set('.research-topic-description > h2','research.overview');set('.research-topic-subsection .research-topic-publications > h3','research.related');set('.research-topic-detail > .research-topic-publications > h2','research.selected');set('.research-topic-navigation > h2','research.other');
  set('.paper-review-group .paper-year-heading > span','under-review');
  ['education','career','awards','interests','publications','personal'].forEach((k,i)=>{set('#professor-section-'+(i+1)+' > details > summary > h2','pi.'+k);set('#professor-section-'+(i+1)+' > h2','pi.'+k);set('.professor-jump a[href="#professor-section-'+(i+1)+'"]','pi.'+k)});
  set('.news-category-tabs .news-category-tab:first-child > span:first-child','news.highlight');set('.news-category-tabs .news-category-tab:nth-child(2) > span:first-child','news.lab');
  set('.weekly-next > small','seminar.next');set('.weekly-research-group > h3,.weekly-research-head','seminar.research');set('.weekly-journal-group > h3,.weekly-journal-head','seminar.journal');set('.weekly-upcoming > h2','seminar.upcoming');set('.weekly-history > summary','seminar.past');
  for(const level of ['undergraduate','graduate'])set('.lecture-level[data-level="'+level+'"] > h2','lecture.'+level);
  set('.lecture-level .lecture-card:first-child > h3','lecture.spring');set('.lecture-level .lecture-card:nth-child(2) > h3','lecture.fall');
  for(const [selector,key] of Object.entries({'#home .home-research-integrated > .wrap > .editorial-kicker':'home.researchKicker','#home .research-integrated-areas .section-head > h3':'home.research','#featured-research .editorial-kicker':'home.featureKicker','#featured-research .section-head h2':'home.feature','#news > .editorial-kicker':'home.newsKicker','#news > .section-head h2':'home.news','#publications > .editorial-kicker':'home.paperKicker','#publications > .section-head h2':'home.paper','#home .home-impact .editorial-kicker':'home.impactKicker','#home .home-impact h2':'home.impact','#people > .wrap > .editorial-kicker':'home.peopleKicker','#people .section-head h2':'home.people','#home .research-mission-links a:first-child':'home.programLink','footer .foot > div:nth-child(2) > h3':'footer.contact','footer .footer-related > h3':'footer.related'}))set(selector,key);
  linked('#home .research-mission-links a[href="section.html?view=leader-paper"]','outcomes',' →');
  const outcomeLabel=pair('outcomes');if(outcomeLabel)document.querySelectorAll('#research-panel-leader .intro-next a[href="section.html?view=leader-paper"]').forEach(a=>applyPair(a,{en:outcomeLabel.en+' →',ko:(outcomeLabel.ko==='리더과제성과'?'리더과제 성과':outcomeLabel.ko)+' →'}));
  if(ctx&&ctx.title?.textContent&&window.ANMLSEO?.apply)window.ANMLSEO.apply(document.documentElement.lang);
  syncResearchCurrent();
 }
 window.ANMLApplySiteLabels=apply;
 window.ANMLProfessorSettingsReady.then(p=>{
  data=p||{};labels={...defaults};for(const k of Object.keys(defaults)){const v=data.siteLabels?.[k];if(typeof v?.en==='string'&&v.en.trim()&&typeof v?.ko==='string'&&v.ko.trim())labels[k]=v}ready=true;rebuildResearchNav();apply();
 }).catch(()=>{});
 // The page calls apply synchronously after it builds its dynamic content.
 window.addEventListener('research-tab-change',syncResearchCurrent);
})();
