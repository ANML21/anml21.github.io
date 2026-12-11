const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm'),cp=require('node:child_process'),os=require('node:os'),path=require('node:path');
const read=p=>fs.readFileSync(p,'utf8');
// The Worker serves the admin with immutable release assets.
const {build}=require('./build-admin.cjs');
const featuredBlock=/\/\* BEGIN FEATURED PUBLICATION METADATA \*\/[\s\S]*?\/\* END FEATURED PUBLICATION METADATA \*\//g;
function featuredMetadataSource(html){
 const blocks=[...html.matchAll(featuredBlock)];
 assert.equal(blocks.length,1,'Expected one featured publication metadata block');
 return blocks[0][0];
}
const canonicalFeatured=featuredMetadataSource(read('public-home-render.js'));
const adminHTML=read('admin.html'),featuredFile='admin-src/js/12-homepage.js';
if(process.argv.includes('--sync-featured-metadata')){
 const source=read(featuredFile);featuredMetadataSource(source);
 fs.writeFileSync(featuredFile,source.replace(featuredBlock,()=>canonicalFeatured));
 build(true);
}
build();
assert.equal(featuredMetadataSource(read('admin-code/admin-app.js')),canonicalFeatured,
 'Run node scripts/check-site.cjs --sync-featured-metadata after editing the formatter in public-home-render.js');
