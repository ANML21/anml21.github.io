/* BEGIN GENERATED ANML DATA CONTRACT */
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
module.exports=validateANMLData;
if(require.main===module){
 const fs=require('node:fs'),assert=require('node:assert/strict');
 const read=file=>fs.readFileSync(file,'utf8');
 const source=read(__filename).match(/\/\* BEGIN GENERATED ANML DATA CONTRACT \*\/[\s\S]*?\/\* END GENERATED ANML DATA CONTRACT \*\//)[0];
 const admin=read('admin.html'),worker=read('auth-worker.js'),publicSite=read('site-content.js');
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
 const reject=(path,mutate)=>{const data=structuredClone(records.get(path));mutate(data);assert.throws(()=>validateANMLData(path,JSON.stringify(data)))};
 reject("data/papers.json",d=>d.push({...d[0]}));
 reject("data/news.json",d=>d[0].date='2026-02-30');
 reject("data/gallery.json",d=>d[0].images=['../unsafe.png']);
 reject("data/seminars.json",d=>d[0].date='2026-12-06');
 reject("data/international-conferences.json",d=>d[0].type='invalid');
 reject("data/papers.json",d=>d[0].url='javascript:alert(1)');
 reject("data/professor.json",d=>d.sitePages.facilities.categories[0].ids.push(d.sitePages.facilities.categories[0].ids[0]));
 reject("data/professor.json",d=>d.sitePages.research.fields[0].overviewImg='../unsafe.png');
 const piSource=admin.match(/\/\* BEGIN PI SUMMARY MODEL \*\/[\s\S]*?\/\* END PI SUMMARY MODEL \*\//)[0];
 assert.ok(read('section.html').includes(piSource),'PI summary model mismatch');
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
