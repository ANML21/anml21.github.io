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
 const header=menu.closest('header');
 const open=()=>nav.classList.contains('open');
 const focusables=()=>[...new Set([menu,...nav.querySelectorAll('a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])')])].filter(n=>!n.disabled&&n.tabIndex>=0&&!n.closest('[hidden],[inert]')&&n.getClientRects().length);
 const background=new Map();
 function blockBackground(block){
  if(block){
   for(const node of document.body.children){
    if(node===header||node.contains(header)||['SCRIPT','STYLE','LINK'].includes(node.tagName))continue;
    if(!background.has(node)){background.set(node,node.inert);node.inert=true}
   }
   for(const node of header.querySelectorAll('a[href],button,input,select,textarea,[tabindex]')){
    if(node===menu||nav.contains(node))continue;
    if(!background.has(node)){background.set(node,node.inert);node.inert=true}
   }
  }else{for(const [node,previous] of background)node.inert=previous;background.clear()}
 }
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
  blockBackground(open);
  if(open){nav.scrollTop=0;menu.focus({preventScroll:true})}
  else{nav.classList.remove('keyboard-navigation');closeGroups();}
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
  if(!open())return;
  if(event.key==='Escape'){event.preventDefault();setMenu(false,true);return}
  if(event.key==='Tab'){
   const nodes=focusables();if(!nodes.length)return;
   // The close button follows the nav in DOM order, but comes first in our
   // logical focus loop. Handle every Tab explicitly to avoid skipped items.
   const index=nodes.indexOf(document.activeElement),step=event.shiftKey?-1:1;
   const next=index<0?(event.shiftKey?nodes.length-1:0):(index+step+nodes.length)%nodes.length;
   event.preventDefault();
   if(nodes[next]!==menu)nav.classList.add('keyboard-navigation');
   nodes[next].focus();
  }
 });
 document.addEventListener('focusin',event=>{
  if(!open()||event.target===menu)return;
  if(nav.contains(event.target)){
   if(event.target.matches(':focus-visible'))nav.classList.add('keyboard-navigation');
  }else menu.focus({preventScroll:true});
 });
 const skip=document.querySelector('.skip-link');
 skip?.addEventListener('click',event=>{const target=document.querySelector('main');if(!target)return;event.preventDefault();target.focus({preventScroll:true});target.scrollIntoView({block:'start',behavior:'instant'})});
 function syncAccessibleLabels(){
  const ko=document.documentElement.lang==='ko';
  document.querySelectorAll('[data-aria-en][data-aria-ko]').forEach(n=>n.setAttribute('aria-label',ko?n.dataset.ariaKo:n.dataset.ariaEn));
  document.querySelectorAll('[data-title-en][data-title-ko]').forEach(n=>n.title=ko?n.dataset.titleKo:n.dataset.titleEn);
 }
 window.ANMLAccessibleLabel=(node,en,ko,title=false)=>{
  node.dataset.ariaEn=en;node.dataset.ariaKo=ko;
  if(title){node.dataset.titleEn=en;node.dataset.titleKo=ko}
  const value=document.documentElement.lang==='ko'?ko:en;node.setAttribute('aria-label',value);if(title)node.title=value;return node;
 };
 window.ANMLSyncAccessibleLabels=syncAccessibleLabels;
 syncAccessibleLabels();
 window.addEventListener('pageshow',()=>setMenu(false));

 document.querySelectorAll('[data-language]').forEach(button=>button.addEventListener('click',()=>{
  const lang=button.dataset.language;
  document.documentElement.lang=lang;
  window.ANMLLanguage.initialize();
  syncAccessibleLabels();
  window.ANMLSEO?.apply(lang);
  try{if(!window.ANMLDraftPreview)localStorage.setItem('anml21-language',lang)}catch{}
 }));
})();

