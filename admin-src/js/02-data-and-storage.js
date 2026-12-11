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
