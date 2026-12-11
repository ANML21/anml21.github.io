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
module.exports=validateANMLData;
module.exports.introducedReferenceIssues=introducedReferenceIssues;
if(require.main===module){
 const fs=require('node:fs'),assert=require('node:assert/strict');
 const read=file=>fs.readFileSync(file,'utf8');
 const source=read(__filename).match(/\/\* BEGIN GENERATED ANML DATA CONTRACT \*\/[\s\S]*?\/\* END GENERATED ANML DATA CONTRACT \*\//)[0];
 const admin=read('admin-code/admin-app.js'),worker=read('auth-worker.js'),publicSite=read('site-content.js');
 for(const [name,html] of [['admin.html',admin],['auth-worker.js',worker],['site-content.js',publicSite]]){
  assert.ok(html.includes(source),'Validation contract mismatch: '+name);
 }
 // Read static declarations without executing browser, Worker or backup code.
 function declaration(text,pattern,label){
  const match=text.match(pattern);
  assert.ok(match,'Missing editable data list: '+label);
  return match[1];
 }
 const setLiteral=/const DATA_PATHS\s*=\s*new Set\s*\(\s*\[([^\]]*)\]\s*\)/;
 function strings(items,label){
  const values=items.split(',').map(item=>item.trim());
  if(values.at(-1)==='')values.pop();
  return values.map(item=>{
   assert.match(item,/^(['"])[\w./-]+\1$/u,'Invalid path literal in '+label);
   return item.slice(1,-1);
  });
 }
 const paths=strings(declaration(source,setLiteral,'validation contract'),'validation contract');
 function samePaths(label,actual){
  const allowed=new Set(paths),found=new Set(actual);
  const missing=[...allowed].filter(path=>!found.has(path));
  const unexpected=[...found].filter(path=>!allowed.has(path));
  const duplicates=[...new Set(actual.filter((path,i)=>actual.indexOf(path)!==i))];
  assert.ok(!(missing.length||unexpected.length||duplicates.length),
   label+' editable data list mismatch · missing: '+missing.join(', ')+' · unexpected: '+unexpected.join(', ')+' · duplicate: '+duplicates.join(', '));
 }
 function fileMap(text,pattern,label){
  const json=declaration(text,pattern,label);
  const map=JSON.parse(json);
  assert.equal(Object.keys(map).length,[...json.matchAll(/"[^"]+"\s*:/g)].length,label+' duplicate logical data key');
  samePaths(label,Object.values(map));
  return map;
 }
 samePaths('validation contract',paths);
 samePaths('data/ JSON files',fs.readdirSync('data',{withFileTypes:true})
  .filter(entry=>entry.isFile()&&entry.name.endsWith('.json')).map(entry=>'data/'+entry.name));
 const adminFiles=fileMap(admin,/^const dataFiles\s*=\s*(\{[^{}]*\})/m,'admin loader');
 const publicFiles=fileMap(publicSite,/\(\(\)\s*=>\s*\{\s*const files\s*=\s*(\{[^{}]*\})/,'public loader');
 assert.deepEqual(publicFiles,adminFiles,'Public and admin logical data keys map to different files');
 samePaths('public draft preview',strings(declaration(publicSite,/const expected\s*=\s*\[([^\]]*)\]/,'public draft preview'),'public draft preview'));
 samePaths('Worker allowlist',strings(declaration(worker,new RegExp('^'+setLiteral.source,'m'),'Worker allowlist'),'Worker allowlist'));
 const backup=read('scripts/verify-backup.py');
 samePaths('backup verifier',strings(declaration(backup,/^DATA_FILES\s*=\s*\(([^)]*)\)/m,'backup verifier'),'backup verifier')
  .map(name=>'data/'+name+'.json'));
 const records=new Map(paths.map(path=>[path,validateANMLData(path,read(path))]));
 const referenceSource=read(__filename).match(/\/\* BEGIN GENERATED ANML REFERENCE CONTRACT \*\/[\s\S]*?\/\* END GENERATED ANML REFERENCE CONTRACT \*\//)[0];
 for(const [name,html] of [['admin.html',admin],['auth-worker.js',worker]])assert(html.includes(referenceSource),'Reference contract mismatch: '+name);
 const reject=(path,mutate)=>{const data=structuredClone(records.get(path));mutate(data);assert.throws(()=>validateANMLData(path,JSON.stringify(data)))};
 reject("data/papers.json",d=>d.push({...d[0]}));
 reject("data/news.json",d=>d[0].date='2026-02-30');
 reject("data/gallery.json",d=>d[0].images=['../unsafe.png']);
 reject("data/seminars.json",d=>d[0].date='2026-12-06');
 reject("data/international-conferences.json",d=>d[0].type='invalid');
 reject("data/papers.json",d=>d[0].url='javascript:alert(1)');
 reject("data/professor.json",d=>d.sitePages.facilities.categories[0].ids.push(d.sitePages.facilities.categories[0].ids[0]));
 reject("data/professor.json",d=>d.sitePages.research.fields[0].overviewImg='../unsafe.png');
 const manualMetrics={source:'OpenAlex',citations:15730,h_index:65,i10_index:253,updated_at:'2026-12-11'};
 const manualPI=structuredClone(records.get('data/professor.json'));manualPI.citationMetrics={mode:'manual',manual:manualMetrics};validateANMLData('data/professor.json',JSON.stringify(manualPI));
 for(const patch of [{source:'unknown'},{citations:-1},{h_index:500},{i10_index:1},{updated_at:'2026-02-30'}])reject('data/professor.json',d=>d.citationMetrics={mode:'manual',manual:{...manualMetrics,...patch}});
 reject('data/professor.json',d=>d.citationMetrics={mode:'manual'});
 const piSource=admin.match(/\/\* BEGIN PI SUMMARY MODEL \*\/[\s\S]*?\/\* END PI SUMMARY MODEL \*\//)[0];
 assert.ok(read('public-section-render.js').includes(piSource),'PI summary model mismatch');
 const {validatePISummary}=new Function(piSource+'\nreturn {validatePISummary}')();
 const pi=records.get('data/professor.json');validatePISummary(pi);
 for(const mutate of [d=>d.piSummary.pop(),d=>d.piSummary[0].titleKo='',d=>d.piSummary[0].items.push('nonexistent'),d=>d.cv.career[0].piId=d.cv.education[0].piId]){const d=structuredClone(pi);mutate(d);assert.throws(()=>validatePISummary(d))}
 const legacyPI=structuredClone(pi);delete legacyPI.piSummary;for(const r of [...legacyPI.cv.education,...legacyPI.cv.career,...legacyPI.cv.awards,...legacyPI.personal])delete r.piId;validatePISummary(legacyPI);
 const checkOverviewFiles=v=>{
  if(!v||typeof v!=='object')return;
  for(const [k,x] of Object.entries(v)){
   if(k==='overviewImg'&&x)assert.ok(fs.existsSync(x),'Missing research overview image: '+x);
   else checkOverviewFiles(x);
  }
 };
 checkOverviewFiles(records.get("data/professor.json"));
 const missing=new Set();
 function walk(v){if(typeof v==='string'&&/^covers\/[A-Za-z0-9_.-]+\.(?:jpg|jpeg|png|webp)$/i.test(v)&&!fs.existsSync(v))missing.add(v);else if(v&&typeof v==='object')Object.values(v).forEach(walk)}
 for(const d of records.values())walk(d);
 if(missing.size)console.warn('Missing local image references (review): '+[...missing].slice(0,30).join(', '));
 console.log('Validated '+records.size+' data files; 8 rejection tests; editable data lists and embedded contracts match.');
}