// Support the legacy stored record during migration without relabeling its values.
window.ANMLValidateImpactMetrics=d=>{
 if(d?.manualOverride===true)return validManualCitationMetrics(d);
 if(!d||!Number.isSafeInteger(d.citations)||!Number.isSafeInteger(d.h_index)||d.h_index<=0||d.citations<d.h_index)return false;
 if(d.source==='OpenAlex')return d.orcid==='0000-0003-0233-1826'&&Number.isSafeInteger(d.i10_index)&&d.i10_index>=0&&d.i10_index>=Math.min(d.h_index,10)&&d.citations>=10*d.i10_index&&(/^[A]\d+$/.test(d.author_id||'')&&d.method==='api'||d.author_id===null&&d.method==='manual');
 return (d.source===undefined||d.source==='Google Scholar')&&d.author_id==='W7ATlgIAAAAJ';
};
window.ANMLReadImpactMetrics=()=>window.ANMLProfessorSettingsReady.then(p=>{const settings=p.citationMetrics;if(settings?.mode==='manual'){if(!validManualCitationMetrics(settings.manual))throw Error('Invalid manual metrics');return {...settings.manual,manualOverride:true}}return window.ANMLReadPublishedJSON('scholar-metrics.json')});
window.ANMLShowScholarSource=(container,d)=>{
 if(!container||!window.ANMLValidateImpactMetrics(d))return;
 const p=document.createElement('p');p.className='scholar-source';
 const openalex=d.source==='OpenAlex',a=document.createElement(d.manualOverride?'span':'a');a.href=openalex?(d.author_id?'https://openalex.org/authors/'+d.author_id:'https://openalex.org/'):'https://scholar.google.com/citations?user='+encodeURIComponent(d.author_id);a.target='_blank';a.rel='noopener noreferrer';a.textContent=d.manualOverride?d.source:openalex?'OpenAlex':'Google Scholar';if(d.manualOverride)a.removeAttribute('href');
 const date=String(d.updated_at||'').slice(0,10),label=document.createElement('span');
 const stamp=/^\d{4}-\d{2}-\d{2}$/.test(date)?date:'',manual=d.manualOverride===true||openalex&&d.method==='manual';
 label.dataset.en=stamp?' · '+(manual?'Checked ':'Updated ')+stamp:'';
 label.dataset.ko=stamp?' · '+stamp+(manual?' 확인':' 갱신'):'';
 label.textContent=document.documentElement.lang==='ko'?label.dataset.ko:label.dataset.en;
 p.append(a,label);container.append(p);
};
/* Local preview handshake. Only the authenticated admin popup opener can supply
   a snapshot; no draft is read from query strings, persistent storage or APIs. */
