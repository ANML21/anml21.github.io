/* ANML21 public data loader */
/* Public branding: optional local, versioned raster assets; built-in SVGs remain the fallback. */
(()=>{
 const safe=path=>typeof path==='string'&&/^covers\/[A-Za-z0-9_.-]+\.(?:png|webp|jpe?g)$/i.test(path)?path:'';
 window.ANMLApplyBrandLogo=(img,logos={})=>{
  const key=img.dataset.brandLogo==='homeSymbol'?'symbol':img.dataset.brandLogo;
  if(!['lab','dem','symbol'].includes(key))return;
  const original=img.getAttribute('src');
  const explicit=key==='symbol'?(safe(logos?.symbol?.img)||safe(logos?.homeSymbol?.img)):safe(logos?.[key]?.img);
  const path=explicit;
  if(!path||img.dataset.brandApplied===path)return;
  img.dataset.brandApplied=path;
  if(key==='symbol'&&explicit)img.classList.add('custom-brand-symbol');
  img.addEventListener('error',()=>{img.classList.remove('custom-brand-symbol');if(original)img.src=original},{once:true});
  img.src=path;
 };
 const bases={display:43.2,heading:28.8,item:18,body:17.1,meta:15.3,nav:14.4};
 const legacy={display:['display',49.68],heading:['heading',28.8],item:['item',15.84],body:['body',14.4],meta:['meta',14.4],nav:['link',14.4]};
 const readSettings=async()=>{
  for(const url of ['https://raw.githubusercontent.com/ANML21/anml21.github.io/main/data/professor.json','data/professor.json']){
   try{const response=await fetch(url,{cache:'no-cache',credentials:'omit',signal:AbortSignal.timeout(5000)});if(!response.ok)continue;const data=await response.json();if(data&&typeof data==='object'&&!Array.isArray(data))return data.homepage||{};}catch{}
  }
  return {};
 };
 const settings=readSettings();
 settings.then(config=>{
  for(const [key,base] of Object.entries(bases)){
   const v=config.fontSitePx?.[key], [oldKey,oldBase]=legacy[key],oldPx=config.fontPx?.[oldKey],oldPercent=config.font?.[oldKey];
   const scale=Number.isFinite(v)&&v>=8&&v<=100?v/base:Number.isFinite(oldPx)&&oldPx>=8&&oldPx<=100?oldPx/oldBase:Number.isInteger(oldPercent)&&oldPercent>=85&&oldPercent<=115?oldPercent/100:1;
   document.documentElement.style.setProperty('--site-px-'+key,Number((base*scale).toFixed(4))+'px');
  }
 });
 window.ANMLBrandReady=settings.then(config=>config.logos||{});
 window.ANMLBrandReady.then(logos=>document.querySelectorAll('img[data-brand-logo]').forEach(img=>window.ANMLApplyBrandLogo(img,logos)));
})();
(()=>{const files={"publications":"data/papers.json","patent":"data/patents.json","international":"data/international-conferences.json","local":"data/local-conferences.json","book":"data/books.json","members":"data/members.json","professor":"data/professor.json","news":"data/news.json","gallery":"data/gallery.json","seminars":"data/seminars.json"};
const isHome=document.currentScript?.dataset.page==='home';const view=new URLSearchParams(location.search).get('view')||'introduction';const pageKeys={'leader-paper':['publications'],'leader-patent':['patent'],'paper':['publications'],'patent':['patent'],'international-conference':['international'],'local-conference':['local'],'book':['book'],'professor':['professor','publications','patent','international','local'],'news':['news'],'gallery':['gallery'],'seminar':['seminars'],'lecture':['professor'],'introduction':['professor'],'research':['professor','publications'],'facilities':['professor'],'research-professor':['members'],'postdoc':['members'],'student':['members'],'researcher':['members'],'alumni':['members']};const keys=isHome?['publications','news']:(pageKeys[view]||[]);const records={};
/* GitHub Actions commits made with GITHUB_TOKEN do not initiate a branch Pages build.
   Publication records are therefore read from main, with a local deployed fallback. */
function formatPaperCitation(value){return String(value??'').replace(/^(\d+)\s+\(/,'$1(').replace(/(^|,\s*)pp?(?:\.\s*|\s+)(?=\d)/gi,'$1')}
async function readPublicData(k){
 if(k==='publications'){
  try{
   const r=await fetch('https://raw.githubusercontent.com/ANML21/anml21.github.io/main/'+files[k],{cache:'no-cache',credentials:'omit',signal:AbortSignal.timeout(5000)});
   if(!r.ok)throw Error('HTTP '+r.status);
   const data=await r.json();
   if(!Array.isArray(data)||!data.every(p=>p&&Number.isInteger(p.num)))throw Error('Invalid publications');
   return data;
  }catch(e){console.warn('Latest publication data unavailable; using deployed copy.',e)}
 }
 const r=await fetch(files[k],{cache:'no-cache'});if(!r.ok)throw Error('Unable to load '+files[k]);return r.json();
}
window.ANMLContentReady=Promise.all(keys.map(async k=>{const value=await readPublicData(k);if(['members','professor'].includes(k)?!value||typeof value!=='object'||Array.isArray(value):!Array.isArray(value))throw Error('Invalid data: '+files[k]);records[k]=k==='publications'?value.map(p=>({...p,citation:formatPaperCitation(p.citation)})):value})).then(()=>{function ordered(items){return items.slice().sort((a,b)=>b.date.localeCompare(a.date))}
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
function render(target,type,limit){if(!target)return;let list=type==='publications'?records.publications.filter(r=>r.status==='published'||r.status==='in press').sort((a,b)=>b.num-a.num):ordered(records[type]);if(limit)list=list.slice(0,limit);const fragment=document.createDocumentFragment();for(const r of list){const item=document.createElement('article');item.className='item';const h=node('h3','');if(type==='publications'){const a=node('a','');renderTitle(a,r);a.href=r.url||('section.html?view=paper#paper-'+r.num);a.target='_blank';a.rel='noopener noreferrer';h.append(a);item.append(h,node('small',[r.journal,r.citation,r.status==='in press'?'In press':null,paperDate(r)||String(r.year)].filter(Boolean).join(' · ')));}else{item.append(node('small',formatArchiveRange(r.date,r.endDate)));h.textContent=r.title;h.dataset.ko=r.ko;item.append(h);}fragment.append(item)}target.replaceChildren(fragment)}
function professorMetrics(){return records.professor.stats.map(r=>{if(r.key==='paper')return {...r,value:String(records.publications.filter(p=>p.status==='published').length)};const entries=records[r.key];if(!Array.isArray(entries))return r;const count=entries.length;if(r.key==='international'||r.key==='local'){const invited=entries.filter(p=>p.invited===true).length;return {...r,value:String(count),sub:invited+' invited talks',subko:'초청 발표 '+invited+'건'}}return {...r,value:String(count)}})}
window.ANMLContent={professorMetrics,render,renderTitle,formatArchiveDate,formatArchiveRange,paperDate,conferenceDate,bookDetails,publications:records.publications,members:records.members,news:records.news,professor:records.professor,patent:records.patent,international:records.international,local:records.local,book:records.book,gallery:records.gallery,seminars:records.seminars};
return window.ANMLContent});})();