const featuredMetadata=new vm.Script(canonicalFeatured+'\nfeaturedPublicationMetadata').runInNewContext();
const samplePublication={journal:' Journal ',impact:12.3,date:'2021/04/06',year:2020};
const checkFeatured=(paper,options,journalLine,date)=>{
 const result=featuredMetadata(paper,options);
 assert.equal(result.journalLine,journalLine);
 assert.equal(result.date,date);
};
checkFeatured(samplePublication,undefined,'Journal (IF=12.3)','2021.04.06');
checkFeatured(samplePublication,{journal:false,dateYearOnly:true},'IF=12.3','2021');
checkFeatured(samplePublication,{impact:false,date:false,dateYearOnly:true},'Journal','');
checkFeatured({dateLabel:'Online Apr 2022',year:2020},{dateYearOnly:true},'','2022');
checkFeatured({dateLabel:'In press',year:2020},{dateYearOnly:true},'','2020');
checkFeatured({year:2020},undefined,'','2020');
checkFeatured({},undefined,'','');
for(const p of ['site-content.js','seo.js','editor-navigation.js','back-to-top.js'])new vm.Script(read(p),{filename:p});
for(const p of ['index.html','section.html','admin.html']){
 const html=read(p),ids=new Set();
 // Check scripts as scripts, not function bodies, and confirm local scripts exist.
 for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
  const attrs=m[1],src=attrs.match(/\bsrc=["']([^"']+)["']/i)?.[1];
  if(src&&!/^https?:\/\//i.test(src))assert(fs.existsSync(src.split('?')[0].replace(/^\//,'')),p+' missing script '+src);
  if(!src&&!/\btype=["'](?:application\/ld\+json|module)["']/i.test(attrs)&&m[2].trim())new vm.Script(m[2],{filename:p});
 }
 // Inspect only the static markup outside scripts/styles.
 const markup=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'');
 for(const m of markup.matchAll(/<[\w-]+\b[^>]*\sid=["']([^"']+)["']/g)){assert(!ids.has(m[1]),p+' duplicate static id '+m[1]);ids.add(m[1])}
}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'anml-check-'));
try{const file=path.join(dir,'worker.mjs');fs.writeFileSync(file,read('auth-worker.js'));cp.execFileSync(process.execPath,['--check',file],{stdio:'inherit'})}finally{fs.rmSync(dir,{recursive:true,force:true})}
// Retain source-level assertions after moving page code into external assets.
function publicSources(file){
 const html=read(file),assets=[...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="(public-[\w-]+\.(?:js|css))\?v=\d+"[^>]*>/g)].map(m=>m[1]);
 for(const asset of assets)if(asset.endsWith('.js'))new vm.Script(read(asset),{filename:asset});
 assert.equal(new Set(assets).size,assets.length,file+' duplicate public asset');
 return html+'\n'+assets.map(read).join('\n');
}
const home=publicSources('index.html'),section=publicSources('section.html'),admin=adminHTML+'\n'+read('admin-code/admin-app.js'),worker=read('auth-worker.js'),shared=read('site-content.js');
// The admin filters by semester. Public schedule sections use date ranges.
const termSource=admin.match(/^function termOf\(date\)\{.*\}$/m)?.[0];
assert.ok(termSource,'Missing admin seminar semester classifier');
const termOf=new vm.Script(termSource+'\ntermOf').runInNewContext();
for(const [date,term] of [
 ['2025-12-31','2025-fall'],['2026-01-01','2025-fall'],
 ['2024-02-29','2023-fall'],['2026-02-28','2025-fall'],['2026-03-01','2026-spring'],
 ['2026-08-31','2026-spring'],['2026-09-01','2026-fall'],
])assert.equal(termOf(date),term,'Incorrect seminar semester for '+date);
const source=(s,name)=>s.match(new RegExp('src="'+name.replace('.','\\.')+'\\?v=(\\d+)"'))?.[1];
for(const name of ['site-content.js','seo.js'])assert(source(home,name)&&source(home,name)===source(section,name),'Public script version mismatch: '+name);
for(const s of [home,section]){assert(s.includes('class="skip-link"'));assert(s.includes('id="nav-links"'));assert(s.includes('data-language="ko"'));assert(!s.includes('raw.githubusercontent.com/ANML21/anml21.github.io/main/'))}
assert(shared.includes('ANMLReadPublishedJSON'));assert(shared.includes('focusables()'));assert(section.includes('history.pushState'));
assert(admin.includes("gh('/data-manifest'"));
assert(!/splitCanActivate|activateSplit|latest\.legacy|latest\.canActivate|legacyRecords|gh\('\/git\/(?:blobs|trees|refs)/.test(admin),'Obsolete storage/write paths must not return');
assert(admin.includes("workerVersion<25"),'Reject unsupported storage protocol');
assert(admin.includes("trackedDirectWrite('/save'"),'Writes must go through tracked Worker API');assert(worker.includes("endpoint==='/data-manifest'"));assert(worker.includes('scan.scanComplete'));assert(worker.includes('managedDeletionPath'));
const {webcrypto,createHash}=require('node:crypto');
const block=worker.match(/\/\* BEGIN ADMIN SCRIPT POLICY \*\/([\s\S]*?)\/\* END ADMIN SCRIPT POLICY \*\//)?.[1];
assert(block,'Missing admin CSP policy');
const {adminScriptBodies,adminScriptPolicy,prepareAdminDocument}=new Function('crypto','TextEncoder','btoa',block+'\nreturn {adminScriptBodies,adminScriptPolicy,prepareAdminDocument}')(webcrypto,TextEncoder,btoa);
(async()=>{
 const approvedSHA='a'.repeat(40),prefix='https://anml21-auth.mseanml21.workers.dev/admin-code/'+approvedSHA+'/';
 const scripts=adminScriptBodies(adminHTML,approvedSHA);
 assert.equal(scripts.length,0,'Admin runtime must be external');
 assert.equal([...adminHTML.matchAll(/<script src="\/admin-code\/(bootstrap|admin-app)\.js"><\/script>/g)].map(m=>m[1]).join(','),'bootstrap,admin-app');
 assert(adminHTML.includes('<link rel="stylesheet" href="/admin-code/admin.css">'));
 const policy=await adminScriptPolicy(adminHTML,approvedSHA);
 const directive=policy.split(';').find(s=>s.trim().startsWith('script-src ')).trim();
 assert.equal(directive,'script-src '+prefix);
 await assert.rejects(prepareAdminDocument(adminHTML));
 const delivered=await prepareAdminDocument(adminHTML,approvedSHA);
 for(const asset of ['bootstrap.js','admin-app.js','admin.css'])assert(delivered.body.includes('/admin-code/'+approvedSHA+'/'+asset));
 assert(policy.includes("script-src-attr 'none'"));
 assert(policy.includes("img-src 'self' data: blob: https://yssmc.yonsei.ac.kr;"));
 assert(admin.includes("img-src 'self' data: blob: https://yssmc.yonsei.ac.kr;"));
 assert(!policy.includes("img-src 'self' data: blob: https:;"));
 assert(admin.includes("new URL(path).origin==='https://yssmc.yonsei.ac.kr'"));
 for(const page of [home,section])assert(page.includes('open.keyboard-navigation>*{transition:none;transform:none;opacity:1}'));
 assert(shared.includes("if(nodes[next]!==menu)nav.classList.add('keyboard-navigation')"));
 assert(shared.includes("if(!isHome&&(view!=='professor'||keys[i]==='professor'))throw error"));
 assert(home.includes("(!newsFailed&&!notices.length)")&&home.includes("(!papersFailed&&!recent.length)"));
 // Exercise the actual loader with one unavailable dataset at a time.
 const loaderStart=shared.indexOf('(()=>{const files=');
 const loaderEnd=shared.indexOf('/* Shared bilingual classification labels.',loaderStart);
 const loader=shared.slice(loaderStart,loaderEnd);
 const profileFixture={stats:[{key:'paper'},{key:'local',value:'611'},{key:'patent',value:'113'}]};
 async function loadWithFailure(page,view,failed){
  const w={ANMLTypographyReady:Promise.resolve(),ANMLReadPublishedJSON:async path=>{
   if(path.includes(failed))throw Error('simulated request failure');
   if(path.includes('professor'))return profileFixture;
   if(path.includes('papers'))return [{num:1,status:'published'}];
   return [{date:'2026-12-05'}];
  }};
  new Function('window','document','location',loader)(w,{currentScript:{dataset:{page}}},{search:'?view='+view});
  return w.ANMLContentReady;
 }
 // The retired migration path must never attempt a legacy direct repository read.
 const readLatestSource=admin.slice(admin.indexOf('/* Cache immutable JSON source'),admin.indexOf('function install(latest)'));
 const validSHA='a'.repeat(40),dataFilesFixture={publications:'data/papers.json'};
 function storageFixture(version,marker){
  const calls=[],manifest={head:validSHA,files:{'content.js':{sha:validSHA},'data/papers.json':{sha:validSHA}}};
  const gh=async path=>{calls.push(path);if(path==='/data-manifest')return manifest;
   if(path==='/contents/content.js?ref='+validSHA)return {sha:validSHA,encoding:'base64',content:marker};
   if(path==='/contents/data/papers.json?ref='+validSHA)return {sha:validSHA,encoding:'base64',content:'[]'};
   throw Error('Unexpected storage read: '+path)};
  const read=new Function('fetch','gh','dataFiles','isCommitSHA','decode','validateData',
   "let workerVersion=0,isolatedPreviewOrigin='';const ISOLATED_PREVIEW_ORIGIN='https://anml21-preview.mseanml21.workers.dev',adminDraftAccount='fixture';\n"+readLatestSource+'\nreturn readLatest')(
   async()=>({ok:true,json:async()=>({version})}),gh,dataFilesFixture,v=>v===validSHA,v=>v,v=>v);
  return {read,calls};
 }
 const obsolete=storageFixture('anml-auth-v24-server-data-integrity','ANML_SPLIT_ACTIVE_V2');
 await assert.rejects(obsolete.read(),/v25/);assert.equal(obsolete.calls.length,0);
 const migration=storageFixture(require('./worker-version.cjs').expectedWorkerBuild(),'legacy fixture');
 await assert.rejects(migration.read(),/분리 데이터 저장소/);assert.equal(migration.calls.length,2);
 const modern=storageFixture(require('./worker-version.cjs').expectedWorkerBuild(),'ANML_SPLIT_ACTIVE_V2');
 assert.deepEqual((await modern.read()).data,{publications:[]});assert.equal(modern.calls.length,3);
 const homePaperFailure=await loadWithFailure('home','introduction','papers');
 assert(homePaperFailure.dataErrors.has('publications'));assert.equal(homePaperFailure.news.length,1);
 const homeNewsFailure=await loadWithFailure('home','introduction','news');
 assert(homeNewsFailure.dataErrors.has('news'));assert.equal(homeNewsFailure.publications.length,1);
 const piFailure=await loadWithFailure('section','professor','local-conferences');
 const metrics=piFailure.professorMetrics();
 assert.equal(metrics[0].value,'1');assert.equal(metrics[1].value,'—');assert(metrics[1].unavailable);assert.equal(metrics[2].value,'1');
 await assert.rejects(loadWithFailure('section','professor','professor'));

 assert(policy.includes("frame-ancestors 'none'"));
 assert(!directive.includes('unsafe-inline')&&!directive.includes('unsafe-eval'));
 assert.equal(await adminScriptPolicy(adminHTML.replace(/\n/g,'\r\n'),approvedSHA),policy);
 // Script count is deliberately not a security requirement.
 const added='<script>window.fixtureExtra=true;</script>';
 const withExtra=adminHTML.replace('</body>',added+'</body>');
 assert.equal(adminScriptBodies(withExtra,approvedSHA).length,scripts.length+1);
 assert((await adminScriptPolicy(withExtra,approvedSHA)).includes("'sha256-"+createHash('sha256').update('window.fixtureExtra=true;').digest('base64')+"'"));
 assert.equal(adminScriptBodies('<script>window.fixture=1;</script>').length,1);
 assert((await adminScriptPolicy('<html></html>')).includes("script-src 'none';"));
 const moduleHTML='<html><head><meta http-equiv="Content-Security-Policy" content="script-src \'unsafe-inline\'"><link rel="stylesheet" href="/admin-code/ui.css"></head><body><script type="module" src="/admin-code/core/main.mjs"></script></body></html>';
 const prepared=await prepareAdminDocument(moduleHTML,approvedSHA);
 assert(prepared.body.includes('/admin-code/'+approvedSHA+'/core/main.mjs'));
 assert(prepared.body.includes('/admin-code/'+approvedSHA+'/ui.css'));
 assert(!prepared.body.includes('http-equiv="Content-Security-Policy"'));
 assert(prepared.policy.includes('script-src '+prefix+';'));
 assert(prepared.policy.includes("style-src 'unsafe-inline' "+prefix+';'));
 assert(!prepared.policy.includes("script-src 'self'"));
 await assert.rejects(prepareAdminDocument(moduleHTML));
 for(const path of ['/admin-code/../evil.js','/admin-code/%2e%2e/evil.js','https://example.org/main.js','/content.js','/admin-code/data.json']){
  await assert.rejects(prepareAdminDocument('<script src="'+path+'"></script>',approvedSHA));
 }
 await assert.rejects(prepareAdminDocument('<script src="/admin-code/main.js" onload="alert(1)"></script>',approvedSHA));
 // Mutate the actual script tag, not the static fallback CSP's URL.
 const bootstrapTag='<script src="/admin-code/bootstrap.js"></script>';
 assert(adminHTML.includes(bootstrapTag),'Missing bootstrap script tag');
 const invalidAdmin=adminHTML.replace(bootstrapTag,'<script src="unknown.js"></script>');
 assert.throws(()=>adminScriptBodies(invalidAdmin,approvedSHA),/Unexpected external admin script/);
 assert.throws(()=>adminScriptBodies(adminHTML.replace('</body>','<img src=x onerror="alert(1)"></body>'),approvedSHA));
 // R03: both overview and detail files must survive restore, including conflicting names.
 const historySource=admin.slice(admin.indexOf('function historyImages('),admin.indexOf('function validateHistoryRestore('));
 const replaceStart=admin.indexOf('function replaceLegacyPaths(');
 const replaceSource=admin.slice(replaceStart,admin.indexOf('\n}',replaceStart)+2);
 const oldTree=[['covers/detail.webp','old1'],['covers/overview.webp','old2']];
 const liveTree=[['covers/overview.webp','new2']];
 const {historyImages,restoreHistoryImages}=new Function('gh','crypto',replaceSource+'\n'+historySource+'\nreturn {historyImages,restoreHistoryImages}')(async path=>path.endsWith('=old')?oldTree:liveTree,webcrypto);
 const research={img:'covers/detail.webp',overviewImg:'covers/overview.webp'};
 assert.equal(historyImages(research).size,2);
 const restored=await restoreHistoryImages({head:'now',sha:'old'},{},structuredClone(research));
 assert.equal(restored.images.length,2);
 assert.equal(restored.images[0].to,'covers/detail.webp');
 assert.match(restored.value.overviewImg,/^covers\/restored-[a-f0-9-]+\.webp$/);
 assert.equal(restored.images[1].to,restored.value.overviewImg);
 // R01: clone session metadata, fork binary snapshot, then edit and discard separately.
 const slotSource=admin.slice(admin.indexOf('function adminDraftSlotKey('),admin.indexOf('function openAdminDraftDB('));
 const removeSource=admin.slice(admin.indexOf('function removeAdminDraftImages('),admin.indexOf('const parkedAdminDrafts='));
 const records=new Map();
 function tab(storage){
  const sessionStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  const action=async(_mode,operation)=>operation({put:(v,k)=>records.set(k,structuredClone(v))});
  return new Function('crypto','sessionStorage','adminDraftDBAction',"const adminDraftAccount='test';\n"+slotSource+'\n'+removeSource+'\nreturn {adminDraftSlot,validAdminDraftSlot,forkAdminDraftRecord,removeAdminDraftImages,adminDraftKey}')(webcrypto,sessionStorage,action);
 }
 const storageA=new Map(),tabA=tab(storageA),slotA=tabA.adminDraftSlot(true);
 const pointer={version:2,account:'test',slot:slotA,time:Date.now()};
 const record={json:'first',images:Array.from({length:22},()=>new Blob(['image'],{type:'image/webp'})),time:pointer.time};
 records.set(slotA,record);storageA.set(tabA.adminDraftKey(),JSON.stringify(pointer));
 const storageB=new Map(storageA),tabB=tab(storageB);
 assert(tabB.validAdminDraftSlot(slotA,'test'));assert(!tabB.validAdminDraftSlot(slotA,'other'));
 await tabB.forkAdminDraftRecord(pointer,record);
 const slotB=JSON.parse(storageB.get(tabB.adminDraftKey())).slot;
 assert.notEqual(slotA,slotB);assert.equal(records.get(slotB).images.length,22);
 records.set(tabB.adminDraftSlot(true),{...record,json:'second'});
 assert.equal(records.get(slotA).json,'first');
 tabB.removeAdminDraftImages('test');
 assert.equal(records.get(slotA).json,'first');
 const reload=tab(new Map(storageA));await reload.forkAdminDraftRecord(pointer,records.get(slotA));
 assert.equal(records.get(reload.adminDraftSlot()).images.length,22);
 console.log('Public/admin syntax, assets, shared versions, CSP hash, draft isolation and overview restore tests passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