(()=>{
 const nonce=new URLSearchParams(location.search).get('anml-draft-preview');
 window.ANMLDraftPreview=nonce!==null;
 let assets=Object.create(null);
 window.ANMLPreviewAsset=path=>typeof path==='string'&&Object.hasOwn(assets,path)?assets[path]:path;
 if(nonce===null)return;
 const trusted='https://anml21-auth.mseanml21.workers.dev',opener=window.opener;
 const status=document.createElement('aside');status.id='anml-draft-preview-status';status.setAttribute('role','status');
 status.style.cssText='position:fixed;bottom:12px;left:12px;z-index:2147483646;max-width:calc(100% - 24px);padding:10px 12px;background:#173b58;color:#fff;border:1px solid #8eb1cf;border-radius:6px;box-shadow:0 4px 16px #0003;font:13px/1.5 system-ui,sans-serif';
 const label=document.createElement('span');label.textContent='저장 전 미리보기 · 작성 내용 연결 중…';
 const close=document.createElement('button');close.type='button';close.textContent='닫기';close.style.cssText='margin-left:10px;padding:4px 9px;background:white;color:#173b58;border:0;border-radius:3px;cursor:pointer';close.addEventListener('click',()=>window.close());status.append(label,close);document.body.append(status);
 const cover=document.createElement('div');cover.id='anml-draft-preview-cover';cover.style.cssText='position:fixed;inset:0;background:#f5f8fb;z-index:2147483645';document.body.append(cover);
 const expected=['data/papers.json','data/patents.json','data/international-conferences.json','data/local-conferences.json','data/books.json','data/members.json','data/professor.json','data/news.json','data/gallery.json','data/seminars.json'];
 // Prevent navigation outside the isolated snapshot; same-page anchors and UI
 // controls (including language and accordion controls) remain functional.
 document.addEventListener('click',e=>{const a=e.target.closest?.('a[href]');if(!a)return;let u;try{u=new URL(a.href,location.href)}catch{}if(u&&u.origin===location.origin&&u.pathname===location.pathname&&u.search===location.search&&u.hash&&!a.target)return;e.preventDefault();e.stopImmediatePropagation();label.textContent='저장 전 미리보기 · 다른 페이지나 외부 링크는 관리자에서 열어 주세요.'},true);
 document.addEventListener('submit',e=>e.preventDefault(),true);
 window.ANMLDraftPreviewReady=new Promise((resolve,reject)=>{
  let timer,settled=false;
  const fail=message=>{if(settled)return;settled=true;clearTimeout(timer);window.removeEventListener('message',receive);label.textContent=message;reject(Error(message))};
  function receive(e){
   if(e.origin!==trusted||e.source!==opener||e.data?.type!=='ANML_DRAFT_PREVIEW_DATA'||e.data.nonce!==nonce||settled)return;
   try{
    const files=Object.create(null),received=e.data.files;
    for(const path of expected)files[path]=validateANMLData(path,JSON.stringify(received[path]));
    for(const [path,value] of Object.entries(e.data.assets||{}))if(/^covers\/[A-Za-z0-9_.-]+\.(?:png|webp|jpe?g)$/i.test(path)&&typeof value==='string'&&/^data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(value))assets[path]=value;
    window.ANMLPreviewFocus=typeof e.data.focus==='string'&&e.data.focus.length<=250?e.data.focus:'';
    settled=true;clearTimeout(timer);window.removeEventListener('message',receive);cover.remove();
    label.textContent='저장 전 미리보기 · 공개되지 않음 · 신규 번호는 임시이며 편집 순서, 선택 저장 또는 최신 데이터 변경에 따라 달라질 수 있습니다.';resolve(files);
   }catch{fail('미리보기 데이터 검증 실패 · 관리자 입력 내용을 확인하세요.')}
  }
  if(![trusted,'https://anml21-preview.mseanml21.workers.dev'].includes(location.origin)||!opener||!/^[a-f0-9-]{36}$/i.test(nonce)){fail('미리보기는 로그인된 관리자 화면에서만 열 수 있습니다.');return}
  window.addEventListener('message',receive);timer=setTimeout(()=>fail('관리자 미리보기 연결 실패 · 관리자에서 다시 열어 주세요.'),15000);
  opener.postMessage({type:'ANML_DRAFT_PREVIEW_REQUEST',nonce},trusted);
 });
 // Data loader consumers handle rejection; suppress an unhandled rejection if
 // a page does not request data before the connection timeout.
 window.ANMLDraftPreviewReady.catch(()=>{});
 // Resolve only renderer-owned elements; never interpret a draft as a selector.
 window.ANMLFocusDraftPreview=()=>{
  const key=window.ANMLPreviewFocus;if(!key)return;
  const q=(selector,root=document)=>root?.querySelector(selector)||null;
  const all=(selector,root=document)=>Array.from(root?.querySelectorAll(selector)||[]);
  const p=key.split(':');let target=all('[data-preview-focus],[data-visual-target]').find(n=>n.dataset.previewFocus===key||n.dataset.visualTarget===key);
  if(!target){
   const fixed={
    'home:logos':'.brand-dual','home:hero':'#home .hero-copy','home:research':'#research','home:featured':'#featured-research','home:news':'#news','home:recent':'#publications','home:gallery':'#people','home:impact':'.home-impact','home:font':'#home','home:order':'#home',
    'introduction:lead':'.intro-editorial-lead','introduction:banner':'.intro-campus-figure','introduction:program':'.leader-program-bilingual',
    'professor:profile':'.professor-profile','professor:summary':'.professor-summary-grid',
    'research:general:overview':'.research-general-heading','research:leader:overview':'.research-leader-heading','research:general:framework':'.lab-framework','research:leader:framework':'#research-panel-leader > section:not(.research-leader-heading):not(.research-field-list)',
    'research:general:overview-list':'#research-panel-general .research-topic-heading','research:leader:overview-list':'#research-panel-leader .research-topic-heading',
    'lecture.undergraduate':'.lecture-level[data-level="undergraduate"]','lecture.graduate':'.lecture-level[data-level="graduate"]','lecture.spring':'#lecture-undergraduate-1','lecture.fall':'#lecture-undergraduate-2',
    'seminar.next':'.weekly-next','seminar.research':'.weekly-research-group','seminar.journal':'.weekly-journal-group','seminar.upcoming':'.weekly-upcoming','seminar.past':'.weekly-history',
    'news.highlight':'.news-category-tabs .news-category-tab:first-child','news.lab':'.news-category-tabs .news-category-tab:nth-child(2)',
    'research.general':'#research-tab-general','research.leader':'#research-tab-leader','research.overview':'.research-topic-description','research.related':'.research-topic-subsection .research-topic-publications','research.selected':'.research-topic-detail > .research-topic-publications','research.other':'.research-topic-navigation',
    'under-review':'.paper-review-group','footer.contact':'footer','footer.related':'footer','navigation':'header.top','page-title':'#detail-title','page-group':'#detail-group'
   };
   if(Object.hasOwn(fixed,key))target=q(fixed[key]);
   else if(p[0]==='paper'&&/^\d+$/.test(p[1]))target=document.getElementById('paper-'+p[1]);
   else if(p[0]==='professor'){
    const index={education:1,career:2,awards:3,interests:4,stats:5,personal:6}[p[1]];
    if(index)target=document.getElementById('professor-section-'+index);
   }else if(p[0]==='facilities'&&p[1]==='category'&&/^\d+$/.test(p[2]))target=document.getElementById('facility-category-'+(Number(p[2])+1));
   else if(p[0]==='introduction'&&p[1]==='section'&&/^\d+$/.test(p[2])){
    target=all('.intro-editorial-chapter')[Number(p[2])];if(p[3]==='card'&&/^\d+$/.test(p[4]))target=all('.intro-application',target)[Number(p[4])];
   }else if(p[0]==='research'&&p[2]==='topic'&&p[4]!=='list'){
    target=p[4]==='sub'?all('.research-topic-subsection').find(n=>n.dataset.visualSub===p[5]):q('.research-topic-detail');
   }
  }
  if(!target||target.closest('[hidden]')){label.textContent='저장 전 미리보기 · 공개되지 않음 · 해당 항목은 현재 공개 표시 조건에 포함되지 않습니다. 신규 번호는 임시입니다.';return}
  // Gallery uses its native open handler so lazy photos and alignment both work.
  if(target.matches('details.album-card')){
   if(!target.open)q('summary',target)?.click();
   target.dataset.previewLocated='true';return;
  }
  for(let n=target;n;n=n.parentElement)if(n.tagName==='DETAILS')n.open=true;
  const disclosure=q(':scope > details.section-accordion',target);if(disclosure)disclosure.open=true;
  target.dataset.previewLocated='true';
  // Wait for the current frame's layout, then account for the fixed site header.
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   const header=q('header.top'),offset=header&&['fixed','sticky'].includes(getComputedStyle(header).position)?header.getBoundingClientRect().height:0;
   window.scrollTo({top:Math.max(0,window.scrollY+target.getBoundingClientRect().top-offset-18),behavior:'instant'});
  }));
 };

})();
/* ANML21 public data loader: read only the published site's own files.
   Never combine unpublished main-branch data with deployed assets. */
