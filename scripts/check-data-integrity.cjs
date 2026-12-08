const fs=require('node:fs'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const validate=require('./validate-data.cjs'),{introducedReferenceIssues}=validate;
const worker=fs.readFileSync('auth-worker.js','utf8');
const source=worker+'\nlet fetch;\nexport function bind(mockApi,mockFetch){fetch=mockFetch;apiJSON=mockApi;installationToken=async()=> "fixture"}\nexport {saveContent,maintenanceRestore,publishPreparedWrite};';
const paths={professor:'data/professor.json',publications:'data/papers.json',news:'data/news.json',gallery:'data/gallery.json',members:'data/members.json',seminars:'data/seminars.json'};
const initial=Object.fromEntries(Object.entries(paths).map(([k,p])=>[k,JSON.parse(fs.readFileSync(p,'utf8'))]));
const head='a'.repeat(40),old='b'.repeat(40),treeSHA='c'.repeat(40),newSHA='d'.repeat(40);
const env={SESSION_SECRET:'fixture-only-prepared-write-session-key'},user={id:123,login:'fixture',role:'owner'};
const body=(data)=>new Request('https://fixture.invalid',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
const changes=(...entries)=>entries.map(([k,value])=>({path:paths[k],content:JSON.stringify(value)}));
const payload=(files,base=head)=>body({head:base,files,images:[],message:'Fixture save'});
const restore=(k,value)=>body({head,source:old,path:paths[k],content:JSON.stringify(value),images:[],label:'Fixture restore'});
let fixtureId=0;
async function fixture(data=initial,opts={}){
 const instance=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64')+'#'+(++fixtureId));
 const writes=[],reads=[];
 const files=new Map(Object.entries(paths).map(([k,p])=>[p,JSON.stringify(data[k])]));
 const tree=[...files].map(([path,content])=>{const size=Buffer.byteLength(content);return {path,type:'blob',mode:'100644',size,sha:createHash('sha1').update('blob '+size+'\0').update(content).digest('hex')}});
 instance.bind(async(_token,path,method='GET',value)=>{
  if(method!=='GET'){
   writes.push({path,method,value});
   if(method==='PATCH'&&opts.prepared){
    assert.deepEqual(value,{sha:newSHA,force:false});
    opts.live=newSHA;
   }
   return {sha:newSHA};
  }
  if(path==='/compare/'+newSHA+'...'+old)return {merge_base_commit:{sha:opts.includesPreparedCommit?newSHA:head}};
  if(path==='/git/ref/heads/main')return {object:{sha:opts.live||head}};
  if(path==='/git/commits/'+head)return {tree:{sha:treeSHA}};
  if(path==='/git/trees/'+treeSHA+'?recursive=1')return {tree,truncated:!!opts.truncated};
  throw Error('Unexpected API read: '+path);
 },async(url)=>{
  const u=new URL(url);assert.equal(u.origin,'https://raw.githubusercontent.com');
  const prefix='/ANML21/anml21.github.io/'+head+'/';assert(u.pathname.startsWith(prefix),'Must read immutable base SHA');
  const path=u.pathname.slice(prefix.length);reads.push(path);assert(files.has(path));
  const content=files.get(path);return new Response(opts.corrupt===path?content+' ':content);
 });
 return {...instance,writes,reads};
}
async function rejectSave(data,files,pattern,opts={}){
 const f=await fixture(data,opts);await assert.rejects(f.saveContent(payload(files),env,user),pattern);assert.equal(f.writes.length,0);return f;
}
(async()=>{
 const selected=initial.professor.homepage.featured[0].num;
 const invalidPapers=structuredClone(initial.publications);invalidPapers.find(p=>p.num===selected).status='submitted';
 await rejectSave(initial,changes(['publications',invalidPapers]),/연결이 끊기는 변경/);
 const missingPaper=structuredClone(initial.publications).filter(p=>p.num!==selected);
 await rejectSave(initial,changes(['publications',missingPaper]),/연결이 끊기는 변경/);
 const adjusted={...structuredClone(initial),publications:invalidPapers};
 for(const issue of introducedReferenceIssues(initial,adjusted))issue.detach();
 const good=await fixture();
 assert.equal((await good.saveContent(payload(changes(['publications',adjusted.publications],['professor',adjusted.professor])),env,user)).status,200);
 assert.equal(good.writes.length,3);assert.equal(good.reads.length,6);
 const badPI=structuredClone(initial.professor);badPI.piSummary[0].items.push('missing-pi-id');
 await rejectSave(initial,changes(['professor',badPI]),/PI 요약/);
 const badResearch=structuredClone(initial.professor);badResearch.sitePages.research.fields[0].detailSections[0].paperNums=[9999999];
 await rejectSave(initial,changes(['professor',badResearch]),/관련 논문 #9999999/);
 const badNews=structuredClone(initial.professor);badNews.homepage.news={...badNews.homepage.news,mode:'pinned',ids:['missing-news-fixture']};
 await rejectSave(initial,changes(['professor',badNews]),/공지 및 소식/);
 const badGallery=structuredClone(initial.professor);badGallery.homepage.gallery.photos[0].albumId='missing-album-fixture';
 await rejectSave(initial,changes(['professor',badGallery]),/갤러리/);
 // Create a future seminar from an actual active member; removing the member
 // without removing the assignment is a new reference failure.
 const seminarBase=structuredClone(initial),future=new Date('2099-01-01T00:00:00Z');future.setUTCDate(future.getUTCDate()+(8-future.getUTCDay())%7);
 const group=Object.keys(seminarBase.members).find(k=>k!=='alumni'&&seminarBase.members[k].length);
 const member=seminarBase.members[group][0];
 const date=future.toISOString().slice(0,10),slot={ko:member.ko,en:member.en};
 seminarBase.seminars.push({id:'future-fixture',date,status:'scheduled',research1:slot,research2:'',journal:''});
 const changedMembers=structuredClone(seminarBase.members);changedMembers[group].shift();
 await rejectSave(seminarBase,changes(['members',changedMembers]),/세미나 일정/);
 const duplicates=structuredClone(seminarBase.seminars);duplicates.at(-1).journal=slot;
 await rejectSave(seminarBase,changes(['seminars',duplicates]),/동일 발표자 중복/);
 const f=await fixture();await assert.rejects(f.maintenanceRestore(restore('publications',invalidPapers),env,user),/연결이 끊기는 변경/);assert.equal(f.writes.length,0);
 const restored=await fixture();assert.equal((await restored.maintenanceRestore(restore('professor',{...initial.professor,tel:'Fixture'}),env,user)).status,200);assert.equal(restored.writes.length,3);
 // A pre-existing broken relation is not silently repaired or used to block unrelated changes.
 const legacy=structuredClone(initial);legacy.professor.homepage.news={...legacy.professor.homepage.news,mode:'pinned',ids:['legacy-missing-fixture']};
 const legacyFixture=await fixture(legacy);
 const nextNews=structuredClone(legacy.news);nextNews[0].title+=' fixture';
 assert.equal((await legacyFixture.saveContent(payload(changes(['news',nextNews])),env,user)).status,200);
 assert.equal(legacyFixture.writes.length,3);
 await rejectSave(initial,changes(['news',initial.news]),/크기 불일치/,{corrupt:paths.news});
 await rejectSave(initial,changes(['news',initial.news]),/저장소 목록/,{truncated:true});
 const stagedState={prepared:true},staged=await fixture(initial,stagedState);
 const {sha,ticket}=await (await staged.saveContent(payload(changes(['news',initial.news])),env,user,true)).json();
 assert.equal(sha,newSHA);
 assert.equal(stagedState.live,undefined,'Preparing a commit must leave the public ref unchanged');
 assert.deepEqual(staged.writes.map(w=>w.method),['POST','POST']);
 assert.equal((await (await staged.publishPreparedWrite(body({ticket}),env,user)).json()).sha,sha);
 assert.equal(stagedState.live,newSHA);
 assert.equal((await (await staged.publishPreparedWrite(body({ticket}),env,user)).json()).sha,sha);
 assert.equal(staged.writes.filter(w=>w.method==='PATCH').length,1,'Repeating a publication must reuse the same commit');
 stagedState.live=old;stagedState.includesPreparedCommit=true;
 assert.equal((await (await staged.publishPreparedWrite(body({ticket}),env,user)).json()).sha,sha);
 stagedState.includesPreparedCommit=false;
 await assert.rejects(staged.publishPreparedWrite(body({ticket}),env,user),/다른 변경이 먼저/);
 assert.equal(staged.writes.filter(w=>w.method==='PATCH').length,1);
 const stagedRestore=await fixture(initial,{prepared:true});
 const prev=await (await stagedRestore.maintenanceRestore(restore('professor',{...initial.professor,tel:'Fixture staged restore'}),env,user,true)).json();
 assert.equal(prev.previous,head);
 assert.equal(stagedRestore.writes.filter(w=>w.method==='PATCH').length,0);
 await assert.rejects(stagedRestore.publishPreparedWrite(body({ticket:prev.ticket}),env,{...user,role:'editor'}),/유효한 저장 확인 정보/);
 assert.deepEqual(await (await stagedRestore.publishPreparedWrite(body({ticket:prev.ticket}),env,user)).json(),{sha:newSHA,previous:head});
 console.log('Prepared writes: no change before publication, repeat without another ref update, subsequent commit recognition, and stale base rejection passed.');
 const stale=await fixture(initial,{live:old});await assert.rejects(stale.saveContent(payload(changes(['news',initial.news])),env,user),/다른 관리자/);assert.equal(stale.writes.length,0);assert.equal(stale.reads.length,0);
 console.log('Integrity: authoritative save/restore, atomic detach, PI structure, research/news/gallery/seminar relations, legacy compatibility, verified base and stale HEAD passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
