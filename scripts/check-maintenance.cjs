const fs=require('node:fs'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');

// Load the complete Worker as an ES module. Bind the isolated fixtures only
// inside the imported test copy so real network requests are never used.
const worker=fs.readFileSync('auth-worker.js','utf8');
const moduleSource=`${worker}
let fetch;
export function bindMaintenanceFixture(mockApi,mockFetch){
 fetch=mockFetch;
 apiJSON=mockApi;
 installationToken=async()=> 'fixture';
}
export {maintenanceScan,maintenanceDelete,openScanProof,seal};
`;
const moduleURL='data:text/javascript;base64,'+Buffer.from(moduleSource).toString('base64');
let instanceId=0;
const head='a'.repeat(40),treeSHA='b'.repeat(40),nextHead='c'.repeat(40);
const used='covers/gallery-11111111-1111-4111-8111-111111111111.webp';
const unused='covers/gallery-22222222-2222-4222-8222-222222222222.webp';
const legacy='covers/gallery-33333333-3333-4333-8333-333333333333.jpg';
const protectedPath='Figure1.png';
const contents=new Map(Array.from({length:44},(_,i)=>['docs/part-'+String(i).padStart(2,'0')+'.md',i===43?used:'unrelated']));
contents.set('data/gallery.json',JSON.stringify([{images:[legacy]}]));
const blob=(path,text)=>{const bytes=Buffer.from(text);return {path,type:'blob',size:bytes.length,sha:createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')}};
const tree=[...Array.from(contents,([path,text])=>blob(path,text)),...[used,unused,legacy,protectedPath].map(path=>blob(path,'image'))];
const env={SESSION_SECRET:'test-only-secret-not-for-production-0000'},user={id:123,login:'fixture',role:'owner'};
let live=head,writes=[],corrupt=false;
async function cold(){
 let requests=0;
 const api=async(_token,path,method='GET',body)=>{
  requests++;
  if(method!=='GET'){writes.push({path,method,body});return {sha:nextHead}}
  if(path==='/git/ref/heads/main')return {object:{sha:live}};
  if(path.startsWith('/git/commits/'))return {tree:{sha:treeSHA}};
  if(path.startsWith('/git/trees/'))return {tree,truncated:false};
  throw Error('Unexpected API: '+path);
 };
 const fetch=async url=>{
  requests++;
  // GitHub raw URL is /owner/repo/commit/path.
  const actual=new URL(url).pathname.split('/').slice(4).map(decodeURIComponent).join('/');
  assert(contents.has(actual),'Unexpected source: '+actual);
  return new Response(corrupt?'corrupt':contents.get(actual));
 };
 // A unique import URL gives each cold instance a fresh module scope.
 const instance=await import(moduleURL+'#'+(++instanceId));
 instance.bindMaintenanceFixture(api,fetch);
 return {...instance,requests:()=>requests};
}
const request=(proof,paths=[unused])=>new Request('https://fixture.invalid',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({head,paths,proof})});
(async()=>{
 let r=await (await cold()).maintenanceScan('fixture',env,user);
 assert.equal(r.scanComplete,false);assert.equal(r.scannedFiles,12);
 await assert.rejects((await cold()).maintenanceDelete(request(r.proof),env,user),/검사가 완료되지/);
 assert.equal(writes.length,0);
 const initial=r.proof;
 while(!r.scanComplete){
  const instance=await cold();r=await instance.maintenanceScan('fixture',env,user,r.proof);
  assert(instance.requests()<=15,'Scan exceeded bounded request budget');
 }
 assert.equal(r.scannedFiles,contents.size);
 assert.deepEqual(r.unused.map(x=>x.path),[unused]);
 assert.deepEqual(r.legacy.map(x=>x.path),[legacy]);
 assert.equal(r.protectedCount,1);
 await assert.rejects((await cold()).maintenanceScan('fixture',env,{...user,id:124},initial),/계정이 다릅니다/);
 const parts=initial.split('.');parts[1]=(parts[1][0]==='A'?'B':'A')+parts[1].slice(1);
 await assert.rejects((await cold()).maintenanceScan('fixture',env,user,parts.join('.')),/유효하지/);
 const api=await cold();const expired=await api.openScanProof(initial,env,user);expired.exp=Date.now()-1;
 await assert.rejects((await cold()).maintenanceScan('fixture',env,user,await api.seal(expired,env)),/만료/);
 live=nextHead;
 await assert.rejects((await cold()).maintenanceScan('fixture',env,user,initial),/저장소가 변경/);
 await assert.rejects((await cold()).maintenanceDelete(request(r.proof),env,user),/저장소가 변경/);
 live=head;corrupt=true;
 await assert.rejects((await cold()).maintenanceScan('fixture',env,user),/참조 파일/);
 corrupt=false;
 for(const path of [used,legacy,protectedPath])await assert.rejects((await cold()).maintenanceDelete(request(r.proof,[path]),env,user),/삭제할 수 없습니다/);
 assert.equal(writes.length,0);
 const saved=await (await cold()).maintenanceDelete(request(r.proof),env,user);
 assert.equal((await saved.json()).deleted,1);assert.equal(writes.length,3);
 assert.deepEqual(writes[0].body.tree.map(x=>x.path),[unused]);
 console.log('Maintenance: cold-instance continuation, SHA check, tamper, expiry, owner, stale HEAD, incomplete scan and safe deletion tests passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