(()=>{
 const requests=new Map();
 window.ANMLReadPublishedJSON=path=>{
  if(!/^(?:data\/[a-z-]+\.json|scholar-metrics\.json)$/.test(path))return Promise.reject(Error('Invalid public data path'));
  if(window.ANMLDraftPreview&&path.startsWith('data/'))return window.ANMLDraftPreviewReady.then(files=>{if(!Object.hasOwn(files,path))throw Error('Preview file not available');return files[path]});
  if(requests.has(path))return requests.get(path);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
  const request=fetch(path,{cache:'no-cache',credentials:'omit',signal:controller.signal}).then(r=>{
   if(!r.ok)throw Error('Unable to load '+path+' (HTTP '+r.status+')');
   return r.text().then(content=>path.startsWith('data/')?validateANMLData(path,content):JSON.parse(content));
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
  img.src=window.ANMLPreviewAsset(path);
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
  try{if(!window.ANMLDraftPreview)localStorage.setItem('anml21-font-px-v1',JSON.stringify(values))}catch(e){}
 });
 // Warm only the common first-screen faces. The Korean variable font covers all weights.
 window.ANMLLatinFontsReady=document.fonts?Promise.allSettled([400,500,550,600,650,700,750,800].map(weight=>document.fonts.load(weight+' 16px "Manrope Refined"','Aa0123'))):Promise.resolve();
 const koreanFontsReady=document.fonts&&document.documentElement.lang==='ko'
  ?document.fonts.load('400 16px "Pretendard Variable"','논허특국문가') // one representative glyph per preloaded subset 86–91
  :Promise.resolve();
 // Start in parallel with data loading; never wait for every font or hide painted content.
 // The deadline also releases the page when fonts fail or a network request stalls.
 window.ANMLInitialFontsReady=new Promise(resolve=>{
  const timer=setTimeout(resolve,350);
  Promise.allSettled([window.ANMLLatinFontsReady,koreanFontsReady]).then(()=>{clearTimeout(timer);resolve()});
 });
 window.ANMLBrandReady=settings.then(config=>config.logos||{});
 window.ANMLBrandReady.then(logos=>document.querySelectorAll('img[data-brand-logo]').forEach(img=>window.ANMLApplyBrandLogo(img,logos)));
})();
(()=>{const files={"publications":"data/papers.json","patent":"data/patents.json","international":"data/international-conferences.json","local":"data/local-conferences.json","book":"data/books.json","members":"data/members.json","professor":"data/professor.json","news":"data/news.json","gallery":"data/gallery.json","seminars":"data/seminars.json"};
const isHome=document.currentScript?.dataset.page==='home';const view=(window.ANMLRouteParams?window.ANMLRouteParams():new URLSearchParams(location.search)).get('view')||'introduction';const pageKeys={'leader-paper':['publications'],'leader-patent':['patent'],'paper':['publications'],'patent':['patent'],'international-conference':['international'],'local-conference':['local'],'book':['book'],'professor':['professor','publications','patent','international','local'],'news':['news'],'gallery':['gallery'],'seminar':['seminars'],'lecture':['professor'],'introduction':['professor'],'research':['professor'],'facilities':['professor'],'research-professor':['members'],'postdoc':['members'],'student':['members'],'researcher':['members'],'alumni':['members']};const keys=isHome?['publications','news']:(pageKeys[view]||[]);const records={};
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
const layoutReady=!isHome&&view==='research'?[]:[window.ANMLTypographyReady];
const dataErrors=new Set();
const dataReady=keys.map(async k=>{
 const value=k==='publications'?await loadPublications():await readPublicData(k);
 if(['members','professor'].includes(k)?!value||typeof value!=='object'||Array.isArray(value):!Array.isArray(value))throw Error('Invalid data: '+files[k]);
 records[k]=value;
}).map((request,i)=>request.catch(error=>{
 dataErrors.add(keys[i]);
 // Home panels and PI statistics are optional; other pages retain their existing error path.
 if(!isHome&&(view!=='professor'||keys[i]==='professor'))throw error;
}));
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
function professorMetrics(){return records.professor.stats.map(r=>{const source=r.key==='paper'?'publications':r.key;if(dataErrors.has(source))return {...r,value:'—',sub:'Unable to load · open list to retry',subko:'불러오지 못함 · 목록에서 다시 확인',unavailable:true};if(r.key==='paper')return {...r,value:String(records.publications.filter(p=>p.status==='published').length)};const entries=records[r.key];if(!Array.isArray(entries))return r;const count=entries.length;if(r.key==='international'||r.key==='local'){const invited=entries.filter(p=>p.invited===true).length;return {...r,value:String(count),sub:invited+' invited talks',subko:'초청 발표 '+invited+'건'}}return {...r,value:String(count)}})}
window.ANMLContent={dataErrors,professorMetrics,render,renderTitle,loadPublications,formatArchiveDate,formatArchiveRange,paperDate,conferenceDate,bookDetails,publications:records.publications,members:records.members,news:records.news,professor:records.professor,patent:records.patent,international:records.international,local:records.local,book:records.book,gallery:records.gallery,seminars:records.seminars};
return window.ANMLContent});})();


/* Shared bilingual classification labels. Stable routes and record data are unaffected. */
(()=>{
 const defaults={"introduction":{"en":"Introduction","ko":"연구실 소개"},"research":{"en":"Research Fields","ko":"연구 분야"},"members":{"en":"Members","ko":"구성원"},"facilities":{"en":"Facilities","ko":"연구 시설"},"publication":{"en":"Publication","ko":"연구 실적"},"lecture":{"en":"Teaching","ko":"강의"},"board":{"en":"Board","ko":"게시판"},"professor":{"en":"Professor","ko":"교수"},"research-professor":{"en":"Research Professor","ko":"연구교수"},"postdoc":{"en":"Postdoc","ko":"박사후연구원"},"student":{"en":"Student","ko":"학생"},"researcher":{"en":"Researcher","ko":"연구원"},"alumni":{"en":"Alumni","ko":"졸업생"},"paper":{"en":"Paper","ko":"논문"},"patent":{"en":"Patent","ko":"특허"},"international-conference":{"en":"International Conference","ko":"국제 학회"},"local-conference":{"en":"Local Conference","ko":"국내 학회"},"book":{"en":"Book","ko":"저서"},"outcomes":{"en":"Leader Project Outcomes","ko":"리더과제성과"},"leader-paper":{"en":"Paper","ko":"논문"},"leader-patent":{"en":"Patent","ko":"특허"},"under-review":{"en":"Under Review","ko":"심사 중"},"news":{"en":"News","ko":"공지 및 소식"},"gallery":{"en":"Gallery","ko":"갤러리"},"seminar":{"en":"Seminar Schedule","ko":"세미나 일정"},"news.highlight":{"en":"Highlights","ko":"주요 소식"},"news.lab":{"en":"Lab News","ko":"연구실 소식"},"seminar.next":{"en":"NEXT SEMINAR","ko":"다음 세미나"},"seminar.research":{"en":"Research Presentations","ko":"연구발표"},"seminar.journal":{"en":"Journal Review","ko":"논문소개 발표"},"seminar.upcoming":{"en":"Upcoming Schedule","ko":"예정된 일정"},"seminar.past":{"en":"Past Seminars · Last 4 Months","ko":"지난 일정 · 최근 4개월"},"research.leader":{"en":"Leader Research Program","ko":"리더연구과제"},"research.general":{"en":"Laboratory Research","ko":"연구실 연구 분야"},"research.framework":{"en":"Research Framework","ko":"연구 체계"},"research.frameworkTitle":{"en":"Materials Design, Applications & Mechanistic Understanding","ko":"소재 설계·응용·메커니즘 규명"},"research.frameworkDesign":{"en":"MATERIALS DESIGN","ko":"소재 설계"},"research.frameworkAnalysis":{"en":"MECHANISTIC UNDERSTANDING","ko":"메커니즘 규명"},"research.leaderThemes":{"en":"Research Themes","ko":"주요 연구 주제"},"research.areas":{"en":"Research Areas","ko":"주요 연구 분야"},"research.overview":{"en":"Research Overview","ko":"연구 소개"},"research.related":{"en":"Related Publications","ko":"관련 논문"},"research.selected":{"en":"Selected Publications","ko":"대표 논문"},"research.other":{"en":"Other Research Areas","ko":"다른 연구 분야"},"pi.education":{"en":"Education","ko":"학력"},"pi.career":{"en":"Professional and Academic Careers","ko":"주요 경력"},"pi.awards":{"en":"Honors and Awards","ko":"수상 및 영예"},"pi.interests":{"en":"Research Interests","ko":"연구 관심 분야"},"pi.publications":{"en":"Publications","ko":"연구 실적"},"pi.personal":{"en":"Nonacademic Topics of Interest","ko":"기타 관심사"},"lecture.undergraduate":{"en":"Undergraduate Courses","ko":"학부 강의"},"lecture.graduate":{"en":"Graduate Courses","ko":"대학원 강의"},"lecture.spring":{"en":"Spring Semester","ko":"1학기"},"lecture.fall":{"en":"Fall Semester","ko":"2학기"},"home.researchKicker":{"en":"01 / RESEARCH","ko":"01 / 연구단 및 연구 분야"},"home.research":{"en":"Research Areas","ko":"연구 분야"},"home.featureKicker":{"en":"02 / SELECTED RESEARCH","ko":"02 / 대표 연구"},"home.feature":{"en":"Research Highlights","ko":"대표 연구 성과"},"home.newsKicker":{"en":"03 / UPDATES","ko":"03 / 소식"},"home.news":{"en":"Latest News","ko":"연구실 소식"},"home.paperKicker":{"en":"04 / PUBLICATIONS","ko":"04 / 논문"},"home.paper":{"en":"Recent Publications","ko":"최근 논문"},"home.impactKicker":{"en":"RESEARCH IMPACT","ko":"연구 실적"},"home.impact":{"en":"Research in Numbers","ko":"연구 실적"},"home.peopleKicker":{"en":"05 / OUR PEOPLE","ko":"05 / 구성원"},"home.people":{"en":"Our People","ko":"연구실 구성원"},"home.programLink":{"en":"Explore the research program →","ko":"리더연구과제 소개 →"},"footer.contact":{"en":"Contact","ko":"연락처"},"footer.related":{"en":"Related Links","ko":"관련 사이트"}};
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
  const q=(window.ANMLRouteParams?window.ANMLRouteParams():new URLSearchParams(location.search));if(q.get('view')!=='research')return;
  const tab=q.get('tab')||(location.hash.startsWith('#leader-field-')?'leader':'general'),topic=q.get('topic')||'';
  document.querySelectorAll('#submenu-research a,.research-topic-sidebar a').forEach(a=>{const p=new URL(a.href,location.href).searchParams;if(p.get('tab')===tab&&(p.get('topic')||'')===topic)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
 }
 function apply(){
  if(!ready)return;
  const q=(window.ANMLRouteParams?window.ANMLRouteParams():new URLSearchParams(location.search)),ctx=window.ANMLPageContext,view=ctx?.key||q.get('view')||'introduction';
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
